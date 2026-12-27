import http from 'node:http';
import { commentaryService } from './ai/commentary.js';
import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { simulator } from './engine/simulator.js';
import { realtimeHub } from './realtime/hub.js';
import { handleBallPredictions } from './routes/predictions.js';

async function bootstrap() {
  // Broadcast every persisted ball IMMEDIATELY; predictions and AI commentary run after.
  simulator.onBall(async (ball) => {
    await realtimeHub.broadcastBall(ball);

    // Non-blocking prediction locking & over scoring
    void handleBallPredictions(ball).catch((err) => {
      console.error('Prediction handler error:', err);
    });

    // Non-blocking AI commentary (cached by ball facts hash, RPM-capped, template fallback)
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
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
