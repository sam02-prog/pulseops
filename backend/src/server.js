import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { startScheduler } from './services/healthChecker.js';

async function main() {
  await connectDB(env.MONGODB_URI);

  const app = createApp();
  const server = app.listen(env.PORT, env.HOST, () => {
    console.log(`[api] Listening on http://${env.HOST}:${env.PORT}`);
  });

  const stopScheduler = startScheduler(env.CHECK_TICK_MS);
  console.log(`[scheduler] Health check loop started (tick ${env.CHECK_TICK_MS}ms)`);

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[api] ${signal} received, shutting down gracefully...`);

    stopScheduler();

    const forceExit = setTimeout(() => {
      console.error('[api] Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
    forceExit.unref();

    server.close(async () => {
      try {
        await disconnectDB();
      } catch (err) {
        console.error('[db] Disconnect error:', err.message);
      }
      clearTimeout(forceExit);
      console.log('[api] Shutdown complete');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
