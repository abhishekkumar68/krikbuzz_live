import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { useState } from 'react';
import { ForbiddenCard } from '../components/StateViews';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

interface AdminPageProps {
  matchId: string;
  isPaused: boolean;
  latestSeq: number;
  currentLoop: number;
}

export function AdminPage({ matchId, isPaused, latestSeq, currentLoop }: AdminPageProps) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.role !== 'admin') {
    return (
      <div className="py-6">
        <ForbiddenCard />
      </div>
    );
  }

  const run = async (action: 'step' | 'start' | 'pause' | 'reset') => {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await api.simulate(matchId, action);
      if (action === 'step' && res.ball) {
        setFeedback(`Bowled ball seq #${res.ball.seq} (${res.ball.score.runs}/${res.ball.score.wickets}, ${res.ball.score.overs}).`);
      } else if (action === 'start') {
        setFeedback('Live simulator started.');
      } else if (action === 'pause') {
        setFeedback('Simulator paused (auto-resumes within 60 seconds).');
      } else if (action === 'reset') {
        setFeedback(`Started loop ${res.loop} (seq kept monotonic at #${res.seq}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulator action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 py-4">
      <section className="rounded-xl border border-line bg-card p-5">
        <h1 className="font-display text-xl font-extrabold text-ink">Admin Simulator Control</h1>
        <p className="mt-1 text-xs text-muted">
          Match <strong className="text-ink">{matchId}</strong> • Loop{' '}
          <strong className="text-ink tnum">{currentLoop}</strong> • Latest seq{' '}
          <strong className="text-ink tnum">#{latestSeq}</strong> • Status:{' '}
          <strong className={isPaused ? 'text-boundary' : 'text-ok'}>
            {isPaused ? 'Paused (auto-resumes ≤ 60s)' : 'Running'}
          </strong>
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => run('step')}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-black hover:opacity-90 disabled:opacity-50"
          >
            <StepForward className="h-4 w-4" aria-hidden="true" />
            Step 1 ball
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => run('start')}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-ok bg-ok-dark px-4 text-sm font-bold text-ok-ink hover:opacity-90 disabled:opacity-50"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Start loop
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => run('pause')}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-boundary bg-boundary-dark px-4 text-sm font-bold text-boundary-ink hover:opacity-90 disabled:opacity-50"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause (≤ 60s)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => run('reset')}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-live bg-live-dark px-4 text-sm font-bold text-live-ink hover:opacity-90 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Next script loop
          </button>
        </div>

        {feedback && (
          <p className="mt-4 rounded-lg border border-ok/50 bg-ok-dark/40 px-3 py-2 text-xs text-ok-ink" role="status">
            {feedback}
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-lg border border-live/60 bg-live-dark/40 px-3 py-2 text-xs text-live-ink" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
