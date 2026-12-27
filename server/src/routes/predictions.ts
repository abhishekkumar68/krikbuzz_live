import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { BallEvent, LeaderboardEntry, PredictionBucket } from '../../../shared/src/types.js';
import { isDuplicateKeyError } from '../db.js';
import { getNextPredictableOver, scorePrediction } from '../engine/scoring.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { BallModel, MatchModel, PredictionModel, UserModel } from '../models.js';
import { realtimeHub } from '../realtime/hub.js';

export const predictionsRouter = Router();

const createPredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+'])
});

export async function buildLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const agg = await PredictionModel.aggregate<{
    _id: string;
    points: number;
    correctCount: number;
    predictionsCount: number;
  }>([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: { $ifNull: ['$points', 0] } },
        correctCount: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
        predictionsCount: { $sum: 1 }
      }
    }
  ]);

  const userIds = agg.map((r) => r._id).filter((id) => mongoose.isValidObjectId(id));
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select('name')
    .lean();
  const userNameMap = new Map(users.map((u) => [String(u._id), u.name]));

  const entries: LeaderboardEntry[] = agg
    .map((r) => ({
      rank: 0,
      userId: r._id,
      name: userNameMap.get(r._id) ?? 'Fan',
      points: r.points,
      correctCount: r.correctCount,
      predictionsCount: r.predictionsCount
    }))
    .sort((a, b) => b.points - a.points || b.correctCount - a.correctCount || a.name.localeCompare(b.name));

  return entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
}

/**
 * Called after each ball is saved.
 * - On the FIRST delivery of an over (legal or not), broadcasts prediction lock event.
 * - On the LAST delivery of an over (6th legal ball or inningsEnded), scores all unscored
 *   predictions for that (matchId, loop, innings, over) EXACTLY ONCE using atomic updates
 *   guarded by `{ scoredAt: null }`, then broadcasts the updated leaderboard.
 */
export async function handleBallPredictions(ball: BallEvent): Promise<void> {
  const deliveriesInOver = await BallModel.countDocuments({
    matchId: ball.matchId,
    loop: ball.loop,
    innings: ball.innings,
    over: ball.over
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

  const overBalls = await BallModel.find({
    matchId: ball.matchId,
    loop: ball.loop,
    innings: ball.innings,
    over: ball.over
  })
    .select('runsOffBat extrasRuns')
    .lean();

  const actualRuns = overBalls.reduce((sum, b) => sum + b.runsOffBat + b.extrasRuns, 0);
  const winningBucket: PredictionBucket = scorePrediction('0-5', actualRuns).winningBucket;

  const unscored = await PredictionModel.find({
    matchId: ball.matchId,
    loop: ball.loop,
    innings: ball.innings,
    over: ball.over,
    scoredAt: null
  }).lean();

  const now = new Date();
  let scoredCount = 0;

  for (const pred of unscored) {
    const { points } = scorePrediction(pred.bucket as PredictionBucket, actualRuns);
    // Atomic update ensures each prediction is scored strictly once even under concurrency
    const updated = await PredictionModel.findOneAndUpdate(
      { _id: pred._id, scoredAt: null },
      { $set: { points, actualRuns, scoredAt: now } },
      { new: true }
    );
    if (updated) scoredCount += 1;
  }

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
  const session = await mongoose.startSession();
  try {
    const matchId = req.params.id;
    const userId = req.user!.id;
    const input = createPredictionSchema.parse(req.body);

    let createdPrediction: {
      id: string;
      matchId: string;
      loop: number;
      innings: number;
      over: number;
      bucket: string;
      points: number | null;
      createdAt: string;
    } | null = null;

    // Transactional lock check + next-over check + duplicate check + insert
    // (Supported natively on MongoDB Atlas replica sets.)
    await session.withTransaction(async () => {
      const match = await MatchModel.findById(matchId)
        .select('currentLoop currentInnings')
        .session(session)
        .lean();
      if (!match) {
        throw new HttpError(404, 'Match not found');
      }

      const loop = match.currentLoop;

      // Lock the moment the first delivery of this over is bowled (legal or not)
      const alreadyBowled = await BallModel.exists({
        matchId,
        loop,
        innings: input.innings,
        over: input.over
      }).session(session);
      if (alreadyBowled) {
        throw new HttpError(409, 'Predictions are locked because this over has already started');
      }

      const latestBall = await BallModel.findOne({ matchId, loop })
        .sort({ seq: -1 })
        .select('innings over legal ballInOver inningsEnded matchEnded')
        .session(session)
        .lean();

      const nextTarget = getNextPredictableOver(latestBall, match.currentInnings);
      if (!nextTarget || nextTarget.innings !== input.innings || nextTarget.over !== input.over) {
        throw new HttpError(
          409,
          nextTarget
            ? `Only innings ${nextTarget.innings}, over ${nextTarget.over} is currently open for predictions`
            : 'No over is currently open for predictions'
        );
      }

      const duplicate = await PredictionModel.exists({
        userId,
        matchId,
        loop,
        innings: input.innings,
        over: input.over
      }).session(session);
      if (duplicate) {
        throw new HttpError(409, 'You have already submitted a prediction for this over');
      }

      const [doc] = await PredictionModel.create(
        [
          {
            userId,
            matchId,
            loop,
            innings: input.innings,
            over: input.over,
            bucket: input.bucket
          }
        ],
        { session }
      );

      createdPrediction = {
        id: String(doc._id),
        matchId: doc.matchId,
        loop: doc.loop,
        innings: doc.innings,
        over: doc.over,
        bucket: doc.bucket,
        points: doc.points ?? null,
        createdAt: doc.createdAt.toISOString()
      };
    });

    res.status(201).json({ prediction: createdPrediction });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      next(new HttpError(409, 'You have already submitted a prediction for this over'));
      return;
    }
    next(err);
  } finally {
    await session.endSession();
  }
});

predictionsRouter.get('/matches/:id/leaderboard', async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const match = await MatchModel.findById(matchId)
      .select('currentLoop currentInnings')
      .lean();
    if (!match) {
      throw new HttpError(404, 'Match not found');
    }

    const [entries, latestBall] = await Promise.all([
      buildLeaderboard(matchId),
      BallModel.findOne({ matchId, loop: match.currentLoop })
        .sort({ seq: -1 })
        .select('innings over legal ballInOver inningsEnded matchEnded')
        .lean()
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
