import express from 'express';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateSystemAlerts } from '../services/notificationService.js';

const router = express.Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.query.refresh === 'true') {
      const prefs = req.user?.preferences || {};
      await evaluateSystemAlerts({
        lowUtilThreshold: prefs.lowUtilizationThresholdPct ?? 40,
        maintThreshold: prefs.maintenanceConditionAlertThreshold ?? 70,
      });
    }
    const notifications = await Notification.find()
      .sort({ isRead: 1, createdAt: -1 })
      .limit(50)
      .lean();
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  })
);

router.post(
  '/evaluate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const prefs = req.user?.preferences || {};
    await evaluateSystemAlerts({
      lowUtilThreshold: prefs.lowUtilizationThresholdPct ?? 40,
      maintThreshold: prefs.maintenanceConditionAlertThreshold ?? 70,
    });
    const notifications = await Notification.find()
      .sort({ isRead: 1, createdAt: -1 })
      .limit(50)
      .lean();
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  })
);

router.patch(
  '/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ isRead: false }, { $set: { isRead: true } });
    res.json({ message: 'All alerts marked as read.' });
  })
);

router.patch(
  '/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const notif = await Notification.findByIdAndUpdate(
      req.params.id,
      { $set: { isRead: true } },
      { new: true }
    );
    if (!notif) throw new AppError('Notification not found.', 404);
    res.json({ notification: notif });
  })
);

export default router;
