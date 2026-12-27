import { CheckCircle2, Lock, Star } from 'lucide-react';
import { useState } from 'react';
import type { PredictionBucket } from '../../../shared/src/types';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';

export interface SubmittedPrediction {
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns?: number;
  winningBucket?: PredictionBucket;
  points?: number;
}

interface PredictPanelProps {
  matchId: string;
  openTarget: { innings: number; over: number } | null;
  lastPredictionResult: {
    innings: number;
    over: number;
    actualRuns: number;
    winningBucket: PredictionBucket;
  } | null;
  onRequireLogin: () => void;
  onSubmitted: (pred: SubmittedPrediction) => void;
  history: SubmittedPrediction[];
}

const BUCKETS: Array<{ value: PredictionBucket; sub: string }> = [
  { value: '0-5', sub: 'Tight' },
  { value: '6-10', sub: 'Steady' },
  { value: '11+', sub: 'Big over' }
];

export function PredictPanel({
  matchId,
  openTarget,
  lastPredictionResult,
  onRequireLogin,
  onSubmitted,
  history
}: PredictPanelProps) {
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentPick = openTarget
    ? history.find((p) => p.innings === openTarget.innings && p.over === openTarget.over)
    : undefined;

  const submit = async (bucket: PredictionBucket) => {
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!openTarget) return;

    setError(null);
    setSubmitting(true);
    try {
      await api.submitPrediction(matchId, {
        innings: openTarget.innings,
        over: openTarget.over,
        bucket
      });
      onSubmitted({
        innings: openTarget.innings,
        over: openTarget.over,
        bucket
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireLogin();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to submit prediction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {lastPredictionResult && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border border-ok/50 bg-ok-dark/60 px-3.5 py-2.5 text-xs"
          role="status"
        >
          <div className="flex items-center gap-2 text-ok-ink">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Over {lastPredictionResult.over} result:{' '}
              <strong className="tnum">{lastPredictionResult.actualRuns}</strong> runs ({lastPredictionResult.winningBucket})
            </span>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-line bg-card p-4" aria-label="Predict next over">
        {!openTarget ? (
          <div className="flex items-center gap-3 text-muted">
            <Lock className="h-5 w-5 shrink-0 text-boundary" aria-hidden="true" />
            <div>
              <p className="font-display text-sm font-bold text-ink">Predictions locked</p>
              <p className="text-xs">Waiting for the next over or innings to open.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-dark px-2.5 py-1 text-[11px] font-semibold text-brand-ink">
                <span className={`h-2 w-2 rounded-full ${currentPick ? 'bg-ok' : 'bg-boundary'}`} aria-hidden="true" />
                {currentPick ? 'Submitted' : 'Open'}
              </span>
              <span className="text-xs font-semibold text-muted tnum">
                Inn {openTarget.innings} • Ov {openTarget.over}
              </span>
            </div>

            <h2 className="mt-3 font-display text-xl font-extrabold text-ink">
              Runs in over {openTarget.over}?
            </h2>
            <p className="mt-1 text-xs text-muted">
              {currentPick
                ? `You picked ${currentPick.bucket}. Locks when the first delivery is bowled.`
                : 'Pick a bucket before the first ball of the over (legal or extra).'}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {BUCKETS.map((b) => {
                const selected = currentPick?.bucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    disabled={submitting || Boolean(currentPick)}
                    onClick={() => submit(b.value)}
                    className={`flex min-h-[76px] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-colors disabled:cursor-not-allowed ${
                      selected
                        ? 'border-brand bg-brand text-black'
                        : 'border-line-strong bg-card-high/60 text-ink hover:border-brand hover:bg-brand-dark/50'
                    }`}
                  >
                    <span className="font-display text-lg font-extrabold tnum">{b.value}</span>
                    <span className={`text-[11px] font-medium ${selected ? 'text-black/80' : 'text-muted'}`}>
                      {b.sub}
                    </span>
                  </button>
                );
              })}
            </div>

            {!user && (
              <p className="mt-3 text-xs text-muted">
                <button type="button" onClick={onRequireLogin} className="font-semibold text-brand hover:underline">
                  Log in
                </button>{' '}
                to submit your prediction and appear on the leaderboard.
              </p>
            )}

            {error && (
              <p className="mt-3 rounded-lg border border-live/60 bg-live-dark/40 px-3 py-2 text-xs text-live-ink" role="alert">
                {error}
              </p>
            )}

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-canvas/60 px-3 py-2 text-xs text-muted">
              <Star className="h-4 w-4 shrink-0 text-boundary" aria-hidden="true" />
              <span>10 points exact, 3 points for the neighbouring bucket, else 0.</span>
            </div>
          </>
        )}
      </section>

      {history.length > 0 && (
        <section className="space-y-2" aria-label="Your recent predictions">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-muted">
            Your calls
          </h3>
          {history.slice(0, 5).map((p) => (
            <div
              key={`${p.innings}-${p.over}`}
              className="flex items-center justify-between rounded-xl border border-line bg-card px-3.5 py-2.5 text-xs"
            >
              <span className="font-semibold text-ink tnum">
                Inn {p.innings} Ov {p.over}{' '}
                <span className="font-normal text-muted">• Picked {p.bucket}</span>
              </span>
              {p.points !== undefined ? (
                <span
                  className={`rounded-md px-2 py-0.5 font-bold tnum ${
                    p.points === 10
                      ? 'bg-ok-dark text-ok-ink'
                      : p.points === 3
                        ? 'bg-boundary-dark text-boundary-ink'
                        : 'bg-card-high text-muted'
                  }`}
                >
                  +{p.points} pts
                </span>
              ) : (
                <span className="rounded-md bg-brand-dark px-2 py-0.5 font-semibold text-brand-ink">
                  Pending
                </span>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
