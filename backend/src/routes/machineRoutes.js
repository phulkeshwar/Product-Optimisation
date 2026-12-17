import express from 'express';
import mongoose from 'mongoose';
import { Machine } from '../models/Machine.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateSystemAlerts } from '../services/notificationService.js';

const router = express.Router();

function validateMachinePayload(body, isUpdate = false) {
  const errors = [];
  if (!isUpdate || body.machineId !== undefined) {
    if (!body.machineId || !String(body.machineId).trim())
      errors.push('Machine ID is required.');
  }
  if (!isUpdate || body.name !== undefined) {
    if (!body.name || !String(body.name).trim()) errors.push('Machine name is required.');
  }
  if (!isUpdate || body.type !== undefined) {
    if (!body.type || !String(body.type).trim()) errors.push('Machine type is required.');
  }
  if (body.processingSpeed !== undefined) {
    const s = Number(body.processingSpeed);
    if (!Number.isFinite(s) || s < 0.2 || s > 5) {
      errors.push('Processing speed must be between 0.2 and 5.0.');
    }
  }
  if (errors.length > 0) {
    throw new AppError('Invalid machine data.', 400, errors);
  }
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { status, type, search } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (type && type !== 'All') filter.type = type;
    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ machineId: rx }, { name: rx }, { type: rx }];
    }
    const machines = await Machine.find(filter).sort({ machineId: 1 });
    res.json({ machines });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const machine = mongoose.Types.ObjectId.isValid(id)
      ? await Machine.findById(id)
      : await Machine.findOne({ machineId: id });
    if (!machine) throw new AppError('Machine not found.', 404);
    res.json({ machine });
  })
);

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    validateMachinePayload(req.body, false);
    const machine = await Machine.create({
      machineId: String(req.body.machineId).trim(),
      name: String(req.body.name).trim(),
      type: String(req.body.type).trim(),
      capabilities: Array.isArray(req.body.capabilities) ? req.body.capabilities : [],
      status: req.body.status || 'Available',
      processingSpeed: Number(req.body.processingSpeed ?? 1.0),
      operatingCostPerHour: Number(req.body.operatingCostPerHour ?? 65),
      energyConsumptionPerHour: Number(req.body.energyConsumptionPerHour ?? 18),
      utilization: Number(req.body.utilization ?? 0),
      maintenanceInfo: req.body.maintenanceInfo || {
        conditionScore: 92,
        notes: 'Commissioned and calibrated.',
        maintenanceWindows: [],
      },
    });
    await evaluateSystemAlerts();
    res.status(201).json({ machine });
  })
);

router.put(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    validateMachinePayload(req.body, true);
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { machineId: id };
    const machine = await Machine.findOne(query);
    if (!machine) throw new AppError('Machine not found.', 404);

    const fields = [
      'machineId',
      'name',
      'type',
      'capabilities',
      'status',
      'processingSpeed',
      'operatingCostPerHour',
      'energyConsumptionPerHour',
      'utilization',
      'maintenanceInfo',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        machine[f] = req.body[f];
      }
    }
    await machine.save();
    await evaluateSystemAlerts();
    res.json({ machine });
  })
);

router.patch(
  '/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, notes } = req.body;
    const allowed = ['Available', 'Running', 'Maintenance', 'Offline'];
    if (!allowed.includes(status)) {
      throw new AppError(`Status must be one of: ${allowed.join(', ')}`, 400);
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { machineId: id };
    const machine = await Machine.findOne(query);
    if (!machine) throw new AppError('Machine not found.', 404);

    machine.status = status;
    if (status === 'Maintenance' || status === 'Offline') {
      machine.utilization = 0;
    }
    if (notes) {
      machine.maintenanceInfo = {
        ...machine.maintenanceInfo?.toObject?.(),
        notes,
      };
    }
    await machine.save();
    await evaluateSystemAlerts();
    res.json({ machine });
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { machineId: id };
    const deleted = await Machine.findOneAndDelete(query);
    if (!deleted) throw new AppError('Machine not found.', 404);
    res.json({ message: `Machine ${deleted.machineId} deleted.` });
  })
);

export default router;
