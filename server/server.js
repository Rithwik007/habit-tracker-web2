import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { ensureIndexes } from './db.js';
import { startScheduler } from './jobs/notifications.js';

process.on('unhandledRejection', (reason) => console.error('[fatal] Unhandled rejection:', reason));
process.on('uncaughtException', (error) => {
  console.error('[fatal] Uncaught exception:', error);
  process.exit(1);
});

if (!config.mongoUri) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

try {
  await mongoose.connect(config.mongoUri, { autoIndex: false });
} catch (err) {
  console.error('[db] Could not connect:', err.message);
  process.exit(1); // the host restarts us; better than serving errors
}
console.log('[db] Connected');
await ensureIndexes();

const scheduler = startScheduler();
const server = createApp().listen(config.port, () => console.log(`Server listening on port ${config.port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    scheduler.stop();
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
