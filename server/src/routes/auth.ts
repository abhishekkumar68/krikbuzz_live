import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { loginRateLimit } from '../middleware/rateLimit.js';

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(80)
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z.string().min(1, 'Password is required').max(128)
});

// Signup always creates a "fan" and ignores any role field supplied by the client.
authRouter.post('/auth/signup', async (req, res, next) => {
  try {
    const data = signupSchema.parse(req.body);
    const email = data.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        name: data.name,
        passwordHash,
        role: 'fan'
      },
      select: { id: true, email: true, name: true, role: true }
    });

    const token = signToken(user.id);
    res.status(201).json({ token, user });
  } catch (err) {
    // Handle race condition on unique email constraint
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002') {
      next(new HttpError(409, 'An account with this email already exists'));
      return;
    }
    next(err);
  }
});

authRouter.post('/auth/login', loginRateLimit.middleware, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const email = data.email.toLowerCase();

    const record = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, role: true, passwordHash: true }
    });

    if (!record) {
      throw new HttpError(401, 'Invalid email or password');
    }

    const ok = await bcrypt.compare(data.password, record.passwordHash);
    if (!ok) {
      throw new HttpError(401, 'Invalid email or password');
    }

    const user = { id: record.id, email: record.email, name: record.name, role: record.role };
    const token = signToken(user.id);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});
