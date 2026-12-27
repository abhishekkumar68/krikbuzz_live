import { LogOut, Shield, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import type { ConnectionStatus } from '../lib/ws';

export type AppView = 'matches' | 'live' | 'scorecard' | 'predict' | 'chat' | 'ask' | 'leaders' | 'auth' | 'admin';

interface HeaderProps {
  view: AppView;
  connStatus: ConnectionStatus;
  onNavigate: (view: AppView) => void;
}

export function Header({ view, connStatus, onNavigate }: HeaderProps) {
  const { user, logout } = useAuth();

  const statusMeta =
    connStatus === 'connected'
      ? { dot: 'bg-ok', text: 'Connected', box: 'bg-ok-dark text-ok-ink border-ok/40' }
      : connStatus === 'reconnecting'
        ? { dot: 'bg-boundary', text: 'Reconnecting…', box: 'bg-boundary-dark text-boundary-ink border-boundary/40' }
        : connStatus === 'connecting'
          ? { dot: 'bg-brand', text: 'Connecting…', box: 'bg-brand-dark text-brand-ink border-brand/40' }
          : { dot: 'bg-live', text: 'Offline', box: 'bg-live-dark text-live-ink border-live/40' };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="flex items-center rounded-lg focus-visible:outline-brand"
            aria-label="Krikbuzz Live home"
          >
            {/* Verbatim light-text logo from design/logo/ */}
            <img
              src="/icons/krikbuzz-logo-dark-bg.svg"
              alt="Krikbuzz Live"
              className="h-8 w-auto sm:h-9"
            />
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1 ml-2">
            {(
              [
                ['matches', 'Matches'],
                ['live', 'Live'],
                ['scorecard', 'Scorecard']
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onNavigate(key)}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                  view === key ? 'bg-card-high text-ink' : 'text-muted hover:text-ink hover:bg-card'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.box}`}
            role="status"
            aria-live="polite"
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
            {statusMeta.text}
          </span>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${
                view === 'admin'
                  ? 'border-brand bg-brand text-black'
                  : 'border-line-strong bg-card text-ink hover:bg-card-high'
              }`}
              aria-label="Admin simulator controls"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden lg:inline max-w-[120px] truncate text-xs font-semibold text-muted">
                {user.name}
              </span>
              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink hover:bg-card-high"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand px-3.5 text-xs font-bold text-black hover:opacity-90"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>Log in</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile connection banner when not connected */}
      {connStatus !== 'connected' && (
        <div
          className={`sm:hidden flex items-center justify-center gap-2 border-t px-4 py-1.5 text-xs font-semibold ${statusMeta.box}`}
          role="status"
          aria-live="polite"
        >
          <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
          {statusMeta.text}
        </div>
      )}
    </header>
  );
}
