import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { dbBallToEvent, simulator } from '../engine/simulator.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

export const matchesRouter = Router();

const simulateSchema = z
  .object({
    action: z.enum(['step', 'start', 'pause', 'reset']).default('step')
  })
  .optional();

matchesRouter.get('/matches', async (_req, res, next) => {
  try {
    const matches = await prisma.match.findMany({ orderBy: { createdAt: 'asc' } });

    const enriched = await Promise.all(
      matches.map(async (m) => {
        const lastBall = await prisma.ball.findFirst({
          where: { matchId: m.id },
          orderBy: { seq: 'desc' }
        });
        return {
          id: m.id,
          title: m.title,
          teamA: m.teamA,
          teamACode: m.teamACode,
          teamB: m.teamB,
          teamBCode: m.teamBCode,
          venue: m.venue,
          format: m.format,
          status: m.status,
          currentLoop: m.currentLoop,
          currentInnings: m.currentInnings,
          currentSeq: lastBall ? lastBall.seq : m.currentSeq,
          isPaused: m.isPaused,
          lastScore: lastBall
            ? {
                runs: lastBall.totalRuns,
                wickets: lastBall.wickets,
                overs: lastBall.oversText,
                runRate: lastBall.runRate,
                target: lastBall.target
              }
            : { runs: 0, wickets: 0, overs: '0.0', runRate: 0, target: null }
        };
      })
    );

    res.json({ matches: enriched });
  } catch (err) {
    next(err);
  }
});

// Returns every ball with seq strictly greater than `since`, ordered ascending.
matchesRouter.get('/matches/:id/balls', async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new HttpError(404, 'Match not found');
    }

    let since = 0;
    if (req.query.since !== undefined) {
      const parsed = Number(req.query.since);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new HttpError(400, 'since must be a non-negative integer');
      }
      since = parsed;
    }

    const rows = await prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: since }
      },
      orderBy: { seq: 'asc' }
    });

    res.json({ balls: rows.map(dbBallToEvent) });
  } catch (err) {
    next(err);
  }
});

// Admin-only simulator control: step (default), start, pause (auto-resumes <= 60s), reset (keeps seq monotonic).
matchesRouter.post('/matches/:id/simulate', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new HttpError(404, 'Match not found');
    }

    const parsed = simulateSchema.parse(req.body);
    const action = parsed?.action ?? 'step';

    if (action === 'step') {
      const ball = await simulator.step(matchId);
      res.json({ action, ball });
      return;
    }
    if (action === 'start') {
      simulator.startLoop(matchId);
      res.json({ action, isPaused: false });
      return;
    }
    if (action === 'pause') {
      simulator.pauseLoop(matchId);
      res.json({ action, isPaused: true, maxPauseSeconds: 60 });
      return;
    }
    if (action === 'reset') {
      const state = await simulator.reset(matchId);
      res.json({ action, loop: state.loop, seq: state.seq });
    }
  } catch (err) {
    next(err);
  }
});
