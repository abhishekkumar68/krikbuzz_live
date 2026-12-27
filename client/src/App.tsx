import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BallEvent,
  ChatMessageDTO,
  CommentaryDTO,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket
} from '../../shared/src/types';
import { AskPanel } from './components/AskPanel';
import { BallFeed } from './components/BallFeed';
import { BottomNav } from './components/BottomNav';
import { ChatPanel } from './components/ChatPanel';
import { Header, type AppView } from './components/Header';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { PredictPanel, type SubmittedPrediction } from './components/PredictPanel';
import { ScorecardPanel } from './components/ScorecardPanel';
import { ScoreHero } from './components/ScoreHero';
import { ErrorCard, LoadingCard, ReconnectingBanner } from './components/StateViews';
import { api } from './lib/api';
import { useMatchSocket } from './lib/ws';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { MatchesPage } from './pages/MatchesPage';

type SideTab = 'predict' | 'chat' | 'ask' | 'leaders';

export function App() {
  const [matchId, setMatchId] = useState('demo');
  const [view, setView] = useState<AppView>('live');
  const [sideTab, setSideTab] = useState<SideTab>('predict');

  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [ballsLoading, setBallsLoading] = useState(true);
  const [ballsError, setBallsError] = useState<string | null>(null);
  const [initialSince, setInitialSince] = useState(0);

  const [commentaryMap, setCommentaryMap] = useState<Record<number, CommentaryDTO>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [lbError, setLbError] = useState<string | null>(null);

  const [openTarget, setOpenTarget] = useState<{ innings: number; over: number } | null>(null);
  const [predHistory, setPredHistory] = useState<SubmittedPrediction[]>([]);
  const [lastPredResult, setLastPredResult] = useState<{
    innings: number;
    over: number;
    actualRuns: number;
    winningBucket: PredictionBucket;
  } | null>(null);

  const [isPaused, setIsPaused] = useState(false);

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === matchId) ?? null,
    [matches, matchId]
  );

  const loadMatches = useCallback(async () => {
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const res = await api.getMatches();
      setMatches(res.matches);
      const current = res.matches.find((m) => m.id === matchId);
      if (current) setIsPaused(current.isPaused);
    } catch (err) {
      setMatchesError(err instanceof Error ? err.message : 'Failed to load matches');
    } finally {
      setMatchesLoading(false);
    }
  }, [matchId]);

  const loadBalls = useCallback(async () => {
    setBallsLoading(true);
    setBallsError(null);
    try {
      const res = await api.getBalls(matchId, 0);
      setBalls(res.balls);
      if (res.balls.length > 0) {
        setInitialSince(res.balls[res.balls.length - 1].seq);
      }
    } catch (err) {
      setBallsError(err instanceof Error ? err.message : 'Failed to load ball feed');
    } finally {
      setBallsLoading(false);
    }
  }, [matchId]);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError(null);
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard);
      setOpenTarget(res.openPrediction);
    } catch (err) {
      setLbError(err instanceof Error ? err.message : 'Failed to load leaderboard');
    } finally {
      setLbLoading(false);
    }
  }, [matchId]);

  const loadChat = useCallback(async () => {
    try {
      const res = await api.getChat(matchId);
      setChatMessages(res.messages);
    } catch {
      // Non-fatal: live socket messages still arrive
    }
  }, [matchId]);

  useEffect(() => {
    void loadMatches();
    void loadBalls();
    void loadLeaderboard();
    void loadChat();
  }, [loadMatches, loadBalls, loadLeaderboard, loadChat]);

  const handleBall = useCallback((ball: BallEvent) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      const next = [...prev, ball];
      // Keep last 400 balls in memory to stay light on low-end phones
      return next.length > 400 ? next.slice(next.length - 400) : next;
    });

    // Update open prediction target immediately on client
    if (ball.matchEnded) {
      setOpenTarget({ innings: 1, over: 1 });
    } else if (ball.inningsEnded) {
      setOpenTarget({ innings: ball.innings === 1 ? 2 : 1, over: 1 });
    } else if (ball.over < 20) {
      setOpenTarget({ innings: ball.innings, over: ball.over + 1 });
    } else {
      setOpenTarget(null);
    }
  }, []);

  const { status: connStatus, lastSeq } = useMatchSocket(matchId, initialSince, {
    onBall: handleBall,
    onCommentary: (comm) => {
      setCommentaryMap((prev) => ({ ...prev, [comm.ballSeq]: comm }));
    },
    onChat: (msg) => {
      setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-80)));
    },
    onLeaderboard: (entries) => {
      setLeaderboard(entries);
    },
    onPredictionEvent: (ev) => {
      if (ev.status === 'scored' && ev.actualRuns !== undefined && ev.winningBucket) {
        setLastPredResult({
          innings: ev.innings,
          over: ev.over,
          actualRuns: ev.actualRuns,
          winningBucket: ev.winningBucket
        });
        setPredHistory((prev) =>
          prev.map((p) => {
            if (p.innings !== ev.innings || p.over !== ev.over) return p;
            const order = ['0-5', '6-10', '11+'] as const;
            const diff = Math.abs(order.indexOf(p.bucket) - order.indexOf(ev.winningBucket!));
            const points = diff === 0 ? 10 : diff === 1 ? 3 : 0;
            return { ...p, actualRuns: ev.actualRuns, winningBucket: ev.winningBucket, points };
          })
        );
      }
    },
    onStatusEvent: (ev) => {
      setIsPaused(ev.isPaused);
    }
  });

  // Restrict scorecard & hero to current loop + current innings
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const activeLoop = latestBall?.loop ?? activeMatch?.currentLoop ?? 1;
  const activeInnings = latestBall?.innings ?? activeMatch?.currentInnings ?? 1;

  const inningsBalls = useMemo(
    () => balls.filter((b) => b.loop === activeLoop && b.innings === activeInnings),
    [balls, activeLoop, activeInnings]
  );

  const goLogin = () => setView('auth');

  const handlePredSubmitted = (pred: SubmittedPrediction) => {
    setPredHistory((prev) => [pred, ...prev.filter((p) => !(p.innings === pred.innings && p.over === pred.over))]);
  };

  const handleChatSent = (msg: ChatMessageDTO) => {
    setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-80)));
  };

  const renderSidePanel = (tab: SideTab) => {
    if (tab === 'predict') {
      return (
        <PredictPanel
          matchId={matchId}
          openTarget={openTarget}
          lastPredictionResult={lastPredResult}
          onRequireLogin={goLogin}
          onSubmitted={handlePredSubmitted}
          history={predHistory}
        />
      );
    }
    if (tab === 'chat') {
      return (
        <ChatPanel
          matchId={matchId}
          messages={chatMessages}
          onRequireLogin={goLogin}
          onSent={handleChatSent}
        />
      );
    }
    if (tab === 'ask') {
      return <AskPanel matchId={matchId} />;
    }
    return (
      <LeaderboardPanel
        entries={leaderboard}
        loading={lbLoading}
        error={lbError}
        onRetry={loadLeaderboard}
      />
    );
  };

  return (
    <div className="min-h-screen bg-canvas text-ink pb-20 lg:pb-8">
      <Header view={view} connStatus={connStatus} onNavigate={setView} />

      <main className="mx-auto max-w-7xl px-4 py-4">
        {connStatus === 'reconnecting' && <ReconnectingBanner />}

        {view === 'auth' ? (
          <AuthPage onSuccess={() => setView('live')} />
        ) : view === 'admin' ? (
          <AdminPage
            matchId={matchId}
            isPaused={isPaused}
            latestSeq={lastSeq}
            currentLoop={activeLoop}
          />
        ) : view === 'matches' ? (
          <MatchesPage
            matches={matches}
            loading={matchesLoading}
            error={matchesError}
            onRetry={loadMatches}
            onSelect={(id) => {
              setMatchId(id);
              setView('live');
            }}
          />
        ) : view === 'scorecard' ? (
          ballsLoading ? (
            <LoadingCard label="Loading scorecard…" />
          ) : ballsError ? (
            <ErrorCard message={ballsError} onRetry={loadBalls} />
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              <ScoreHero
                match={activeMatch}
                inningsBalls={inningsBalls}
                latestBall={latestBall}
                isPaused={isPaused}
              />
              <ScorecardPanel inningsBalls={inningsBalls} />
            </div>
          )
        ) : view === 'predict' || view === 'chat' || view === 'ask' || view === 'leaders' ? (
          <div className="mx-auto max-w-xl space-y-4 lg:max-w-7xl">
            <div className="lg:hidden space-y-3">
              <ScoreHero
                match={activeMatch}
                inningsBalls={inningsBalls}
                latestBall={latestBall}
                isPaused={isPaused}
                onOpenScorecard={() => setView('scorecard')}
              />
              {renderSidePanel(view)}
            </div>
            <div className="hidden lg:grid lg:grid-cols-[340px_1fr_360px] lg:gap-4 lg:items-start">
              <div className="sticky top-20">
                <ScoreHero
                  match={activeMatch}
                  inningsBalls={inningsBalls}
                  latestBall={latestBall}
                  isPaused={isPaused}
                  onOpenScorecard={() => setView('scorecard')}
                />
              </div>
              <BallFeed balls={inningsBalls} commentaryMap={commentaryMap} />
              <div className="sticky top-20 space-y-3">
                <div className="grid grid-cols-4 rounded-xl border border-line bg-card p-1" role="tablist">
                  {(
                    [
                      ['predict', 'Predict'],
                      ['chat', 'Chat'],
                      ['ask', 'Ask'],
                      ['leaders', 'Leaders']
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={view === key}
                      onClick={() => {
                        setSideTab(key);
                        setView(key);
                      }}
                      className={`min-h-[40px] rounded-lg text-xs font-bold ${
                        view === key ? 'bg-brand text-black' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {renderSidePanel(view)}
              </div>
            </div>
          </div>
        ) : ballsLoading ? (
          <LoadingCard label="Connecting to live match…" />
        ) : ballsError ? (
          <ErrorCard message={ballsError} onRetry={loadBalls} />
        ) : (
          /* Default LIVE view: 1-col mobile, 3-col desktop matching live_match_desktop mockup */
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr_360px] lg:items-start">
            <div className="space-y-3 lg:sticky lg:top-20">
              <ScoreHero
                match={activeMatch}
                inningsBalls={inningsBalls}
                latestBall={latestBall}
                isPaused={isPaused}
                onOpenScorecard={() => setView('scorecard')}
              />

              {/* Mobile quick predict banner (no "2x streak" text!) */}
              {openTarget && (
                <button
                  type="button"
                  onClick={() => setView('predict')}
                  className="flex min-h-[56px] w-full items-center justify-between rounded-xl bg-brand px-4 py-3 text-left text-black lg:hidden"
                >
                  <div>
                    <p className="font-display text-sm font-extrabold">Predict next over</p>
                    <p className="text-xs font-semibold text-black/80">
                      Inn {openTarget.innings}, Over {openTarget.over} is open • 10 pts exact
                    </p>
                  </div>
                  <span className="font-display text-lg font-extrabold" aria-hidden="true">
                    →
                  </span>
                </button>
              )}
            </div>

            <BallFeed balls={inningsBalls} commentaryMap={commentaryMap} />

            {/* Desktop right sidebar with tabbed Predict / Chat / Ask / Leaders */}
            <aside className="hidden lg:block lg:sticky lg:top-20 space-y-3" aria-label="Interactive match panel">
              <div className="grid grid-cols-4 rounded-xl border border-line bg-card p-1" role="tablist">
                {(
                  [
                    ['predict', 'Predict'],
                    ['chat', 'Chat'],
                    ['ask', 'Ask'],
                    ['leaders', 'Leaders']
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={sideTab === key}
                    onClick={() => setSideTab(key)}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                      sideTab === key ? 'bg-brand text-black' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {renderSidePanel(sideTab)}
            </aside>
          </div>
        )}
      </main>

      <BottomNav view={view} onNavigate={setView} />
    </div>
  );
}
