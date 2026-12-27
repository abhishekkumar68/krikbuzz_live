import { MongoMemoryReplSet } from 'mongodb-memory-server';

/**
 * Local preview runner — starts a real local MongoDB replica set (supporting
 * Mongoose transactions, unique indexes, and TTL indexes) and boots the exact
 * Krikbuzz Live server at http://localhost:3000 so every feature and UI screen
 * can be tested locally before connecting MongoDB Atlas.
 */
async function startPreview() {
  console.log('Starting local MongoDB replica set for preview...');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 }
  });

  const uri = replSet.getUri('krikbuzz_preview');
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-preview-jwt-secret-at-least-32-chars';
  process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
  process.env.ADMIN_NAME = process.env.ADMIN_NAME || 'Match Admin';
  process.env.PORT = process.env.PORT || '3000';
  process.env.NODE_ENV = 'production';
  process.env.SIMULATOR_AUTO_START = 'true';

  console.log(`MongoDB ready at ${uri}`);
  console.log(`Admin login: ${process.env.ADMIN_EMAIL} / ${process.env.ADMIN_PASSWORD}`);

  // Dynamic import so config.ts reads the freshly set env vars.
  await import('../server/src/index.js');

  const cleanup = async () => {
    await replSet.stop();
  };
  process.once('SIGINT', () => {
    void cleanup();
  });
  process.once('SIGTERM', () => {
    void cleanup();
  });
}

startPreview().catch((err) => {
  console.error('Preview failed:', err);
  process.exit(1);
});
