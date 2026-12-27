import { Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessageDTO } from '../../../shared/src/types';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { EmptyCard } from './StateViews';

const MAX_CHAT_LEN = 300;

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessageDTO[];
  onRequireLogin: () => void;
  onSent?: (msg: ChatMessageDTO) => void;
}

export function ChatPanel({ matchId, messages, onRequireLogin, onSent }: ChatPanelProps) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.sendChat(matchId, trimmed);
      setText('');
      onSent?.(res.message);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireLogin();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border border-line bg-card" aria-label="Fan chat">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-sm font-bold text-ink">Fan chat</h2>
        <span className="text-[11px] font-medium text-muted">5 msgs / 10s • Moderated</span>
      </div>

      <div className="max-h-[340px] min-h-[200px] space-y-2.5 overflow-y-auto p-3.5">
        {messages.length === 0 ? (
          <EmptyCard title="No messages yet" message="Start the conversation with fellow fans." />
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-line/70 bg-canvas/60 px-3 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-bold text-brand-ink">{m.userName}</span>
                <span className="text-[10px] text-muted tnum shrink-0">
                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {/* Rendered strictly as plain text (no dangerouslySetInnerHTML) */}
              <p className="mt-0.5 break-words text-xs text-ink">{m.text}</p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-line p-3 space-y-2">
        {error && (
          <p className="rounded-lg border border-live/60 bg-live-dark/40 px-3 py-1.5 text-xs text-live-ink" role="alert">
            {error}
          </p>
        )}

        {!user ? (
          <button
            type="button"
            onClick={onRequireLogin}
            className="min-h-[44px] w-full rounded-lg bg-brand px-4 text-xs font-bold text-black hover:opacity-90"
          >
            Log in to join fan chat
          </button>
        ) : (
          <>
            <label htmlFor="chat-input" className="sr-only">
              Chat message (max 300 characters)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="chat-input"
                type="text"
                value={text}
                maxLength={MAX_CHAT_LEN}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message…"
                className="min-h-[44px] flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink placeholder:text-muted focus:border-brand"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-brand text-black disabled:opacity-40"
                aria-label="Send chat message"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex justify-end text-[11px] text-muted tnum">
              {text.length}/{MAX_CHAT_LEN}
            </div>
          </>
        )}
      </form>
    </section>
  );
}
