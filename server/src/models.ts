import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

// --- User ---
const userSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], default: 'fan', required: true },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
userSchema.index({ email: 1 }, { unique: true });

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId };
export const UserModel: Model<UserDoc> =
  (mongoose.models.User as Model<UserDoc>) || mongoose.model<UserDoc>('User', userSchema);

// --- Match ---
// Also holds the atomic `currentSeq` counter incremented via findOneAndUpdate + $inc.
const matchSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    teamA: { type: String, required: true },
    teamACode: { type: String, required: true },
    teamB: { type: String, required: true },
    teamBCode: { type: String, required: true },
    venue: { type: String, required: true },
    format: { type: String, default: 'T20' },
    status: { type: String, default: 'live' },
    currentLoop: { type: Number, default: 1 },
    currentInnings: { type: Number, default: 1 },
    currentSeq: { type: Number, default: 0 },
    scriptIndex: { type: Number, default: 0 },
    isPaused: { type: Boolean, default: false },
    pausedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
  },
  { timestamps: true, versionKey: false }
);

export type MatchDoc = InferSchemaType<typeof matchSchema>;
export const MatchModel: Model<MatchDoc> =
  (mongoose.models.Match as Model<MatchDoc>) || mongoose.model<MatchDoc>('Match', matchSchema);

// --- Ball ---
// Unique per (matchId, seq). Automatically pruned after ~24 hours via MongoDB TTL index.
const ballSchema = new Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    loop: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    ballInOver: { type: Number, required: true },
    striker: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    runsOffBat: { type: Number, required: true },
    extrasType: { type: String, enum: ['wide', 'noball', 'bye', 'legbye', null], default: null },
    extrasRuns: { type: Number, default: 0 },
    wicketKind: { type: String, default: null },
    playerOut: { type: String, default: null },
    legal: { type: Boolean, required: true },
    totalRuns: { type: Number, required: true },
    wickets: { type: Number, required: true },
    oversText: { type: String, required: true },
    runRate: { type: Number, required: true },
    target: { type: Number, default: null },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    inningsEnded: { type: Boolean, default: false },
    matchEnded: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, loop: 1, innings: 1, over: 1 });
// TTL index: MongoDB expires demo balls older than 24 hours (86,400 seconds)
ballSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86_400 });

export type BallDoc = InferSchemaType<typeof ballSchema> & { _id: mongoose.Types.ObjectId };
export const BallModel: Model<BallDoc> =
  (mongoose.models.Ball as Model<BallDoc>) || mongoose.model<BallDoc>('Ball', ballSchema);

// --- Prediction ---
// Unique strictly per (userId, matchId, loop, innings, over).
const predictionSchema = new Schema(
  {
    userId: { type: String, required: true },
    matchId: { type: String, required: true },
    loop: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
    points: { type: Number, default: null },
    actualRuns: { type: Number, default: null },
    scoredAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
predictionSchema.index({ userId: 1, matchId: 1, loop: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, loop: 1, innings: 1, over: 1 });
predictionSchema.index({ matchId: 1, userId: 1 });

export type PredictionDoc = InferSchemaType<typeof predictionSchema> & { _id: mongoose.Types.ObjectId };
export const PredictionModel: Model<PredictionDoc> =
  (mongoose.models.Prediction as Model<PredictionDoc>) ||
  mongoose.model<PredictionDoc>('Prediction', predictionSchema);

// --- ChatMessage ---
const chatMessageSchema = new Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    text: { type: String, required: true, maxlength: 300 },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
chatMessageSchema.index({ matchId: 1, createdAt: -1 });

export type ChatMessageDoc = InferSchemaType<typeof chatMessageSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const ChatMessageModel: Model<ChatMessageDoc> =
  (mongoose.models.ChatMessage as Model<ChatMessageDoc>) ||
  mongoose.model<ChatMessageDoc>('ChatMessage', chatMessageSchema);

// --- CommentaryCache ---
const commentaryCacheSchema = new Schema(
  {
    factHash: { type: String, required: true },
    text: { type: String, required: true },
    source: { type: String, enum: ['llm', 'template'], required: true },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
commentaryCacheSchema.index({ factHash: 1 }, { unique: true });

export type CommentaryCacheDoc = InferSchemaType<typeof commentaryCacheSchema>;
export const CommentaryCacheModel: Model<CommentaryCacheDoc> =
  (mongoose.models.CommentaryCache as Model<CommentaryCacheDoc>) ||
  mongoose.model<CommentaryCacheDoc>('CommentaryCache', commentaryCacheSchema);
