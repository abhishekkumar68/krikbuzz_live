import type { Ball as PrismaBall } from '@prisma/client';
import type { BallEvent, ExtraType } from '../../../shared/src/types.js';
import { config } from '../config.js';
import { prisma } from '../db.js';
import {
  applyDelivery,
  createInitialInningsState,
  generateNextOutcome,
  getScript,
  getTeamsForInnings,
  type EngineState
} from './cricket.js';
import { MATCH_SCRIPTS } from './scripts.js';

export const DEMO_MATCH_ID = 'demo';
const MAX_PAUSE_MS = 60_000;
const RETENTION_MS = 24 * 60 * 60 * 1000; // Keep ~24 hours of demo balls
const PRUNE_EVERY_MS = 10 * 60 * 1000;

export function dbBallToEvent(row: PrismaBall): BallEvent {
  return {
    matchId: row.matchId,
    seq: row.seq,
    loop: row.loop,
    innings: row.innings,
    over: row.over,
    ballInOver: row.ballInOver,
    striker: row.striker,
    nonStriker: row.nonStriker,
    bowler: row.bowler,
    runsOffBat: row.runsOffBat,
    extras: {
      type: (row.extrasType as ExtraType) ?? null,
      runs: row.extrasRuns
    },
    wicket: {
      kind: row.wicketKind,
      playerOut: row.playerOut
    },
    legal: row.legal,
    score: {
      runs: row.totalRuns,
      wickets: row.wickets,
      overs: row.oversText,
      runRate: row.runRate,
      target: row.target
    },
    battingTeam: row.battingTeam,
    bowlingTeam: row.bowlingTeam,
    inningsEnded: row.inningsEnded,
    matchEnded: row.matchEnded,
    createdAt: row.createdAt.toISOString()
  };
}

export type BallListener = (ball: BallEvent) => void | Promise<void>;
export type PauseListener = (matchId: string, isPaused: boolean, message?: string) => void;

/**
 * Drives the always-live `demo` match:
 * - Resumes seamlessly from PostgreSQL on boot (preserving seq, loop, innings, score)
 * - Persists each ball FIRST before notifying listeners / broadcasting over WS
 * - Auto-resumes if paused longer than 60s
 * - Periodically prunes balls older than 24h so free DB stays well within limits
 */
export class MatchSimulator {
  private states = new Map<string, EngineState>();
  private timers = new Map<string, NodeJS.Timeout>();
  private pruneTimer: NodeJS.Timeout | null = null;
  private pauseTimers = new Map<string, NodeJS.Timeout>();
  private stepping = new Set<string>();
  private ballListeners: BallListener[] = [];
  private pauseListeners: PauseListener[] = [];

  onBall(listener: BallListener): void {
    this.ballListeners.push(listener);
  }

  onPauseChange(listener: PauseListener): void {
    this.pauseListeners.push(listener);
  }

  async initDemoMatch(): Promise<void> {
    const existing = await prisma.match.findUnique({ where: { id: DEMO_MATCH_ID } });
    if (!existing) {
      const script = getScript(0);
      await prisma.match.create({
        data: {
          id: DEMO_MATCH_ID,
          title: script.title,
          teamA: script.teamA,
          teamACode: script.teamACode,
          teamB: script.teamB,
          teamBCode: script.teamBCode,
          venue: script.venue,
          format: 'T20',
          status: 'live',
          currentLoop: 1,
          currentInnings: 1,
          currentSeq: 0,
          scriptIndex: 0,
          isPaused: false
        }
      });
    }

    await this.loadState(DEMO_MATCH_ID);

    if (config.SIMULATOR_AUTO_START) {
      this.startLoop(DEMO_MATCH_ID);
    }

    if (!this.pruneTimer) {
      this.pruneTimer = setInterval(() => {
        void this.pruneOldBalls(DEMO_MATCH_ID);
      }, PRUNE_EVERY_MS);
      this.pruneTimer.unref?.();
    }
  }

