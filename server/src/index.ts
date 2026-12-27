import http from 'node:http';
import { commentaryService } from './ai/commentary.js';
import { createApp } from './app.js';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { simulator } from './engine/simulator.js';
import { realtimeHub } from './realtime/hub.js';
import { handleBallPredictions } from './routes/predictions.js';
import { seedDatabase } from './seed.js';

async function bootstrap() {
  await connectDb();
  await seedDatabase();

  // Broadcast every persisted ball IMMEDIATELY; predictions and AI commentary run after.
  simulator.onBall(async (ball) => {
    await realtimeHub.broadcastBall(ball);

    void handleBallPredictions(ball).catch((err) => {
      console.error('Prediction handler error:', err);
    });

    void commentaryService
      .generateForBall(ball)
      .then((commentary) => realtimeHub.broadcast(ball.matchId, { type: 'commentary', ...commentary }))
      .catch((err) => {
        console.error('Commentary error:', err);
      });
  });

  simulator.onPauseChange((matchId, isPaused, message) => {
    void realtimeHub.broadcast(matchId, { type: 'status', matchId, isPaused, message });
  });

  await simulator.initDemoMatch();

  const app = createApp();
  const server = http.createServer(app);
  realtimeHub.attach(server);

  server.listen(config.PORT, () => {
    console.log(`Krikbuzz Live server listening on http://localhost:${config.PORT}`);
  });

  const shutdown = async () => {
    console.log('Shutting down...');
    simulator.stopAll();
    await realtimeHub.close();
    server.close();
    await disconnectDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
