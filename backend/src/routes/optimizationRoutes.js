import express from 'express';
import { OptimizationRun } from '../models/OptimizationRun.js';
import { ProductionSchedule } from '../models/ProductionSchedule.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import {
  executeBaselineOnly,
  executeOptimization,
} from '../services/scheduleService.js';

const router = express.Router();

router.get(
  '/latest',
  requireAuth,
  asyncHandler(async (req, res) => {
    const latestRun = await OptimizationRun.findOne({ runType: 'Optimization' })
      .sort({ createdAt: -1 })
      .populate('baselineScheduleId')
      .populate('optimizedScheduleId')
      .lean();

    if (!latestRun) {
      const [baseline, optimized] = await Promise.all([
        ProductionSchedule.findOne({ mode: 'Baseline' }).sort({ createdAt: -1 }).lean(),
        ProductionSchedule.findOne({ mode: 'AI_Optimized' }).sort({ createdAt: -1 }).lean(),
      ]);
      return res.json({
        run: null,
        baseline,
        optimized,
        comparison: null,
      });
    }

    res.json({
      run: latestRun,
      baseline: latestRun.baselineScheduleId,
      optimized: latestRun.optimizedScheduleId,
      comparison: latestRun.comparison,
    });
  })
);

router.get(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const runs = await OptimizationRun.find({ runType: 'Optimization' })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('baselineScheduleId', 'label metrics solverStatus createdAt')
      .populate('optimizedScheduleId', 'label metrics solverStatus solveTimeSeconds createdAt')
      .lean();
    res.json({ runs });
  })
);

router.post(
  '/baseline',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { strategy = 'EDD' } = req.body || {};
    const baseline = await executeBaselineOnly({
      strategy,
      userId: req.user?._id,
    });
    res.status(201).json({ baseline });
  })
);

router.post(
  '/run',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      baselineStrategy = 'EDD',
      useMlPredictions = true,
      weights = {},
      timeLimitSeconds = 10,
      applyToDatabase = true,
    } = req.body || {};

    const result = await executeOptimization({
      baselineStrategy,
      useMlPredictions,
      weights,
      timeLimitSeconds,
      applyToDatabase,
      userId: req.user?._id,
    });

    res.status(201).json(result);
  })
);

export default router;
