import crypto from 'node:crypto';
import type { BallEvent, CommentaryDTO } from '../../../shared/src/types.js';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { MATCH_SCRIPTS } from '../engine/scripts.js';
import { validateCommentaryOutput } from './guardrails.js';
import { defaultLlmProvider, type LlmProvider } from './provider.js';

// Collect all fictional player names across scripts so guardrails reject cross-ball hallucinations
const ALL_PLAYERS = Array.from(
  new Set(MATCH_SCRIPTS.flatMap((s) => [...s.playersA, ...s.playersB]))
);

/**
 * Deterministic SHA-256 hash of a ball's cricket facts so repeated scripted loops
 * reuse cached AI commentary from PostgreSQL instead of burning free-tier RPM.
 */
export function hashBallFacts(ball: BallEvent): string {
  const canonical = JSON.stringify({
    over: ball.over,
    ballInOver: ball.ballInOver,
    striker: ball.striker,
    bowler: ball.bowler,
    runsOffBat: ball.runsOffBat,
    extras: ball.extras,
    wicket: ball.wicket,
    legal: ball.legal,
    runs: ball.score.runs,
    wickets: ball.score.wickets,
    overs: ball.score.overs,
    target: ball.score.target
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Grounded template fallback sentence built strictly from the ball facts.
 */
export function buildTemplateCommentary(ball: BallEvent): string {
  const prefix = `${ball.over - 1}.${ball.ballInOver} ${ball.bowler} to ${ball.striker}:`;
  if (ball.wicket.kind && ball.wicket.playerOut) {
    return `${prefix} OUT! ${ball.wicket.playerOut} departs (${ball.wicket.kind}). Score ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  if (ball.extras.type === 'wide') {
    return `${prefix} Wide ball, ${ball.extras.runs} extra. Score ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  if (ball.extras.type === 'noball') {
    const extraText = ball.runsOffBat > 0 ? ` and ${ball.runsOffBat} off the bat` : '';
    return `${prefix} No-ball, ${ball.extras.runs} extra${extraText}. Score ${ball.score.runs}/${ball.score.wickets}.`;
  }
  if (ball.extras.type === 'bye' || ball.extras.type === 'legbye') {
    const label = ball.extras.type === 'bye' ? 'Bye' : 'Leg bye';
    return `${prefix} ${label}, ${ball.extras.runs} added. Score ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  if (ball.runsOffBat === 6) {
    return `${prefix} SIX! Launched cleanly into the stands. ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  if (ball.runsOffBat === 4) {
    return `${prefix} FOUR! Driven crisply to the fence. ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  if (ball.runsOffBat === 0) {
    return `${prefix} Dot ball, tidy line. ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
  }
  return `${prefix} ${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'} taken. ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs}).`;
}

/**
 * Non-blocking commentary generator with:
 * - DB cache keyed by SHA-256 hash of ball facts
 * - Throttled RPM window respecting LLM_RPM_CAP
 * - Strict number & player-name guardrail check
 * - Instant template fallback whenever AI is unconfigured, throttled, down, or rejected
 */
export class CommentaryService {
  private requestTimestamps: number[] = [];
  private readonly provider: LlmProvider;
  private readonly rpmCap: number;
  private readonly allPlayers: string[];

  constructor(provider: LlmProvider = defaultLlmProvider, rpmCap = config.LLM_RPM_CAP) {
    this.provider = provider;
    this.rpmCap = rpmCap;
    this.allPlayers = ALL_PLAYERS;
  }

  private canCallLlm(now = Date.now()): boolean {
    const cutoff = now - 60_000;
    this.requestTimestamps = this.requestTimestamps.filter((t) => t > cutoff);
    if (this.requestTimestamps.length >= this.rpmCap) return false;
    this.requestTimestamps.push(now);
    return true;
  }

  async generateForBall(ball: BallEvent): Promise<CommentaryDTO> {
    const factHash = hashBallFacts(ball);

    // 1. Check persistent cache first (scripted loops hit cache 100%)
    try {
      const cached = await prisma.commentaryCache.findUnique({ where: { factHash } });
      if (cached) {
        return {
          matchId: ball.matchId,
          ballSeq: ball.seq,
          text: cached.text,
          source: cached.source === 'llm' ? 'llm' : 'template'
        };
      }
    } catch {
      // Proceed to template if DB cache read fails
    }

    const template = buildTemplateCommentary(ball);

    // 2. If LLM not configured or RPM cap reached, emit template immediately
    if (!this.provider.isConfigured || !this.canCallLlm()) {
      return {
        matchId: ball.matchId,
        ballSeq: ball.seq,
        text: template,
        source: 'template'
      };
    }

    // 3. Call LLM using ONLY this ball's structured JSON facts
    try {
      const factsJson = JSON.stringify({
        over: ball.over,
        ballInOver: ball.ballInOver,
        bowler: ball.bowler,
        striker: ball.striker,
        runsOffBat: ball.runsOffBat,
        extras: ball.extras,
        wicket: ball.wicket,
        legal: ball.legal,
        score: ball.score
      });

      const candidate = await this.provider.complete(
        [
          {
            role: 'system',
            content:
              'You are a crisp T20 cricket commentator. Write EXACTLY ONE lively sentence describing ONLY the delivery in the JSON data. Rules: (1) Do NOT invent any number, distance, speed, or stat not in the JSON. (2) Do NOT mention any player not in the JSON. (3) No newlines, under 160 characters.'
          },
          { role: 'user', content: factsJson }
        ],
        { maxTokens: 60, temperature: 0.3 }
      );

      const check = validateCommentaryOutput(candidate, ball, this.allPlayers);
      if (!check.valid) {
        console.warn(`Rejected AI commentary for seq ${ball.seq}: ${check.reason}`);
        return { matchId: ball.matchId, ballSeq: ball.seq, text: template, source: 'template' };
      }

      const cleanText = candidate.trim();
      await prisma.commentaryCache
        .upsert({
          where: { factHash },
          update: {},
          create: { factHash, text: cleanText, source: 'llm' }
        })
        .catch(() => {});

      return { matchId: ball.matchId, ballSeq: ball.seq, text: cleanText, source: 'llm' };
    } catch {
      return { matchId: ball.matchId, ballSeq: ball.seq, text: template, source: 'template' };
    }
  }
}

export const commentaryService = new CommentaryService();
