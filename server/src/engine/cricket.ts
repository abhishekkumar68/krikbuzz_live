import type { BallEvent, ExtraType, ScoreSnapshot } from '../../../shared/src/types.js';
import { MATCH_SCRIPTS, type MatchScript } from './scripts.js';

export const MAX_OVERS = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS * 6;
export const MAX_WICKETS = 10;

export interface DeliveryOutcome {
  runsOffBat: number;
  extrasType: ExtraType;
  extrasRuns: number;
  wicketKind: string | null;
  playerOutRole?: 'striker' | 'nonStriker';
}

export interface EngineState {
  matchId: string;
  loop: number;
  innings: number;
  scriptIndex: number;
  seq: number;
  target: number | null;
  runs: number;
  wickets: number;
  legalBalls: number;
  strikerIdx: number;
  nonStrikerIdx: number;
  nextBatterIdx: number;
  bowlerIdx: number;
  rngState: number;
}

/**
 * Tiny deterministic PRNG (Mulberry32) so match scripts replay identically.
 */
export function nextRand(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (state + 0x6d2b79f5) | 0 };
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Math.round((runs / (legalBalls / 6)) * 100) / 100;
}

export function getScript(scriptIndex: number): MatchScript {
  const idx = ((scriptIndex % MATCH_SCRIPTS.length) + MATCH_SCRIPTS.length) % MATCH_SCRIPTS.length;
  return MATCH_SCRIPTS[idx];
}

export function getTeamsForInnings(script: MatchScript, innings: number) {
  if (innings === 1) {
    return {
      battingTeam: script.teamA,
      battingCode: script.teamACode,
      bowlingTeam: script.teamB,
      bowlingCode: script.teamBCode,
      batters: script.playersA,
      bowlers: script.bowlersB
    };
  }
  return {
    battingTeam: script.teamB,
    battingCode: script.teamBCode,
    bowlingTeam: script.teamA,
    bowlingCode: script.teamACode,
    batters: script.playersB,
    bowlers: script.bowlersA
  };
}

export function createInitialInningsState(params: {
  matchId: string;
  loop: number;
  innings: number;
  scriptIndex: number;
  seq: number;
  target: number | null;
}): EngineState {
  const script = getScript(params.scriptIndex);
  const rngSeed = script.seed + params.loop * 97 + params.innings * 13;
  return {
    matchId: params.matchId,
    loop: params.loop,
    innings: params.innings,
    scriptIndex: params.scriptIndex % MATCH_SCRIPTS.length,
    seq: params.seq,
    target: params.target,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    bowlerIdx: 0,
    rngState: rngSeed
  };
}

/**
 * Generates a realistic T20 ball outcome deterministically from the engine RNG state.
 */
export function generateNextOutcome(state: EngineState): { outcome: DeliveryOutcome; nextRngState: number } {
  const r1 = nextRand(state.rngState);
  let rng = r1.nextState;
  const roll = r1.value;

  const overNumber = Math.floor(state.legalBalls / 6) + 1;
  // Slightly faster scoring in powerplay (1-6) and death overs (16-20)
  const isAggressive = overNumber <= 6 || overNumber >= 16;

  if (roll < 0.045) {
    // Wide (not legal, +1 extra)
    const r2 = nextRand(rng);
    rng = r2.nextState;
    const extrasRuns = r2.value < 0.12 ? 2 : 1;
    return {
      outcome: { runsOffBat: 0, extrasType: 'wide', extrasRuns, wicketKind: null },
      nextRngState: rng
    };
  }
  if (roll < 0.062) {
    // No-ball (not legal, +1 extra + optional bat runs)
    const r2 = nextRand(rng);
    rng = r2.nextState;
    const batRuns = r2.value < 0.35 ? 0 : r2.value < 0.65 ? 1 : r2.value < 0.88 ? 4 : 6;
    return {
      outcome: { runsOffBat: batRuns, extrasType: 'noball', extrasRuns: 1, wicketKind: null },
      nextRngState: rng
    };
  }
  if (roll < 0.08) {
    // Bye or leg bye (legal, doesn't credit batter)
    const r2 = nextRand(rng);
    rng = r2.nextState;
    const extrasType: ExtraType = r2.value < 0.4 ? 'bye' : 'legbye';
    const extrasRuns = r2.value < 0.15 ? 4 : r2.value < 0.45 ? 2 : 1;
    return {
      outcome: { runsOffBat: 0, extrasType, extrasRuns, wicketKind: null },
      nextRngState: rng
    };
  }
  if (roll < 0.132) {
    // Wicket
    const r2 = nextRand(rng);
    rng = r2.nextState;
    const kind =
      r2.value < 0.45 ? 'caught' : r2.value < 0.68 ? 'bowled' : r2.value < 0.85 ? 'lbw' : 'run out';
    const playerOutRole = kind === 'run out' && r2.value > 0.94 ? 'nonStriker' : 'striker';
    return {
      outcome: { runsOffBat: 0, extrasType: null, extrasRuns: 0, wicketKind: kind, playerOutRole },
      nextRngState: rng
    };
  }

  // Normal legal scoring/dot delivery
  const r2 = nextRand(rng);
  rng = r2.nextState;
  const s = r2.value;
  let runsOffBat = 0;
  if (isAggressive) {
    if (s < 0.24) runsOffBat = 0;
    else if (s < 0.56) runsOffBat = 1;
    else if (s < 0.69) runsOffBat = 2;
    else if (s < 0.72) runsOffBat = 3;
    else if (s < 0.89) runsOffBat = 4;
    else runsOffBat = 6;
  } else {
    if (s < 0.30) runsOffBat = 0;
    else if (s < 0.68) runsOffBat = 1;
    else if (s < 0.80) runsOffBat = 2;
    else if (s < 0.83) runsOffBat = 3;
    else if (s < 0.94) runsOffBat = 4;
    else runsOffBat = 6;
  }

  return {
    outcome: { runsOffBat, extrasType: null, extrasRuns: 0, wicketKind: null },
    nextRngState: rng
  };
}

