import type { Server as HttpServer } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { BallEvent, WsServerMessage } from '../../../shared/src/types.js';
import { prisma } from '../db.js';
import { dbBallToEvent, DEMO_MATCH_ID } from '../engine/simulator.js';
import { LocalMessageBus, type MessageBus } from './bus.js';

const HEARTBEAT_INTERVAL_MS = 25_000;
const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure guard

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  replaying: boolean;
  buffer: WsServerMessage[];
  lastSentSeq: number;
}

/**
 * WebSocket hub mounted at `/ws?matchId=<id>&since=<seq>`.
 *
 * Gap-free, duplicate-free replay protocol:
 * 1. Register socket in the match room immediately, with `replaying = true`.
 *    Any live messages arriving during the DB query go into `client.buffer`.
 * 2. If `since` is provided: query DB for `seq > since` ASC and send in order,
 *    tracking `lastSentSeq`.
 * 3. Flush `client.buffer` in order, skipping any `ball` with `seq <= lastSentSeq`.
 * 4. Flip `replaying = false` so subsequent messages stream straight out.
 *
 * Without `since`, send only a current score `snapshot` and go straight to live.
 */
export class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientState>>();
  private busUnsubscribers = new Map<string, () => void>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private bus: MessageBus;

  constructor(bus: MessageBus = new LocalMessageBus()) {
    this.bus = bus;
  }

  setBus(bus: MessageBus): void {
    this.bus = bus;
  }

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url ?? '/ws');
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  private ensureRoomSubscription(matchId: string): void {
    if (this.busUnsubscribers.has(matchId)) return;
    const unsub = this.bus.subscribe(matchId, (msg) => {
      this.deliverLocal(matchId, msg);
    });
    this.busUnsubscribers.set(matchId, unsub);
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId') || DEMO_MATCH_ID;
    const sinceParam = parsedUrl.searchParams.get('since');

    let since: number | null = null;
    if (sinceParam !== null && sinceParam !== '') {
      const n = Number(sinceParam);
      if (!Number.isInteger(n) || n < 0) {
        ws.close(1008, 'since must be a non-negative integer');
        return;
      }
      since = n;
    }

    const match = await prisma.match
      .findUnique({ where: { id: matchId }, select: { id: true, currentLoop: true, currentInnings: true, isPaused: true, teamA: true, teamB: true } })
      .catch(() => null);

    if (!match) {
      ws.close(1008, 'Unknown match');
      return;
    }

    const client: ClientState = {
      ws,
      matchId,
      isAlive: true,
      replaying: true,
      buffer: [],
      lastSentSeq: since ?? 0
    };

    // Step 1: Subscribe to room BEFORE querying DB so no ball slips into the gap.
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(client);
    this.ensureRoomSubscription(matchId);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    try {
      if (since !== null) {
        // Step 2: Replay missed balls strictly greater than `since`, ascending.
        const missedRows = await prisma.ball.findMany({
          where: { matchId, seq: { gt: since } },
          orderBy: { seq: 'asc' }
        });

        for (const row of missedRows) {
          if (ws.readyState !== WebSocket.OPEN) return;
          const ball = dbBallToEvent(row);
          if (ball.seq > client.lastSentSeq) {
            this.sendSafe(client, { type: 'ball', ...ball });
            client.lastSentSeq = ball.seq;
          }
        }
      } else {
        // Without `since`, send only a current score snapshot, then live balls.
        const latestBall = await prisma.ball.findFirst({
          where: { matchId },
          orderBy: { seq: 'desc' }
        });
        const snapshot: WsServerMessage = {
          type: 'snapshot',
          matchId,
          loop: latestBall ? latestBall.loop : match.currentLoop,
          innings: latestBall ? latestBall.innings : match.currentInnings,
          latestSeq: latestBall ? latestBall.seq : 0,
          battingTeam: latestBall ? latestBall.battingTeam : match.teamA,
          bowlingTeam: latestBall ? latestBall.bowlingTeam : match.teamB,
          score: latestBall
            ? {
                runs: latestBall.totalRuns,
                wickets: latestBall.wickets,
                overs: latestBall.oversText,
                runRate: latestBall.runRate,
                target: latestBall.target
              }
            : { runs: 0, wickets: 0, overs: '0.0', runRate: 0, target: null },
          isPaused: match.isPaused
        };
        this.sendSafe(client, snapshot);
        client.lastSentSeq = snapshot.latestSeq;
      }

      // Step 3: Flush buffered live messages, skipping any ball seq already sent.
      while (client.buffer.length > 0 && ws.readyState === WebSocket.OPEN) {
        const buffered = client.buffer.shift()!;
        if (buffered.type === 'ball') {
          if (buffered.seq <= client.lastSentSeq) continue;
          client.lastSentSeq = buffered.seq;
        }
        this.sendSafe(client, buffered);
      }

      // Step 4: Switch to live streaming.
      client.replaying = false;
    } catch (err) {
      console.error('WS replay error:', err);
      ws.close(1011, 'Replay failed');
      this.removeClient(client);
    }
  }

  private removeClient(client: ClientState): void {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) {
      this.rooms.delete(client.matchId);
      const unsub = this.busUnsubscribers.get(client.matchId);
      if (unsub) {
        unsub();
        this.busUnsubscribers.delete(client.matchId);
      }
    }
  }

  private sendSafe(client: ClientState, msg: WsServerMessage): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Drop badly lagging socket so one slow client never stalls the hub.
      client.ws.terminate();
      this.removeClient(client);
      return;
    }
    client.ws.send(JSON.stringify(msg));
  }

  private deliverLocal(matchId: string, msg: WsServerMessage): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    for (const client of room) {
      if (client.replaying) {
        client.buffer.push(msg);
        continue;
      }
      if (msg.type === 'ball') {
        if (msg.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = msg.seq;
      }
      this.sendSafe(client, msg);
    }
  }

  private runHeartbeat(): void {
    for (const room of this.rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          client.ws.terminate();
          this.removeClient(client);
        }
      }
    }
  }

  async broadcast(matchId: string, msg: WsServerMessage): Promise<void> {
    await this.bus.publish(matchId, msg);
  }

  async broadcastBall(ball: BallEvent): Promise<void> {
    await this.broadcast(ball.matchId, { type: 'ball', ...ball });
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) total += room.size;
    return total;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const unsub of this.busUnsubscribers.values()) unsub();
    this.busUnsubscribers.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
    await this.bus.close();
  }
}

export const realtimeHub = new RealtimeHub();
