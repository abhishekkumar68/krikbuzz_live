import { AlertTriangle, Loader2, ShieldOff, WifiOff } from 'lucide-react';

export function LoadingCard({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[140px] flex-col items-center justify-center gap-3 rounded-xl border border-line bg-card p-6 text-muted"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin text-brand" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyCard({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-card p-6 text-center">
      <p className="font-display text-sm font-bold text-ink">{title}</p>
      <p className="mt-1 text-xs text-muted">{message}</p>
    </div>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-xl border border-live/60 bg-live-dark/30 p-5 text-center"
      role="alert"
    >
      <AlertTriangle className="h-6 w-6 text-live" aria-hidden="true" />
      <p className="text-sm font-medium text-live-ink">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-lg bg-live px-4 text-xs font-bold text-black hover:opacity-90"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function ReconnectingBanner() {
  return (
    <div
      className="mb-3 flex items-center gap-2 rounded-xl border border-boundary/50 bg-boundary-dark px-3.5 py-2.5 text-xs font-semibold text-boundary-ink"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Connection lost. Reconnecting and catching up on any missed balls…</span>
    </div>
  );
}

export function ForbiddenCard() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-live/60 bg-card p-6 text-center">
      <ShieldOff className="mx-auto h-8 w-8 text-live" aria-hidden="true" />
      <h2 className="mt-3 font-display text-lg font-bold text-ink">403 — Admin Access Required</h2>
      <p className="mt-1 text-sm text-muted">
        Your account does not have permission to control the match simulator. Sign in with an admin account to continue.
      </p>
    </div>
  );
}
