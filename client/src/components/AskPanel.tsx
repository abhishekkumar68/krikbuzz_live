import { Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';

interface AskPanelProps {
  matchId: string;
}

interface QaItem {
  id: number;
  question: string;
  answer: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'What happened in the last over?',
  'How many fours and sixes?',
  'Show fall of wickets'
];

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function AskPanel({ matchId }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QaItem[]>([]);

  const speechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
          .SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition
      : undefined;

  const submitQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setError(null);
    setAsking(true);
    try {
      const res = await api.askMatch(matchId, q);
      setHistory((prev) => [{ id: Date.now(), question: q, answer: res.answer }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer right now');
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  const toggleVoice = () => {
    if (!speechCtor) return;
    const recognition = new speechCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <section className="space-y-3 rounded-xl border border-line bg-card p-4" aria-label="Ask the match">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-ink">Ask the match</h2>
      </div>
      <p className="text-xs text-muted">
        Answers are computed strictly from stored ball-by-ball match data. Predictions and opinions are refused.
      </p>

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => submitQuestion(s)}
            disabled={asking}
            className="min-h-[34px] rounded-full border border-line-strong bg-canvas px-3 text-[11px] font-medium text-muted hover:border-brand hover:text-ink"
          >
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <label htmlFor="ask-input" className="sr-only">
          Ask a factual question about the current match
        </label>
        <input
          id="ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, last over…"
          maxLength={300}
          className="min-h-[44px] flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink placeholder:text-muted focus:border-brand"
        />
        {speechCtor && (
          <button
            type="button"
            onClick={toggleVoice}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border ${
              listening
                ? 'border-live bg-live text-black'
                : 'border-line-strong bg-card-high text-ink hover:border-brand'
            }`}
            aria-label="Ask with voice"
            title="Ask with voice"
          >
            {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        <button
          type="submit"
          disabled={asking || !question.trim()}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-brand text-black disabled:opacity-40"
          aria-label="Submit question"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      {error && (
        <p className="rounded-lg border border-live/60 bg-live-dark/40 px-3 py-2 text-xs text-live-ink" role="alert">
          {error}
        </p>
      )}

      {history.length > 0 && (
        <div className="max-h-[260px] space-y-2.5 overflow-y-auto pt-1">
          {history.map((item) => (
            <div key={item.id} className="space-y-1.5 rounded-lg border border-line bg-canvas/70 p-3 text-xs">
              <p className="font-semibold text-brand-ink">{item.question}</p>
              <p className="text-ink leading-relaxed">{item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
