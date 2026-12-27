import type { BallEvent, CommentaryDTO } from '../../../shared/src/types';
import { BallChip } from './BallChip';
import { EmptyCard } from './StateViews';

interface BallFeedProps {
  balls: BallEvent[];
  commentaryMap: Record<number, CommentaryDTO>;
}

function defaultLine(ball: BallEvent): string {
  if (ball.wicket.kind && ball.wicket.playerOut) {
    return `${ball.bowler} to ${ball.striker}, OUT! ${ball.wicket.playerOut} (${ball.wicket.kind}).`;
  }
  if (ball.extras.type === 'wide') {
    return `${ball.bowler} to ${ball.striker}, wide (+${ball.extras.runs}).`;
  }
  if (ball.extras.type === 'noball') {
    return `${ball.bowler} to ${ball.striker}, no-ball (+${ball.extras.runs + ball.runsOffBat}).`;
  }
  if (ball.extras.type === 'bye' || ball.extras.type === 'legbye') {
    return `${ball.bowler} to ${ball.striker}, ${ball.extras.type} (+${ball.extras.runs}).`;
  }
  if (ball.runsOffBat === 6) return `${ball.bowler} to ${ball.striker}, SIX!`;
  if (ball.runsOffBat === 4) return `${ball.bowler} to ${ball.striker}, FOUR!`;
  if (ball.runsOffBat === 0) return `${ball.bowler} to ${ball.striker}, dot ball.`;
  return `${ball.bowler} to ${ball.striker}, ${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'}.`;
}

export function BallFeed({ balls, commentaryMap }: BallFeedProps) {
  const newestFirst = [...balls].reverse().slice(0, 40);

  return (
    <section aria-label="Ball-by-ball feed" className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-ink">Ball-by-ball</h2>
        <span className="text-xs font-medium text-muted">Newest first</span>
      </div>

      {newestFirst.length === 0 ? (
        <EmptyCard
          title="Waiting for the first ball"
          message="The live match simulator pushes a delivery every 2.5 seconds."
        />
      ) : (
        <div className="space-y-2">
          {newestFirst.map((ball) => {
            const comm = commentaryMap[ball.seq];
            const isWicket = Boolean(ball.wicket.kind);
            return (
              <article
                key={ball.seq}
                className={`animate-feed-enter flex items-start gap-3 rounded-xl border p-3.5 ${
                  isWicket ? 'border-live bg-card' : 'border-line bg-card'
                }`}
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="text-[11px] font-semibold text-muted tnum">
                    {ball.over - 1}.{ball.ballInOver}
                  </span>
                  <BallChip ball={ball} />
                </div>

                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-xs sm:text-sm leading-relaxed text-ink">
                    {comm ? comm.text : defaultLine(ball)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted tnum">
                    {ball.score.runs}/{ball.score.wickets} ({ball.score.overs})
                  </p>
                </div>

                {comm && (
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      comm.source === 'llm'
                        ? 'border-brand/50 bg-brand-dark text-brand-ink'
                        : 'border-line-strong bg-card-high text-muted'
                    }`}
                    title={comm.source === 'llm' ? 'AI-generated commentary' : 'Grounded template commentary'}
                  >
                    AI
                  </span>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
