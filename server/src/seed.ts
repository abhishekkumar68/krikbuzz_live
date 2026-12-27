import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { getScript } from './engine/cricket.js';
import { MatchModel, UserModel } from './models.js';

export async function seedDatabase(): Promise<void> {
  const adminEmail = config.ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(config.ADMIN_PASSWORD, 10);

  await UserModel.findOneAndUpdate(
    { email: adminEmail },
    {
      $set: {
        email: adminEmail,
        name: config.ADMIN_NAME.trim(),
        passwordHash,
        role: 'admin'
      }
    },
    { upsert: true, new: true }
  );

  const script = getScript(0);
  await MatchModel.findOneAndUpdate(
    { _id: 'demo' },
    {
      $setOnInsert: {
        _id: 'demo',
        title: script.title,
        teamA: script.teamA,
        teamACode: script.teamACode,
        teamB: script.teamB,
        teamBCode: script.teamBCode,
        venue: script.venue,
        format: 'T20',
        status: 'live',
        currentLoop: 1,
        currentInnings: 1,
        currentSeq: 0,
        scriptIndex: 0,
        isPaused: false
      }
    },
    { upsert: true, new: true }
  );

  console.log(`Seeded admin (${adminEmail}) and demo match.`);
}

// Run standalone when executed via `npm run db:seed`
const isDirect = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isDirect) {
  connectDb()
    .then(seedDatabase)
    .then(() => disconnectDb())
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
