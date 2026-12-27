import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import type { UserRole } from '../../../shared/src/types.js';
import { isDuplicateKeyError } from '../db.js';
import { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { loginRateLimit } from '../middleware/rateLimit.js';
import { UserModel } from '../models.js';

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

    const existing = await UserModel.exists({ email });
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await UserModel.create({
      email,
      name: data.name,
      passwordHash,
      role: 'fan'
    });

    const user = {
      id: String(created._id),
      email: created.email,
      name: created.name,
      role: created.role as UserRole
    };
    const token = signToken(user.id);
    res.status(201).json({ token, user });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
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

    const record = await UserModel.findOne({ email }).select('email name role passwordHash').lean();
    if (!record) {
      throw new HttpError(401, 'Invalid email or password');
    }

    const ok = await bcrypt.compare(data.password, record.passwordHash);
    if (!ok) {
      throw new HttpError(401, 'Invalid email or password');
    }

    const user = {
      id: String(record._id),
      email: record.email,
      name: record.name,
      role: record.role as UserRole
    };
    const token = signToken(user.id);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});
