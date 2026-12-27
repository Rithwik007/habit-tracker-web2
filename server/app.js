import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import { runNotifications } from './jobs/notifications.js';
import habitRoutes from './routes/habits.js';
import userRoutes from './routes/users.js';
import noteRoutes from './routes/notes.js';
import moodRoutes from './routes/moods.js';
import adminRoutes from './routes/admin.js';
import goalRoutes from './routes/goals.js';
import profileRoutes from './routes/profiles.js';
import cronRoutes from './routes/cron.js';

/** Builds the app without connecting or listening, so tests run the real thing. */
export function createApp({ verifyToken, runJob = runNotifications, requestsPerMinute = 300 } = {}) {
  const app = express();
  app.set('trust proxy', 1); // the host's proxy; needed for real client IPs
  app.use(helmet());
  app.use(cors({ origin: config.allowedOrigins }));
  app.use(rateLimit({
    windowMs: 60_000, limit: requestsPerMinute, standardHeaders: true, legacyHeaders: false,
    message: { message: 'Too many requests. Please slow down.' }
  }));
  app.use(express.json({ limit: '300kb' }));

  app.get('/', (req, res) => res.send('Habit Tracker API is running'));
  app.use('/api', cronRoutes(runJob));

  const signedIn = authenticate(verifyToken);
  app.use('/api/habits', signedIn, habitRoutes);
  app.use('/api/users', signedIn, userRoutes);
  app.use('/api/notes', signedIn, noteRoutes);
  app.use('/api/moods', signedIn, moodRoutes);
  app.use('/api/goals', signedIn, goalRoutes);
  app.use('/api/profiles', signedIn, profileRoutes);
  app.use('/api/admin', signedIn, adminRoutes);

  app.use((req, res) => res.status(404).json({ message: 'Not found' }));
  app.use(errorHandler);
  return app;
}