/**
 * Pure state transition applying one delivery to the current EngineState.
 * Handles wides/no-balls, byes/leg-byes, strike rotation, wicket replacement,
 * 10-wicket innings end, 20-over limit, and chase target completion.
 */
export function applyDelivery(
  prev: EngineState,
  outcome: DeliveryOutcome,
  timestamp = new Date().toISOString()
): { nextState: EngineState; ball: BallEvent; inningsEnded: boolean; matchEnded: boolean } {
  const script = getScript(prev.scriptIndex);
  const teams = getTeamsForInnings(script, prev.innings);

  const isLegal = outcome.extrasType !== 'wide' && outcome.extrasType !== 'noball';
  const prevLegalBalls = prev.legalBalls;
  const over = Math.floor(prevLegalBalls / 6) + 1; // 1-based

  const strikerName = teams.batters[prev.strikerIdx] ?? teams.batters[teams.batters.length - 1];
  const nonStrikerName = teams.batters[prev.nonStrikerIdx] ?? teams.batters[teams.batters.length - 1];
  const bowlerName = teams.bowlers[prev.bowlerIdx % teams.bowlers.length];

  const runsOffBat = outcome.runsOffBat;
  const extrasRuns = outcome.extrasRuns;
  const totalAdded = runsOffBat + extrasRuns;

  const newLegalBalls = prevLegalBalls + (isLegal ? 1 : 0);
  const newRuns = prev.runs + totalAdded;
  const ballInOver = isLegal ? ((newLegalBalls - 1) % 6) + 1 : prevLegalBalls % 6;

  let newWickets = prev.wickets;
  let playerOut: string | null = null;
  let strikerIdx = prev.strikerIdx;
  let nonStrikerIdx = prev.nonStrikerIdx;
  let nextBatterIdx = prev.nextBatterIdx;

  if (outcome.wicketKind) {
    newWickets += 1;
    const outRole = outcome.playerOutRole ?? 'striker';
    if (outRole === 'nonStriker') {
      playerOut = nonStrikerName;
      if (newWickets < MAX_WICKETS && nextBatterIdx < teams.batters.length) {
        nonStrikerIdx = nextBatterIdx;
        nextBatterIdx += 1;
      }
    } else {
      playerOut = strikerName;
      if (newWickets < MAX_WICKETS && nextBatterIdx < teams.batters.length) {
        strikerIdx = nextBatterIdx;
        nextBatterIdx += 1;
      }
    }
  }

  // Runs that trigger a mid-over crossing/strike rotation:
  // - Normal ball: runsOffBat
  // - No-ball: runsOffBat (the 1 penalty run doesn't rotate strike)
  // - Wide: extrasRuns - 1 (the 1 wide penalty doesn't rotate strike)
  // - Bye / leg-bye: extrasRuns
  let rotationRuns = runsOffBat;
  if (outcome.extrasType === 'wide') {
    rotationRuns = Math.max(0, extrasRuns - 1);
  } else if (outcome.extrasType === 'bye' || outcome.extrasType === 'legbye') {
    rotationRuns = extrasRuns;
  }

  if (rotationRuns % 2 === 1) {
    const tmp = strikerIdx;
    strikerIdx = nonStrikerIdx;
    nonStrikerIdx = tmp;
  }

  // End of over: swap ends and rotate bowler
  let bowlerIdx = prev.bowlerIdx;
  if (isLegal && newLegalBalls % 6 === 0) {
    const tmp = strikerIdx;
    strikerIdx = nonStrikerIdx;
    nonStrikerIdx = tmp;
    bowlerIdx = (bowlerIdx + 1) % teams.bowlers.length;
  }

  const chaseReached = prev.target !== null && newRuns >= prev.target;
  const inningsEnded =
    newWickets >= MAX_WICKETS || newLegalBalls >= MAX_LEGAL_BALLS || chaseReached;
  const matchEnded = inningsEnded && prev.innings === 2;

  const seq = prev.seq + 1;
  const score: ScoreSnapshot = {
    runs: newRuns,
    wickets: newWickets,
    overs: formatOvers(newLegalBalls),
    runRate: calcRunRate(newRuns, newLegalBalls),
    target: prev.target
  };

  const ball: BallEvent = {
    matchId: prev.matchId,
    seq,
    loop: prev.loop,
    innings: prev.innings,
    over,
    ballInOver,
    striker: strikerName,
    nonStriker: nonStrikerName,
    bowler: bowlerName,
    runsOffBat,
    extras: {
      type: outcome.extrasType,
      runs: extrasRuns
    },
    wicket: {
      kind: outcome.wicketKind,
      playerOut
    },
    legal: isLegal,
    score,
    battingTeam: teams.battingTeam,
    bowlingTeam: teams.bowlingTeam,
    inningsEnded,
    matchEnded,
    createdAt: timestamp
  };

  let nextState: EngineState = {
    ...prev,
    seq,
    runs: newRuns,
    wickets: newWickets,
    legalBalls: newLegalBalls,
    strikerIdx,
    nonStrikerIdx,
    nextBatterIdx,
    bowlerIdx
  };

  // Transition to innings 2 or rotate to next match script on new loop
  if (inningsEnded && prev.innings === 1) {
    nextState = createInitialInningsState({
      matchId: prev.matchId,
      loop: prev.loop,
      innings: 2,
      scriptIndex: prev.scriptIndex,
      seq,
      target: newRuns + 1
    });
  } else if (matchEnded) {
    nextState = createInitialInningsState({
      matchId: prev.matchId,
      loop: prev.loop + 1,
      innings: 1,
      scriptIndex: (prev.scriptIndex + 1) % MATCH_SCRIPTS.length,
      seq,
      target: null
    });
  }

  return { nextState, ball, inningsEnded, matchEnded };
}

