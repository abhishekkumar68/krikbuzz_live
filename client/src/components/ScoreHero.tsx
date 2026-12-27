import type { BallEvent, MatchSummary } from '../../../shared/src/types';
import { buildClientScorecard } from '../lib/scorecard';
import { BallChip } from './BallChip';

interface ScoreHeroProps {
  match: MatchSummary | null;
  inningsBalls: BallEvent[];
  latestBall: BallEvent | null;
  isPaused: boolean;
  onOpenScorecard?: () => void;
}

export function ScoreHero({ match, inningsBalls, latestBall, isPaused, onOpenScorecard }: ScoreHeroProps) {
  const score = latestBall?.score ?? match?.lastScore ?? { runs: 0, wickets: 0, overs: '0.0', runRate: 0, target: null };
  const battingName = latestBall?.battingTeam ?? match?.teamA ?? 'Match';
  const battingCode =
    match && latestBall
      ? latestBall.battingTeam === match.teamA
        ? match.teamACode
        : match.teamBCode
      : match?.teamACode ?? 'LIVE';
  const inningsNum = latestBall?.innings ?? match?.currentInnings ?? 1;

  const scorecard = buildClientScorecard(inningsBalls);
  const striker = latestBall ? scorecard?.batters.find((b) => b.name === latestBall.striker) : undefined;
  const nonStriker = latestBall ? scorecard?.batters.find((b) => b.name === latestBall.nonStriker) : undefined;
  const bowler = latestBall ? scorecard?.bowlers.find((bw) => bw.name === latestBall.bowler) : undefined;

  const currentOverNum = latestBall?.over;
  const thisOverBalls = currentOverNum ? inningsBalls.filter((b) => b.over === currentOverNum) : [];
  const thisOverRuns = thisOverBalls.reduce((sum, b) => sum + b.runsOffBat + b.extras.runs, 0);

  let runsNeeded = 0;
  let ballsLeft = 0;
  let rrr: string | null = null;
  if (score.target !== null) {
    runsNeeded = Math.max(0, score.target - score.runs);
    const legalBowled = inningsBalls.filter((b) => b.legal).length;
    ballsLeft = Math.max(0, 120 - legalBowled);
    if (ballsLeft > 0) {
      rrr = (runsNeeded / (ballsLeft / 6)).toFixed(2);
    }
  }

  return (
    <div className="space-y-3">
      {/* Main Score Card */}
      <section className="rounded-xl border border-line bg-card p-4" aria-label="Live score">
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center rounded bg-live px-1.5 py-0.5 font-display text-[11px] font-extrabold text-black">
              {isPaused ? 'PAUSED' : 'LIVE'}
            </span>
            <span className="truncate font-medium">
              {battingName} • {inningsNum === 1 ? '1st' : '2nd'} Innings
            </span>
          </div>
          <span className="font-semibold tnum shrink-0">CRR {score.runRate.toFixed(2)}</span>
        </div>

        {/* Screen-reader live region announces score & wicket updates politely */}
        <div className="mt-2.5 flex items-baseline gap-2.5" aria-live="polite" aria-atomic="true">
          <span className="font-display text-sm font-bold tracking-wide text-muted">{battingCode}</span>
          <span className="font-display text-4xl font-extrabold leading-none tracking-tight text-ink tnum">
            {score.runs}/{score.wickets}
          </span>
          <span className="text-sm font-semibold text-muted tnum">({score.overs})</span>
        </div>

        {score.target !== null ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs font-semibold">
            <span className="text-muted">
              Target <span className="text-ink tnum">{score.target}</span> • Need{' '}
              <span className="text-boundary tnum">{runsNeeded}</span> off{' '}
              <span className="text-ink tnum">{ballsLeft}</span>
            </span>
            {rrr && (
              <span className="tnum text-boundary">RRR {rrr}</span>
            )}
          </div>
        ) : match ? (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs text-muted">
            <span>{match.venue}</span>
            {onOpenScorecard && (
              <button
                type="button"
                onClick={onOpenScorecard}
                className="font-semibold text-brand hover:underline"
              >
                Full scorecard
              </button>
            )}
          </div>
        ) : null}
      </section>

      {/* Active Batters & Bowler Mini Table */}
      {(striker || nonStriker || bowler) && (
        <section className="rounded-xl border border-line bg-card p-3.5" aria-label="Current batters and bowler">
          <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted border-b border-line">
            <span>Batter</span>
            <span className="text-right">R(B)</span>
            <span className="text-right">4s</span>
            <span className="text-right">6s</span>
            <span className="text-right">SR</span>
          </div>

          {[
            { row: striker, onStrike: true },
            { row: nonStriker, onStrike: false }
          ]
            .filter((x) => x.row)
            .map(({ row, onStrike }) => (
              <div
                key={row!.name}
                className="grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-x-3 py-2 text-xs border-b border-line/60 last:border-b-0"
              >
                <span className={`truncate font-semibold ${onStrike ? 'text-ink' : 'text-muted'}`}>
                  {onStrike && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-boundary" aria-hidden="true" />}
                  {row!.name}
                  {onStrike ? '*' : ''}
                </span>
                <span className="text-right font-bold tnum text-ink">
                  {row!.runs}({row!.balls})
                </span>
                <span className="text-right tnum text-muted">{row!.fours}</span>
                <span className="text-right tnum text-muted">{row!.sixes}</span>
                <span className="text-right tnum text-ink">{row!.strikeRate.toFixed(1)}</span>
              </div>
            ))}

          {bowler && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
              <span className="truncate font-semibold text-ink">{bowler.name}</span>
              <span className="tnum text-muted shrink-0">
                Ov <span className="text-ink font-semibold">{bowler.overs}</span> • R{' '}
                <span className="text-ink font-semibold">{bowler.runs}</span> • W{' '}
                <span className="text-live font-bold">{bowler.wickets}</span>
              </span>
            </div>
          )}
        </section>
      )}

      {/* This Over Strip */}
      {thisOverBalls.length > 0 && (
        <section className="rounded-xl border border-line bg-card p-3.5" aria-label="This over deliveries">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-display text-sm font-bold text-ink">Over {currentOverNum}</p>
              <p className="text-xs text-muted tnum">{thisOverRuns} runs</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {thisOverBalls.map((b) => (
                <BallChip key={b.seq} ball={b} size="sm" />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
