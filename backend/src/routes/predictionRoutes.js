import express from 'express';
import { PredictionResult } from '../models/PredictionResult.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { aiClient } from '../services/aiClient.js';

const router = express.Router();

router.get(
  '/model-info',
  requireAuth,
  asyncHandler(async (req, res) => {
    const info = await aiClient.getModelInfo();
    res.json(info);
  })
);

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const predictions = await PredictionResult.find()
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ predictions });
  })
);

router.post(
  '/predict',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      orderId,
      machineType,
      productType,
      quantity,
      processingSpeed,
      jobComplexity,
      historicalProcessingTime,
      machineUtilization,
      maintenanceCondition,
      deadlineHours,
    } = req.body;

    if (!machineType || !productType || !quantity || !historicalProcessingTime) {
      throw new AppError(
        'machineType, productType, quantity, and historicalProcessingTime are required.',
        400
      );
    }

    const aiResp = await aiClient.predict({
      machine_type: machineType,
      product_type: productType,
      quantity: Number(quantity),
      processing_speed: Number(processingSpeed ?? 1.0),
      job_complexity: Number(jobComplexity ?? 3),
      historical_processing_time: Number(historicalProcessingTime),
      machine_utilization: Number(machineUtilization ?? 65),
      maintenance_condition: Number(maintenanceCondition ?? 85),
      deadline_hours: deadlineHours ? Number(deadlineHours) : null,
    });

    const saved = await PredictionResult.create({
      orderId: orderId || null,
      machineType,
      productType,
      quantity: Number(quantity),
      processingSpeed: Number(processingSpeed ?? 1.0),
      jobComplexity: Number(jobComplexity ?? 3),
      historicalProcessingTime: Number(historicalProcessingTime),
      machineUtilization: Number(machineUtilization ?? 65),
      maintenanceCondition: Number(maintenanceCondition ?? 85),
      predictedProcessingTime: aiResp.predicted_processing_time,
      estimatedCompletionTime: aiResp.estimated_completion_time,
      delayRisk: aiResp.delay_risk,
      confidence: aiResp.confidence,
      uncertaintyRange: {
        minHours: aiResp.uncertainty_range.min_hours,
        maxHours: aiResp.uncertainty_range.max_hours,
      },
      modelUsed: aiResp.model_used,
      isSyntheticModel: aiResp.is_synthetic_model,
      dataNotice: aiResp.data_notice,
      requestedBy: req.user?._id || null,
    });

    res.status(201).json({ prediction: saved });
  })
);

export default router;
