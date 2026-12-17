import mongoose from 'mongoose';

const maintenanceWindowSchema = new mongoose.Schema(
  {
    startHours: { type: Number, required: true, min: 0 },
    endHours: { type: Number, required: true, min: 0.1 },
    reason: { type: String, default: 'Scheduled Maintenance' },
  },
  { _id: false }
);

const machineSchema = new mongoose.Schema(
  {
    machineId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true, index: true },
    capabilities: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['Available', 'Running', 'Maintenance', 'Offline'],
      default: 'Available',
      index: true,
    },
    processingSpeed: { type: Number, required: true, default: 1.0, min: 0.2, max: 5.0 },
    operatingCostPerHour: { type: Number, required: true, default: 65, min: 0 },
    energyConsumptionPerHour: { type: Number, required: true, default: 18, min: 0 },
    utilization: { type: Number, default: 0, min: 0, max: 100 },
    maintenanceInfo: {
      lastMaintenance: { type: Date, default: Date.now },
      nextMaintenance: { type: Date, default: () => new Date(Date.now() + 14 * 86400000) },
      conditionScore: { type: Number, default: 90, min: 0, max: 100 },
      notes: { type: String, default: 'Operating within nominal tolerances.' },
      maintenanceWindows: { type: [maintenanceWindowSchema], default: [] },
    },
  },
  { timestamps: true }
);

export const Machine = mongoose.model('Machine', machineSchema);
