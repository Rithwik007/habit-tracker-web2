import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { config } from '../config.js';

const digest = (s) => crypto.createHash('sha256').update(s).digest();

/** `run` is the same job the internal scheduler uses; see jobs/notifications.js */
export default function cronRoutes(run) {
  const router = express.Router();

  // Called by an external scheduler, which also wakes a sleeping host.
  // Header only: secrets in a query string end up in access logs.
  router.get('/cron-notify', async (req, res) => {
    const given = req.headers['x-cron-secret'];
    if (!config.cronSecret || typeof given !== 'string' || !crypto.timingSafeEqual(digest(given), digest(config.cronSecret))) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    res.json({ ok: true, ...(await run()) });
  });

  // Is the process up? Cheap; used to keep the host awake.
  router.get('/ping', (req, res) => res.json({ ok: true, message: 'pong' }));

  // Can it do useful work? Fails when the database is unreachable.
  router.get('/health', async (req, res) => {
    try {
      if (mongoose.connection.readyState !== 1) throw new Error('not connected');
      await mongoose.connection.db.admin().ping();
      res.json({ ok: true, database: 'up' });
    } catch {
      res.status(503).json({ ok: false, database: 'down' });
    }
  });

  return router;
}
