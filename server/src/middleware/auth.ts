import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import type { PublicUser, UserRole } from '../../../shared/src/types.js';
import { config } from '../config.js';
import { UserModel } from '../models.js';

export interface AuthPayload {
  sub: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies AuthPayload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn']
  });
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Verifies Bearer JWT and loads the current user and role from MongoDB.
 * Roles are never trusted from the token payload alone.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  let payload: AuthPayload;
  try {
    payload = jwt.verify(token, config.JWT_SECRET) as AuthPayload;
    if (!payload?.sub || !mongoose.isValidObjectId(payload.sub)) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  try {
    const user = await UserModel.findById(payload.sub).select('email name role').lean();
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }
    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role as UserRole
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
