import { Router } from 'express';
import { z } from 'zod';
import type { BallEvent, LeaderboardEntry, PredictionBucket } from '../../../shared/src/types.js';
import { prisma } from '../db.js';
import { getNextPredictableOver, scorePrediction } from '../engine/scoring.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { realtimeHub } from '../realtime/hub.js';

export const predictionsRouter = Router();

const createPredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+'])
});

export async function buildLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const rows = await prisma.prediction.groupBy({
    by: ['userId'],
    where: { matchId },
    _sum: { points: true },
    _count: { id: true }
  });

  const correctRows = await prisma.prediction.groupBy({
    by: ['userId'],
    where: { matchId, points: 10 },
    _count: { id: true }
  });
  const correctMap = new Map(correctRows.map((r) => [r.userId, r._count.id]));

  const users = await prisma.user.findMany({
    where: { id: { in: rows.map((r) => r.userId) } },
    select: { id: true, name: true }
  });
  const userNameMap = new Map(users.map((u) => [u.id, u.name]));

  const entries: LeaderboardEntry[] = rows
    .map((r) => ({
      rank: 0,
      userId: r.userId,
      name: userNameMap.get(r.userId) ?? 'Fan',
      points: r._sum.points ?? 0,
      correctCount: correctMap.get(r.userId) ?? 0,
      predictionsCount: r._count.id
    }))
    .sort((a, b) => b.points - a.points || b.correctCount - a.correctCount || a.name.localeCompare(b.name));

  return entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
}

/**
 * Called after each ball is saved.
 * - On the FIRST delivery of an over (legal or not), announces prediction lock over WS.
 * - On the LAST delivery of an over (6th legal ball or inningsEnded), scores all unscored
 *   predictions for that (matchId, loop, innings, over) exactly once and broadcasts leaderboard.
 */
export async function handleBallPredictions(ball: BallEvent): Promise<void> {
  // Check if this is the first delivery of this over (lock moment)
  const deliveriesInOver = await prisma.ball.count({
    where: {
      matchId: ball.matchId,
      loop: ball.loop,
      innings: ball.innings,
      over: ball.over
    }
  });
  if (deliveriesInOver === 1) {
    void realtimeHub.broadcast(ball.matchId, {
      type: 'prediction',
      matchId: ball.matchId,
      loop: ball.loop,
      innings: ball.innings,
      over: ball.over,
      status: 'locked'
    });
  }

  const overComplete = (ball.legal && ball.ballInOver === 6) || ball.inningsEnded;
  if (!overComplete) return;

  // Compute total runs in this over (including all extras)
  const overBalls = await prisma.ball.findMany({
    where: {
      matchId: ball.matchId,
      loop: ball.loop,
      innings: ball.innings,
      over: ball.over
    },
    select: { runsOffBat: true, extrasRuns: true }
  });
  const actualRuns = overBalls.reduce((sum, b) => sum + b.runsOffBat + b.extrasRuns, 0);

  // Score unscored predictions atomically (scoredAt: null guard guarantees exactly-once scoring)
  const { scoredCount, winningBucket } = await prisma.$transaction(async (tx) => {
    const unscored = await tx.prediction.findMany({
      where: {
        matchId: ball.matchId,
        loop: ball.loop,
        innings: ball.innings,
        over: ball.over,
        scoredAt: null
      }
    });

    let lastWinningBucket: PredictionBucket = scorePrediction('0-5', actualRuns).winningBucket;
    const now = new Date();
    let count = 0;

    for (const pred of unscored) {
      const { points, winningBucket: wb } = scorePrediction(pred.bucket as PredictionBucket, actualRuns);
      lastWinningBucket = wb;
      const updated = await tx.prediction.updateMany({
        where: { id: pred.id, scoredAt: null },
        data: { points, actualRuns, scoredAt: now }
      });
      count += updated.count;
    }

    return { scoredCount: count, winningBucket: lastWinningBucket };
  });

  void realtimeHub.broadcast(ball.matchId, {
    type: 'prediction',
    matchId: ball.matchId,
    loop: ball.loop,
    innings: ball.innings,
    over: ball.over,
    status: 'scored',
    actualRuns,
    winningBucket
  });

  if (scoredCount > 0) {
    const entries = await buildLeaderboard(ball.matchId);
    void realtimeHub.broadcast(ball.matchId, {
      type: 'leaderboard',
      matchId: ball.matchId,
      entries
    });
  }
}

predictionsRouter.post('/matches/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const userId = req.user!.id;
    const input = createPredictionSchema.parse(req.body);

    const prediction = await prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        select: { id: true, currentLoop: true, currentInnings: true }
      });
      if (!match) {
        throw new HttpError(404, 'Match not found');
      }

      const loop = match.currentLoop;

      // Lock check inside transaction: has ANY delivery (legal or not) been bowled for this over?
      const alreadyBowled = await tx.ball.findFirst({
        where: {
          matchId,
          loop,
          innings: input.innings,
          over: input.over
        },
        select: { id: true }
      });
      if (alreadyBowled) {
        throw new HttpError(409, 'Predictions are locked because this over has already started');
      }

      // Check that the requested over is strictly the next predictable over
      const latestBall = await tx.ball.findFirst({
        where: { matchId, loop },
        orderBy: { seq: 'desc' },
        select: {
          innings: true,
          over: true,
          legal: true,
          ballInOver: true,
          inningsEnded: true,
          matchEnded: true
        }
      });

      const nextTarget = getNextPredictableOver(latestBall, match.currentInnings);
      if (!nextTarget || nextTarget.innings !== input.innings || nextTarget.over !== input.over) {
        throw new HttpError(
          409,
          nextTarget
            ? `Only innings ${nextTarget.innings}, over ${nextTarget.over} is currently open for predictions`
            : 'No over is currently open for predictions'
        );
      }

      // Duplicate prediction check (also backed by DB unique constraint)
      const duplicate = await tx.prediction.findUnique({
        where: {
          userId_matchId_loop_innings_over: {
            userId,
            matchId,
            loop,
            innings: input.innings,
            over: input.over
          }
        },
        select: { id: true }
      });
      if (duplicate) {
        throw new HttpError(409, 'You have already submitted a prediction for this over');
      }

      return tx.prediction.create({
        data: {
          userId,
          matchId,
          loop,
          innings: input.innings,
          over: input.over,
          bucket: input.bucket
        },
        select: {
          id: true,
          matchId: true,
          loop: true,
          innings: true,
          over: true,
          bucket: true,
          points: true,
          createdAt: true
        }
      });
    });

    res.status(201).json({ prediction });
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002') {
      next(new HttpError(409, 'You have already submitted a prediction for this over'));
      return;
    }
    next(err);
  }
});

predictionsRouter.get('/matches/:id/leaderboard', async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, currentLoop: true, currentInnings: true }
    });
    if (!match) {
      throw new HttpError(404, 'Match not found');
    }

    const [entries, latestBall] = await Promise.all([
      buildLeaderboard(matchId),
      prisma.ball.findFirst({
        where: { matchId, loop: match.currentLoop },
        orderBy: { seq: 'desc' },
        select: {
          innings: true,
          over: true,
          legal: true,
          ballInOver: true,
          inningsEnded: true,
          matchEnded: true
        }
      })
    ]);

    res.json({
      matchId,
      loop: match.currentLoop,
      openPrediction: getNextPredictableOver(latestBall, match.currentInnings),
      leaderboard: entries
    });
  } catch (err) {
    next(err);
  }
});