/**
 * Computes a complete batting & bowling scorecard from stored balls for an innings.
 */
export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
  isOut: boolean;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  playerOut: string;
  runs: number;
  overs: string;
  over: number;
}

export interface InningsScorecard {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: ScoreSnapshot;
  batters: BatterStat[];
  bowlers: BowlerStat[];
  extras: { total: number; wides: number; noballs: number; byes: number; legbyes: number };
  fallOfWickets: FallOfWicket[];
}

export function computeInningsScorecard(balls: BallEvent[]): InningsScorecard | null {
  if (balls.length === 0) return null;

  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();
  const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };
  const fallOfWickets: FallOfWicket[] = [];

  const ensureBatter = (name: string) => {
    let b = batterMap.get(name);
    if (!b) {
      b = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, dismissal: 'not out', isOut: false };
      batterMap.set(name, b);
    }
    return b;
  };

  const ensureBowler = (name: string) => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    const striker = ensureBatter(ball.striker);
    ensureBatter(ball.nonStriker);
    const bowler = ensureBowler(ball.bowler);

    // Wides do not count as balls faced by batter; byes/legbyes/normal/noball do
    if (ball.extras.type !== 'wide') {
      striker.balls += 1;
    }

    // Byes and leg byes never count to the batter
    striker.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) striker.fours += 1;
    if (ball.runsOffBat === 6) striker.sixes += 1;

    if (ball.extras.type === 'wide') {
      extras.wides += ball.extras.runs;
      extras.total += ball.extras.runs;
      bowler.runs += ball.extras.runs;
    } else if (ball.extras.type === 'noball') {
      extras.noballs += ball.extras.runs;
      extras.total += ball.extras.runs;
      bowler.runs += ball.extras.runs + ball.runsOffBat;
    } else if (ball.extras.type === 'bye') {
      extras.byes += ball.extras.runs;
      extras.total += ball.extras.runs;
    } else if (ball.extras.type === 'legbye') {
      extras.legbyes += ball.extras.runs;
      extras.total += ball.extras.runs;
    } else {
      bowler.runs += ball.runsOffBat;
    }

    if (ball.legal) {
      bowler.legalBalls += 1;
    }

    if (ball.wicket.kind && ball.wicket.playerOut) {
      const outBatter = ensureBatter(ball.wicket.playerOut);
      outBatter.isOut = true;
      outBatter.dismissal =
        ball.wicket.kind === 'run out'
          ? 'run out'
          : `${ball.wicket.kind} b ${ball.bowler}`;

      if (ball.wicket.kind !== 'run out') {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: ball.score.wickets,
        playerOut: ball.wicket.playerOut,
        runs: ball.score.runs,
        overs: ball.score.overs,
        over: ball.over
      });
    }
  }

  for (const b of batterMap.values()) {
    b.strikeRate = b.balls > 0 ? Math.round((b.runs / b.balls) * 1000) / 10 : 0;
  }
  for (const bw of bowlerMap.values()) {
    bw.overs = formatOvers(bw.legalBalls);
    bw.economy = bw.legalBalls > 0 ? Math.round((bw.runs / (bw.legalBalls / 6)) * 100) / 100 : 0;
  }

  const last = balls[balls.length - 1];
  return {
    innings: last.innings,
    battingTeam: last.battingTeam,
    bowlingTeam: last.bowlingTeam,
    score: last.score,
    batters: [...batterMap.values()],
    bowlers: [...bowlerMap.values()],
    extras,
    fallOfWickets
  };
}
