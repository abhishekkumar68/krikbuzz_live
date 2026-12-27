import mongoose from 'mongoose';
import { config } from './config.js';
import { BallModel, CommentaryCacheModel, MatchModel, PredictionModel, UserModel } from './models.js';

let connectPromise: Promise<typeof mongoose> | null = null;

/**
 * Connects to MongoDB Atlas and ensures all required unique and TTL indexes exist.
 */
export async function connectDb(uri = config.MONGODB_URI): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (!connectPromise) {
    connectPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10_000
    });
  }
  await connectPromise;
  await ensureIndexes();
  return mongoose;
}

export async function ensureIndexes(): Promise<void> {
  await Promise.all([
    UserModel.createIndexes(),
    MatchModel.createIndexes(),
    BallModel.createIndexes(),
    PredictionModel.createIndexes(),
    CommentaryCacheModel.createIndexes()
  ]);
}

export async function disconnectDb(): Promise<void> {
  connectPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  );
}
