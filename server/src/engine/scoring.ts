import type { PredictionBucket } from '../../../shared/src/types.js';
import { MAX_OVERS } from './cricket.js';

export const BUCKET_ORDER: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

/**
 * Maps total runs in an over (including extras) to a prediction bucket.
 * Boundaries: 0..5 -> "0-5", 6..10 -> "6-10", 11+ -> "11+".
 */
export function runsToBucket(totalRuns: number): PredictionBucket {
  if (totalRuns <= 5) return '0-5';
  if (totalRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a prediction against the actual runs in the over:
 * - 10 points for exact bucket match
 * - 3 points for an adjacent bucket (|idxA - idxB| === 1)
 * - 0 points otherwise ("0-5" vs "11+")
 */
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  points: number;
  winningBucket: PredictionBucket;
} {
  const winningBucket = runsToBucket(actualRuns);
  const diff = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(winningBucket));
  const points = diff === 0 ? 10 : diff === 1 ? 3 : 0;
  return { points, winningBucket };
}

/**
 * Determines the single next over that has not started yet (and is therefore open for predictions).
 * - If no ball has been bowled in the current loop: { innings: 1, over: 1 }
 * - If the latest ball ended innings 1: { innings: 2, over: 1 }
 * - If the latest ball ended an over (< 20): { innings: last.innings, over: last.over + 1 }
 * - If an over is currently in progress (ball already bowled, legal or not): next over is (last.over + 1)
 * - Returns null if over 20 is already in progress or match just ended (before loop rotation).
 */
export function getNextPredictableOver(lastBall: {
  innings: number;
  over: number;
  legal: boolean;
  ballInOver: number;
  inningsEnded: boolean;
  matchEnded: boolean;
} | null, currentInnings: number): { innings: number; over: number } | null {
  if (!lastBall || lastBall.matchEnded) {
    return { innings: currentInnings === 2 ? 2 : 1, over: 1 };
  }
  if (lastBall.inningsEnded) {
    return lastBall.innings === 1 ? { innings: 2, over: 1 } : { innings: 1, over: 1 };
  }
  const nextOver = lastBall.over + 1;
  if (nextOver > MAX_OVERS) {
    return null;
  }
  return { innings: lastBall.innings, over: nextOver };
}
