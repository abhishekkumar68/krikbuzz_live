import { Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../../shared/src/types';
import { useAuth } from '../lib/auth';
import { EmptyCard, ErrorCard, LoadingCard } from './StateViews';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function LeaderboardPanel({ entries, loading, error, onRetry }: LeaderboardPanelProps) {
  const { user } = useAuth();

  if (loading) return <LoadingCard label="Loading leaderboard…" />;
  if (error) return <ErrorCard message={error} onRetry={onRetry} />;

  return (
    <section className="rounded-xl border border-line bg-card p-4" aria-label="Prediction leaderboard">
      <div className="mb-3 flex items-center gap-2">
        <Trophy className="h-4 w-4 text-boundary" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-ink">Leaderboard</h2>
      </div>

      {entries.length === 0 ? (
        <EmptyCard
          title="No rankings yet"
          message="Submit an over prediction to claim the top spot."
        />
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-[2.25rem_1fr_auto_auto] gap-2 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted border-b border-line">
            <span>#</span>
            <span>Fan</span>
            <span className="text-right">Hits</span>
            <span className="text-right">Pts</span>
          </div>
          {entries.map((entry) => {
            const isMe = user?.id === entry.userId;
            return (
              <div
                key={entry.userId}
                className={`grid grid-cols-[2.25rem_1fr_auto_auto] items-center gap-2 rounded-lg px-2 py-2.5 text-xs ${
                  isMe ? 'border border-brand bg-brand-dark/50' : 'bg-canvas/40'
                }`}
              >
                <span className="font-display font-bold tnum text-muted">{entry.rank}</span>
                <span className="truncate font-semibold text-ink">
                  {entry.name} {isMe ? '(You)' : ''}
                </span>
                <span className="text-right tnum text-muted">{entry.correctCount}</span>
                <span className="text-right font-display font-extrabold tnum text-boundary">
                  {entry.points}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
