import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';

import { env } from './config/env.js';
import { getDbMode } from './config/db.js';
import { errorHandler, asyncHandler } from './middleware/errorHandler.js';
import { requireAuth } from './middleware/auth.js';
import { aiClient } from './services/aiClient.js';
import { seedDatabase } from './seed/seedData.js';

import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import machineRoutes from './routes/machineRoutes.js';
import predictionRoutes from './routes/predictionRoutes.js';
import optimizationRoutes from './routes/optimizationRoutes.js';
import simulationRoutes from './routes/simulationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : [env.corsOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get(
    '/api/health',
    asyncHandler(async (req, res) => {
      let aiStatus = { status: 'unreachable' };
      try {
        aiStatus = await aiClient.health();
      } catch (err) {
        aiStatus = { status: 'unreachable', error: err.message };
      }
      res.json({
        status: 'ok',
        service: 'optifactory-backend',
        database: {
          connected: mongoose.connection.readyState === 1,
          mode: getDbMode(),
        },
        aiService: aiStatus,
      });
    })
  );

  app.post(
    '/api/system/reseed',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await seedDatabase({ forceReset: true });
      res.json({ message: 'Demo factory dataset restored.', ...result });
    })
  );

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/machines', machineRoutes);
  app.use('/api/predictions', predictionRoutes);
  app.use('/api/optimization', optimizationRoutes);
  app.use('/api/simulation', simulationRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use(errorHandler);
  return app;
}
