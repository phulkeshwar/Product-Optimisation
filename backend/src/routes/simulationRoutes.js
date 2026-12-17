import express from 'express';
import { OptimizationRun } from '../models/OptimizationRun.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { executeSimulation } from '../services/scheduleService.js';

const router = express.Router();

router.get(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const runs = await OptimizationRun.find({ runType: 'Simulation' })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('baselineScheduleId', 'label metrics createdAt')
      .populate('optimizedScheduleId', 'label metrics createdAt')
      .lean();
    res.json({ runs });
  })
);

router.post(
  '/run',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { scenario, weights } = req.body || {};
    if (!scenario || typeof scenario !== 'object') {
      throw new AppError('Simulation scenario configuration is required.', 400);
    }

    const result = await executeSimulation({
      scenario,
      weights,
      userId: req.user?._id,
    });
    res.status(201).json(result);
  })
);

export default router;
