import type { BallEvent } from '../../../shared/src/types';

export interface BatterRow {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
  isOut: boolean;
}

export interface BowlerRow {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface FowRow {
  wicketNumber: number;
  playerOut: string;
  runs: number;
  overs: string;
}

export interface ClientScorecard {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  batters: BatterRow[];
  bowlers: BowlerRow[];
  extras: { total: number; wides: number; noballs: number; byes: number; legbyes: number };
  fallOfWickets: FowRow[];
}

export function ballChipLabel(ball: BallEvent): string {
  if (ball.wicket.kind) return 'W';
  if (ball.extras.type === 'wide') return ball.extras.runs > 1 ? `${ball.extras.runs}Wd` : 'Wd';
  if (ball.extras.type === 'noball') return ball.runsOffBat > 0 ? `${ball.runsOffBat}Nb` : 'Nb';
  if (ball.extras.type === 'bye') return `${ball.extras.runs}B`;
  if (ball.extras.type === 'legbye') return `${ball.extras.runs}Lb`;
  return String(ball.runsOffBat);
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function buildClientScorecard(balls: BallEvent[]): ClientScorecard | null {
  if (balls.length === 0) return null;

  const batters = new Map<string, BatterRow>();
  const bowlers = new Map<string, BowlerRow>();
  const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };
  const fallOfWickets: FowRow[] = [];

  const getBat = (name: string) => {
    let b = batters.get(name);
    if (!b) {
      b = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, dismissal: 'not out', isOut: false };
      batters.set(name, b);
    }
    return b;
  };
  const getBowl = (name: string) => {
    let bw = bowlers.get(name);
    if (!bw) {
      bw = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 };
      bowlers.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    const s = getBat(ball.striker);
    getBat(ball.nonStriker);
    const bw = getBowl(ball.bowler);

    if (ball.extras.type !== 'wide') s.balls += 1;
    s.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) s.fours += 1;
    if (ball.runsOffBat === 6) s.sixes += 1;

    if (ball.extras.type === 'wide') {
      extras.wides += ball.extras.runs;
      extras.total += ball.extras.runs;
      bw.runs += ball.extras.runs;
    } else if (ball.extras.type === 'noball') {
      extras.noballs += ball.extras.runs;
      extras.total += ball.extras.runs;
      bw.runs += ball.extras.runs + ball.runsOffBat;
    } else if (ball.extras.type === 'bye') {
      extras.byes += ball.extras.runs;
      extras.total += ball.extras.runs;
    } else if (ball.extras.type === 'legbye') {
      extras.legbyes += ball.extras.runs;
      extras.total += ball.extras.runs;
    } else {
      bw.runs += ball.runsOffBat;
    }

    if (ball.legal) bw.legalBalls += 1;

    if (ball.wicket.kind && ball.wicket.playerOut) {
      const out = getBat(ball.wicket.playerOut);
      out.isOut = true;
      out.dismissal = ball.wicket.kind === 'run out' ? 'run out' : `${ball.wicket.kind} b ${ball.bowler}`;
      if (ball.wicket.kind !== 'run out') bw.wickets += 1;
      fallOfWickets.push({
        wicketNumber: ball.score.wickets,
        playerOut: ball.wicket.playerOut,
        runs: ball.score.runs,
        overs: ball.score.overs
      });
    }
  }

  for (const b of batters.values()) {
    b.strikeRate = b.balls > 0 ? Math.round((b.runs / b.balls) * 1000) / 10 : 0;
  }
  for (const bw of bowlers.values()) {
    bw.overs = formatOvers(bw.legalBalls);
    bw.economy = bw.legalBalls > 0 ? Math.round((bw.runs / (bw.legalBalls / 6)) * 100) / 100 : 0;
  }

  const last = balls[balls.length - 1];
  return {
    innings: last.innings,
    battingTeam: last.battingTeam,
    bowlingTeam: last.bowlingTeam,
    batters: [...batters.values()],
    bowlers: [...bowlers.values()],
    extras,
    fallOfWickets
  };
}
