import { useEffect, useRef, useState } from 'react';
import type { BallEvent, ChatMessageDTO, CommentaryDTO, LeaderboardEntry, WsServerMessage } from '../../../shared/src/types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

interface MatchSocketHandlers {
  onBall: (ball: BallEvent) => void;
  onSnapshot?: (msg: Extract<WsServerMessage, { type: 'snapshot' }>) => void;
  onCommentary?: (msg: CommentaryDTO) => void;
  onChat?: (msg: ChatMessageDTO) => void;
  onLeaderboard?: (entries: LeaderboardEntry[]) => void;
  onPredictionEvent?: (msg: Extract<WsServerMessage, { type: 'prediction' }>) => void;
  onStatusEvent?: (msg: Extract<WsServerMessage, { type: 'status' }>) => void;
}

/**
 * Connects to `/ws?matchId=<id>&since=<lastSeq>` with:
 * - Exponential backoff + random jitter on disconnect (prevents reconnect stampede)
 * - Automatic replay using the highest seen `seq`
 * - Strict client-side `seq` deduplication
 */
export function useMatchSocket(
  matchId: string,
  initialSince: number,
  handlers: MatchSocketHandlers
): { status: ConnectionStatus; lastSeq: number } {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(initialSince);
  const lastSeqRef = useRef<number>(initialSince);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const handlersRef = useRef<MatchSocketHandlers>(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (initialSince > lastSeqRef.current) {
      lastSeqRef.current = initialSince;
      setLastSeq(initialSince);
    }
  }, [initialSince]);

  useEffect(() => {
    let closedByUser = false;
    let attempt = 0;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      if (closedByUser) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sinceParam = lastSeqRef.current > 0 ? `&since=${lastSeqRef.current}` : '';
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}${sinceParam}`;

      ws = new WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        let msg: WsServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as WsServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'ball': {
            if (seenSeqsRef.current.has(msg.seq)) return;
            seenSeqsRef.current.add(msg.seq);
            if (msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
              setLastSeq(msg.seq);
            }
            handlersRef.current.onBall(msg);
            break;
          }
          case 'snapshot':
            if (msg.latestSeq > lastSeqRef.current) {
              lastSeqRef.current = msg.latestSeq;
              setLastSeq(msg.latestSeq);
            }
            handlersRef.current.onSnapshot?.(msg);
            break;
          case 'commentary':
            handlersRef.current.onCommentary?.(msg);
            break;
          case 'chat':
            handlersRef.current.onChat?.(msg);
            break;
          case 'leaderboard':
            handlersRef.current.onLeaderboard?.(msg.entries);
            break;
          case 'prediction':
            handlersRef.current.onPredictionEvent?.(msg);
            break;
          case 'status':
            handlersRef.current.onStatusEvent?.(msg);
            break;
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setStatus('reconnecting');
        attempt += 1;
        // Exponential backoff capped at 15s with random jitter (0.5x to 1.5x)
        const base = Math.min(15_000, 500 * Math.pow(2, attempt - 1));
        const delay = Math.round(base * (0.5 + Math.random()));
        retryTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [matchId]);

  return { status, lastSeq };
}
