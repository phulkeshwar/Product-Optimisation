import express from 'express';
import mongoose from 'mongoose';
import { ProductionOrder } from '../models/ProductionOrder.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateSystemAlerts } from '../services/notificationService.js';

const router = express.Router();

function validateOrderPayload(body, isUpdate = false) {
  const errors = [];
  if (!isUpdate || body.orderId !== undefined) {
    if (!body.orderId || !String(body.orderId).trim()) errors.push('Order ID is required.');
  }
  if (!isUpdate || body.productName !== undefined) {
    if (!body.productName || !String(body.productName).trim())
      errors.push('Product name is required.');
  }
  if (!isUpdate || body.quantity !== undefined) {
    const q = Number(body.quantity);
    if (!Number.isFinite(q) || q < 1) errors.push('Quantity must be at least 1.');
  }
  if (!isUpdate || body.deadline !== undefined) {
    if (!body.deadline || Number.isNaN(new Date(body.deadline).getTime())) {
      errors.push('Valid deadline date is required.');
    }
  }
  if (!isUpdate || body.estimatedProcessingTime !== undefined) {
    const est = Number(body.estimatedProcessingTime);
    if (!Number.isFinite(est) || est <= 0) {
      errors.push('Estimated processing time (hours) must be greater than 0.');
    }
  }
  if (Array.isArray(body.dependencies) && body.orderId) {
    if (body.dependencies.includes(String(body.orderId).trim())) {
      errors.push('An order cannot depend on itself.');
    }
  }
  if (errors.length > 0) {
    throw new AppError('Invalid production order input.', 400, errors);
  }
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { search, priority, status } = req.query;
    const filter = {};
    if (priority && priority !== 'All') filter.priority = priority;
    if (status && status !== 'All') filter.status = status;
    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ orderId: rx }, { productName: rx }, { productType: rx }];
    }

    const orders = await ProductionOrder.find(filter).sort({ deadline: 1, createdAt: -1 });
    res.json({ orders });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const order = mongoose.Types.ObjectId.isValid(id)
      ? await ProductionOrder.findById(id)
      : await ProductionOrder.findOne({ orderId: id });
    if (!order) throw new AppError('Production order not found.', 404);
    res.json({ order });
  })
);

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    validateOrderPayload(req.body, false);
    const order = await ProductionOrder.create({
      orderId: String(req.body.orderId).trim(),
      productName: String(req.body.productName).trim(),
      productType: req.body.productType || 'Aerospace Bracket',
      quantity: Number(req.body.quantity),
      priority: req.body.priority || 'Medium',
      orderCreationDate: req.body.orderCreationDate
        ? new Date(req.body.orderCreationDate)
        : new Date(),
      deadline: new Date(req.body.deadline),
      estimatedProcessingTime: Number(req.body.estimatedProcessingTime),
      actualProcessingTime:
        req.body.actualProcessingTime != null && req.body.actualProcessingTime !== ''
          ? Number(req.body.actualProcessingTime)
          : null,
      complexity: Number(req.body.complexity || 3),
      requiredMachines: Array.isArray(req.body.requiredMachines)
        ? req.body.requiredMachines
        : [],
      dependencies: Array.isArray(req.body.dependencies) ? req.body.dependencies : [],
      status: req.body.status || 'Pending',
      notes: req.body.notes || '',
    });

    await evaluateSystemAlerts();
    res.status(201).json({ order });
  })
);

router.put(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    validateOrderPayload(req.body, true);
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { orderId: id };
    const existing = await ProductionOrder.findOne(query);
    if (!existing) throw new AppError('Production order not found.', 404);

    const updatable = [
      'orderId',
      'productName',
      'productType',
      'quantity',
      'priority',
      'orderCreationDate',
      'deadline',
      'estimatedProcessingTime',
      'actualProcessingTime',
      'complexity',
      'requiredMachines',
      'dependencies',
      'status',
      'assignedMachineId',
      'notes',
    ];

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        existing[key] = req.body[key];
      }
    }
    await existing.save();
    await evaluateSystemAlerts();
    res.json({ order: existing });
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { orderId: id };
    const deleted = await ProductionOrder.findOneAndDelete(query);
    if (!deleted) throw new AppError('Production order not found.', 404);
    res.json({ message: `Order ${deleted.orderId} deleted.` });
  })
);

export default router;
