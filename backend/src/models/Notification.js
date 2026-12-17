import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'DELAY_RISK',
        'MACHINE_BREAKDOWN',
        'MAINTENANCE_REQUIRED',
        'LOW_UTILIZATION',
        'OPTIMIZATION_COMPLETE',
      ],
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ['critical', 'warning', 'info', 'success'],
      default: 'info',
      index: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    relatedEntityType: { type: String, default: null },
    relatedEntityId: { type: String, default: null },
    isRead: { type: Boolean, default: false, index: true },
    dedupKey: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);
