import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import mongoose from 'mongoose';
import authRouter from './routes/authRoutes.js';
import monitorsRouter from './routes/monitorRoutes.js';
import incidentsRouter from './routes/incidentRoutes.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { allowedOrigins } from './config/env.js';

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function isAllowedOrigin(origin) {
  if (!origin) return true; // curl / Postman / server-to-server
  return allowedOrigins.includes(origin);
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        if (isAllowedOrigin(origin)) return cb(null, true);
        return cb(new Error('Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '100kb' }));

  // Server & MongoDB health check
  app.get('/api/health', (req, res) => {
    const dbState = mongoose.connection.readyState;
    const ok = dbState === 1;
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      service: 'pulseops-lite-api',
      uptime: Math.round(process.uptime() * 100) / 100,
      db: DB_STATES[dbState] || 'unknown',
      timestamp: new Date().toISOString(),
    });
  });

  // Auth routes have their own stricter limiter
  app.use('/api/auth', authRouter);

  app.use('/api', apiLimiter);
  app.use('/api/monitors', monitorsRouter);
  app.use('/api/incidents', incidentsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
