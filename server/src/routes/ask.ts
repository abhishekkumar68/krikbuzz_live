import { Router } from 'express';
import { z } from 'zod';
import { askMatch } from '../ai/ask.js';
import { getScript } from '../engine/cricket.js';
import { dbBallToEvent } from '../engine/simulator.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createRateLimitMiddleware, getClientIp } from '../middleware/rateLimit.js';
import { BallModel, MatchModel, type BallDoc } from '../models.js';

export const askRouter = Router();

// Public endpoint, rate-limited by IP (20 questions / minute)
export const askRateLimit = createRateLimitMiddleware({
  maxRequests: 20,
  windowMs: 60_000,
  keyFn: (req) => `ask:${getClientIp(req)}`,
  message: 'Too many questions. Please wait a minute and try again.'
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Question is too short').max(300, 'Question is too long')
});

askRouter.post('/matches/:id/ask', askRateLimit.middleware, async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const match = await MatchModel.findById(matchId).lean();
    if (!match) throw new HttpError(404, 'Match not found');

    const { question } = askSchema.parse(req.body);

    const rows = await BallModel.find({
      matchId,
      loop: match.currentLoop,
      innings: match.currentInnings
    })
      .sort({ seq: 1 })
      .lean();

    const balls = rows.map((r) => dbBallToEvent(r as unknown as BallDoc));

    const playerSet = new Set<string>();
    for (const b of balls) {
      playerSet.add(b.striker);
      playerSet.add(b.nonStriker);
      playerSet.add(b.bowler);
    }
    if (playerSet.size === 0) {
      const script = getScript(match.scriptIndex);
      for (const p of [...script.playersA, ...script.playersB]) playerSet.add(p);
    }

    const { answer } = await askMatch(question, balls, [...playerSet]);
    res.json({ answer });
  } catch (err) {
    next(err);
  }
});
