import { BarChart3, MessageSquare, Radio, Sparkles, Zap } from 'lucide-react';
import type { AppView } from './Header';

interface BottomNavProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
}

const ITEMS: Array<{ key: AppView; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live', icon: Radio },
  { key: 'predict', label: 'Predict', icon: Zap },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'ask', label: 'Ask', icon: Sparkles },
  { key: 'leaders', label: 'Leaders', icon: BarChart3 }
];

export function BottomNav({ view, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-canvas lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map(({ key, label, icon: Icon }) => {
          const active = view === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onNavigate(key)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? 'bg-brand-dark/50 text-brand' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
