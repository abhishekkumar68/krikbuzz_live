import { Router } from 'express';
import { z } from 'zod';
import { moderateChatMessage } from '../ai/moderation.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { SlidingWindowLimiter } from '../middleware/rateLimit.js';
import { ChatMessageModel, MatchModel } from '../models.js';
import { realtimeHub } from '../realtime/hub.js';

export const chatRouter = Router();

// Per-user sliding window: max 5 messages per 10 seconds -> 429 on the 6th
export const chatLimiter = new SlidingWindowLimiter(5, 10_000);

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(300, 'Message must be 300 characters or fewer')
});

chatRouter.get('/matches/:id/chat', async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const exists = await MatchModel.exists({ _id: matchId });
    if (!exists) throw new HttpError(404, 'Match not found');

    const rows = await ChatMessageModel.find({ matchId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      messages: rows.reverse().map((r) => ({
        id: String(r._id),
        matchId: r.matchId,
        userId: r.userId,
        userName: r.userName,
        text: r.text,
        createdAt: r.createdAt.toISOString()
      }))
    });
  } catch (err) {
    next(err);
  }
});

chatRouter.post('/matches/:id/chat', requireAuth, async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const user = req.user!;

    const exists = await MatchModel.exists({ _id: matchId });
    if (!exists) throw new HttpError(404, 'Match not found');

    const { text } = chatBodySchema.parse(req.body);

    // Rate limit per user: 5 messages per 10 seconds (429 on 6th)
    const rate = chatLimiter.check(`chat:${user.id}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
      throw new HttpError(429, 'Slow down — max 5 messages every 10 seconds');
    }

    // Moderate BEFORE saving or broadcasting (local EN/HI/Hinglish blocklist -> LLM classifier)
    const mod = await moderateChatMessage(text);
    if (!mod.allowed) {
      throw new HttpError(422, mod.reason ?? 'Message blocked for abusive content');
    }

    const saved = await ChatMessageModel.create({
      matchId,
      userId: user.id,
      userName: user.name,
      text
    });

    const dto = {
      id: String(saved._id),
      matchId: saved.matchId,
      userId: saved.userId,
      userName: saved.userName,
      text: saved.text,
      createdAt: saved.createdAt.toISOString()
    };

    void realtimeHub.broadcast(matchId, { type: 'chat', ...dto });
    res.status(201).json({ message: dto });
  } catch (err) {
    next(err);
  }
});