  private async loadState(matchId: string): Promise<EngineState> {
    const match = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
    const latestBall = await prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' }
    });

    const seq = latestBall ? latestBall.seq : match.currentSeq;
    let state = createInitialInningsState({
      matchId,
      loop: match.currentLoop,
      innings: match.currentInnings,
      scriptIndex: match.scriptIndex,
      seq,
      target: null
    });

    if (latestBall && !latestBall.matchEnded) {
      // Replay current loop's balls so striker, bowler, wickets, target, and RNG match
      const loopBalls = await prisma.ball.findMany({
        where: { matchId, loop: latestBall.loop },
        orderBy: { seq: 'asc' }
      });

      const baseScriptIdx = match.scriptIndex;
      let replay = createInitialInningsState({
        matchId,
        loop: latestBall.loop,
        innings: 1,
        scriptIndex: baseScriptIdx,
        seq: loopBalls[0] ? loopBalls[0].seq - 1 : seq,
        target: null
      });

      for (const b of loopBalls) {
        const script = getScript(replay.scriptIndex);
        const teams = getTeamsForInnings(script, replay.innings);
        const playerOutRole =
          b.wicketKind && b.playerOut && b.playerOut === teams.batters[replay.nonStrikerIdx]
            ? 'nonStriker'
            : 'striker';

        const { nextState } = applyDelivery(
          replay,
          {
            runsOffBat: b.runsOffBat,
            extrasType: (b.extrasType as ExtraType) ?? null,
            extrasRuns: b.extrasRuns,
            wicketKind: b.wicketKind,
            playerOutRole
          },
          b.createdAt.toISOString()
        );
        // Advance RNG deterministically to stay aligned
        const { nextRngState } = generateNextOutcome(replay);
        replay = { ...nextState, rngState: nextRngState };
      }

      state = { ...replay, seq };
    }

    this.states.set(matchId, state);
    return state;
  }

  getState(matchId: string): EngineState | undefined {
    return this.states.get(matchId);
  }

  startLoop(matchId: string): void {
    this.clearPauseAutoResume(matchId);
    if (this.timers.has(matchId)) return;

    const timer = setInterval(() => {
      void this.step(matchId).catch((err) => {
        console.error(`Simulator step error for ${matchId}:`, err);
      });
    }, config.SIMULATOR_INTERVAL_MS);
    timer.unref?.();
    this.timers.set(matchId, timer);

    void prisma.match
      .update({ where: { id: matchId }, data: { isPaused: false, pausedAt: null, status: 'live' } })
      .catch(() => {});
    for (const fn of this.pauseListeners) fn(matchId, false);
  }

  pauseLoop(matchId: string): void {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }

    void prisma.match
      .update({ where: { id: matchId }, data: { isPaused: true, pausedAt: new Date() } })
      .catch(() => {});
    for (const fn of this.pauseListeners) {
      fn(matchId, true, 'Simulation paused (auto-resumes within 60 seconds).');
    }

    // Spec rule: pause must not leave "demo" stopped for more than 60 seconds
    this.clearPauseAutoResume(matchId);
    if (matchId === DEMO_MATCH_ID) {
      const resumeTimer = setTimeout(() => {
        this.startLoop(matchId);
      }, MAX_PAUSE_MS);
      resumeTimer.unref?.();
      this.pauseTimers.set(matchId, resumeTimer);
    }
  }

  private clearPauseAutoResume(matchId: string): void {
    const existing = this.pauseTimers.get(matchId);
    if (existing) {
      clearTimeout(existing);
      this.pauseTimers.delete(matchId);
    }
  }

  async step(matchId: string): Promise<BallEvent | null> {
    if (this.stepping.has(matchId)) return null;
    this.stepping.add(matchId);

    try {
      let current = this.states.get(matchId);
      if (!current) {
        current = await this.loadState(matchId);
      }

      const { outcome, nextRngState } = generateNextOutcome(current);
      const { nextState, ball } = applyDelivery(current, outcome);
      const nextScript = getScript(nextState.scriptIndex);

      // Persist ball FIRST and advance Match metadata atomically
      const saved = await prisma.$transaction(async (tx) => {
        const created = await tx.ball.create({
          data: {
            matchId: ball.matchId,
            seq: ball.seq,
            loop: ball.loop,
            innings: ball.innings,
            over: ball.over,
            ballInOver: ball.ballInOver,
            striker: ball.striker,
            nonStriker: ball.nonStriker,
            bowler: ball.bowler,
            runsOffBat: ball.runsOffBat,
            extrasType: ball.extras.type,
            extrasRuns: ball.extras.runs,
            wicketKind: ball.wicket.kind,
            playerOut: ball.wicket.playerOut,
            legal: ball.legal,
            totalRuns: ball.score.runs,
            wickets: ball.score.wickets,
            oversText: ball.score.overs,
            runRate: ball.score.runRate,
            target: ball.score.target,
            battingTeam: ball.battingTeam,
            bowlingTeam: ball.bowlingTeam,
            inningsEnded: ball.inningsEnded,
            matchEnded: ball.matchEnded
          }
        });

        await tx.match.update({
          where: { id: matchId },
          data: {
            currentSeq: ball.seq,
            currentLoop: nextState.loop,
            currentInnings: nextState.innings,
            scriptIndex: nextState.scriptIndex,
            title: nextScript.title,
            teamA: nextScript.teamA,
            teamACode: nextScript.teamACode,
            teamB: nextScript.teamB,
            teamBCode: nextScript.teamBCode,
            venue: nextScript.venue
          }
        });

        return created;
      });

      this.states.set(matchId, { ...nextState, rngState: nextRngState });
      const event = dbBallToEvent(saved);

      // Broadcast AFTER successful persistence
      for (const listener of this.ballListeners) {
        try {
          await listener(event);
        } catch (err) {
          console.error('Ball listener error:', err);
        }
      }

      return event;
    } finally {
      this.stepping.delete(matchId);
    }
  }

  /**
   * Resets to the next scripted match loop while strictly keeping `seq` monotonic (never resets seq!).
   */
  async reset(matchId: string): Promise<EngineState> {
    const current = this.states.get(matchId) ?? (await this.loadState(matchId));
    const latest = await prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
      select: { seq: true }
    });
    const seq = latest ? latest.seq : current.seq;
    const nextLoop = current.loop + 1;
    const nextScriptIndex = (current.scriptIndex + 1) % MATCH_SCRIPTS.length;
    const script = getScript(nextScriptIndex);

    await prisma.match.update({
      where: { id: matchId },
      data: {
        currentLoop: nextLoop,
        currentInnings: 1,
        currentSeq: seq,
        scriptIndex: nextScriptIndex,
        title: script.title,
        teamA: script.teamA,
        teamACode: script.teamACode,
        teamB: script.teamB,
        teamBCode: script.teamBCode,
        venue: script.venue,
        isPaused: false,
        pausedAt: null
      }
    });

    const fresh = createInitialInningsState({
      matchId,
      loop: nextLoop,
      innings: 1,
      scriptIndex: nextScriptIndex,
      seq,
      target: null
    });
    this.states.set(matchId, fresh);
    return fresh;
  }

  async pruneOldBalls(matchId: string): Promise<number> {
    const cutoff = new Date(Date.now() - RETENTION_MS);
    const result = await prisma.ball.deleteMany({
      where: { matchId, createdAt: { lt: cutoff } }
    });
    return result.count;
  }

  stopAll(): void {
    for (const timer of this.timers.values()) clearInterval(timer);
    this.timers.clear();
    for (const timer of this.pauseTimers.values()) clearTimeout(timer);
    this.pauseTimers.clear();
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }
}

export const simulator = new MatchSimulator();
