export type UserRole = 'fan' | 'admin';

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface ScoreSnapshot {
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
}

export interface BallEvent {
  matchId: string;
  seq: number;
  loop: number;
  innings: number;
  over: number;
  ballInOver: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: {
    type: ExtraType;
    runs: number;
  };
  wicket: {
    kind: string | null;
    playerOut: string | null;
  };
  legal: boolean;
  score: ScoreSnapshot;
  battingTeam: string;
  bowlingTeam: string;
  inningsEnded: boolean;
  matchEnded: boolean;
  createdAt: string;
}

export interface MatchSummary {
  id: string;
  title: string;
  teamA: string;
  teamACode: string;
  teamB: string;
  teamBCode: string;
  venue: string;
  format: string;
  status: string;
  currentLoop: number;
  currentInnings: number;
  currentSeq: number;
  isPaused: boolean;
  lastScore?: ScoreSnapshot;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  correctCount: number;
  predictionsCount: number;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface CommentaryDTO {
  matchId: string;
  ballSeq: number;
  text: string;
  source: 'llm' | 'template';
}

// Note: Only "ball" messages carry the top-level field `seq` per API contract.
export type WsServerMessage =
  | ({ type: 'ball' } & BallEvent)
  | {
      type: 'snapshot';
      matchId: string;
      loop: number;
      innings: number;
      latestSeq: number;
      battingTeam: string;
      bowlingTeam: string;
      score: ScoreSnapshot;
      isPaused: boolean;
    }
  | ({ type: 'commentary' } & CommentaryDTO)
  | ({ type: 'chat' } & ChatMessageDTO)
  | {
      type: 'leaderboard';
      matchId: string;
      entries: LeaderboardEntry[];
    }
  | {
      type: 'prediction';
      matchId: string;
      loop: number;
      innings: number;
      over: number;
      status: 'locked' | 'scored';
      actualRuns?: number;
      winningBucket?: PredictionBucket;
    }
  | {
      type: 'status';
      matchId: string;
      isPaused: boolean;
      message?: string;
    };
