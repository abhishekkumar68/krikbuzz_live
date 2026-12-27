import type {
  BallEvent,
  ChatMessageDTO,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PublicUser
} from '../../../shared/src/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TOKEN_KEY = 'krikbuzz_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...init, headers });
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  if (!res.ok) {
    const msg = typeof body.error === 'string' ? body.error : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return body as T;
}

export const api = {
  signup: (payload: { email: string; password: string; name: string }) =>
    apiFetch<{ token: string; user: PublicUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getMatches: () => apiFetch<{ matches: MatchSummary[] }>('/api/matches'),

  getBalls: (matchId: string, since = 0) =>
    apiFetch<{ balls: BallEvent[] }>(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`),

  getLeaderboard: (matchId: string) =>
    apiFetch<{
      matchId: string;
      loop: number;
      openPrediction: { innings: number; over: number } | null;
      leaderboard: LeaderboardEntry[];
    }>(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),

  submitPrediction: (matchId: string, payload: { innings: number; over: number; bucket: PredictionBucket }) =>
    apiFetch<{
      prediction: {
        id: string;
        matchId: string;
        loop: number;
        innings: number;
        over: number;
        bucket: PredictionBucket;
        points: number | null;
        createdAt: string;
      };
    }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getChat: (matchId: string) =>
    apiFetch<{ messages: ChatMessageDTO[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat`),

  sendChat: (matchId: string, text: string) =>
    apiFetch<{ message: ChatMessageDTO }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text })
    }),

  askMatch: (matchId: string, question: string) =>
    apiFetch<{ answer: string }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question })
    }),

  simulate: (matchId: string, action: 'step' | 'start' | 'pause' | 'reset') =>
    apiFetch<{ action: string; isPaused?: boolean; ball?: BallEvent; loop?: number; seq?: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ action })
      }
    )
};
