import { Radio } from 'lucide-react';
import type { MatchSummary } from '../../../shared/src/types';
import { EmptyCard, ErrorCard, LoadingCard } from '../components/StateViews';

interface MatchesPageProps {
  matches: MatchSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelect: (matchId: string) => void;
}

export function MatchesPage({ matches, loading, error, onRetry, onSelect }: MatchesPageProps) {
  if (loading) return <LoadingCard label="Loading matches…" />;
  if (error) return <ErrorCard message={error} onRetry={onRetry} />;
  if (matches.length === 0) {
    return <EmptyCard title="No matches live" message="Matches will appear here once started." />;
  }

  return (
    <section className="mx-auto max-w-3xl space-y-3 py-2" aria-label="Live matches">
      <h1 className="font-display text-xl font-extrabold text-ink">Matches</h1>

      {matches.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onSelect(m.id)}
          className="w-full rounded-xl border border-line bg-card p-4 text-left transition-colors hover:border-brand"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded bg-live px-2 py-0.5 font-display text-[11px] font-extrabold text-black">
              <Radio className="h-3 w-3" aria-hidden="true" />
              {m.isPaused ? 'PAUSED' : 'LIVE'}
            </span>
            <span className="text-xs font-medium text-muted">
              {m.format} • Loop {m.currentLoop}
            </span>
          </div>

          <h2 className="mt-2 font-display text-lg font-bold text-ink">{m.title}</h2>
          <p className="text-xs text-muted">{m.venue}</p>

          {m.lastScore && (
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5 text-sm">
              <span className="font-display font-extrabold text-ink tnum">
                {m.lastScore.runs}/{m.lastScore.wickets}{' '}
                <span className="text-xs font-semibold text-muted">({m.lastScore.overs})</span>
              </span>
              <span className="text-xs font-semibold text-brand">Open match centre →</span>
            </div>
          )}
        </button>
      ))}
    </section>
  );
}
