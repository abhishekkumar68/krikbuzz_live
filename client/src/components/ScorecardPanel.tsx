import type { BallEvent } from '../../../shared/src/types';
import { buildClientScorecard } from '../lib/scorecard';
import { EmptyCard } from './StateViews';

interface ScorecardPanelProps {
  inningsBalls: BallEvent[];
}

export function ScorecardPanel({ inningsBalls }: ScorecardPanelProps) {
  const card = buildClientScorecard(inningsBalls);
  if (!card) {
    return <EmptyCard title="Scorecard pending" message="Scorecard details appear once the first ball is bowled." />;
  }

  return (
    <div className="space-y-4">
      <section className="overflow-x-auto rounded-xl border border-line bg-card p-4" aria-label="Batting scorecard">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">
            {card.battingTeam} — Batting
          </h2>
          <span className="text-xs font-semibold text-muted tnum">
            Extras {card.extras.total} (wd {card.extras.wides}, nb {card.extras.noballs}, b {card.extras.byes}, lb {card.extras.legbyes})
          </span>
        </div>

        <table className="w-full min-w-[360px] text-xs">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
              <th className="py-2 pr-2 font-semibold">Batter</th>
              <th className="py-2 px-1.5 text-right font-semibold">R</th>
              <th className="py-2 px-1.5 text-right font-semibold">B</th>
              <th className="py-2 px-1.5 text-right font-semibold">4s</th>
              <th className="py-2 px-1.5 text-right font-semibold">6s</th>
              <th className="py-2 pl-1.5 text-right font-semibold">SR</th>
            </tr>
          </thead>
          <tbody>
            {card.batters.map((b) => (
              <tr key={b.name} className="border-b border-line/60 last:border-b-0">
                <td className="py-2.5 pr-2">
                  <div className="font-semibold text-ink">{b.name}</div>
                  <div className="text-[11px] text-muted">{b.dismissal}</div>
                </td>
                <td className="py-2.5 px-1.5 text-right font-bold tnum text-ink">{b.runs}</td>
                <td className="py-2.5 px-1.5 text-right tnum text-muted">{b.balls}</td>
                <td className="py-2.5 px-1.5 text-right tnum text-muted">{b.fours}</td>
                <td className="py-2.5 px-1.5 text-right tnum text-muted">{b.sixes}</td>
                <td className="py-2.5 pl-1.5 text-right tnum text-ink">{b.strikeRate.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-xl border border-line bg-card p-4" aria-label="Bowling scorecard">
        <h2 className="mb-3 font-display text-base font-bold text-ink">
          {card.bowlingTeam} — Bowling
        </h2>
        <table className="w-full min-w-[320px] text-xs">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
              <th className="py-2 pr-2 font-semibold">Bowler</th>
              <th className="py-2 px-1.5 text-right font-semibold">Ov</th>
              <th className="py-2 px-1.5 text-right font-semibold">R</th>
              <th className="py-2 px-1.5 text-right font-semibold">W</th>
              <th className="py-2 pl-1.5 text-right font-semibold">Econ</th>
            </tr>
          </thead>
          <tbody>
            {card.bowlers.map((bw) => (
              <tr key={bw.name} className="border-b border-line/60 last:border-b-0">
                <td className="py-2.5 pr-2 font-semibold text-ink">{bw.name}</td>
                <td className="py-2.5 px-1.5 text-right tnum text-muted">{bw.overs}</td>
                <td className="py-2.5 px-1.5 text-right tnum text-ink">{bw.runs}</td>
                <td className="py-2.5 px-1.5 text-right font-bold tnum text-live">{bw.wickets}</td>
                <td className="py-2.5 pl-1.5 text-right tnum text-ink">{bw.economy.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {card.fallOfWickets.length > 0 && (
        <section className="rounded-xl border border-line bg-card p-4" aria-label="Fall of wickets">
          <h2 className="mb-2 font-display text-sm font-bold text-ink">Fall of wickets</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {card.fallOfWickets.map((f) => (
              <span
                key={f.wicketNumber}
                className="rounded-lg border border-line-strong bg-canvas px-2.5 py-1.5 tnum text-muted"
              >
                <strong className="text-ink">
                  {f.wicketNumber}-{f.runs}
                </strong>{' '}
                {f.playerOut} ({f.overs})
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
