import mongoose from 'mongoose';

const scheduledJobSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true },
    productName: { type: String, required: true },
    productType: { type: String, default: 'Custom' },
    quantity: { type: Number, default: 1 },
    priority: { type: String, default: 'Medium' },
    machineId: { type: String, required: true },
    machineName: { type: String, required: true },
    machineType: { type: String, required: true },
    startHours: { type: Number, required: true },
    endHours: { type: Number, required: true },
    durationHours: { type: Number, required: true },
    deadlineHours: { type: Number, required: true },
    tardinessHours: { type: Number, default: 0 },
    isLate: { type: Boolean, default: false },
    predictedDelayStatus: { type: String, default: 'On Time' },
    operatingCost: { type: Number, default: 0 },
    energyKwh: { type: Number, default: 0 },
  },
  { _id: false }
);

const productionScheduleSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ['Baseline', 'AI_Optimized', 'Simulation'],
      required: true,
      index: true,
    },
    label: { type: String, required: true },
    solverStatus: { type: String, default: 'DETERMINISTIC_BASELINE' },
    solveTimeSeconds: { type: Number, default: 0 },
    scheduledJobs: { type: [scheduledJobSchema], default: [] },
    unassignedJobs: { type: [mongoose.Schema.Types.Mixed], default: [] },
    metrics: {
      makespanHours: { type: Number, default: 0 },
      totalProcessingHours: { type: Number, default: 0 },
      totalTardinessHours: { type: Number, default: 0 },
      lateOrdersCount: { type: Number, default: 0 },
      onTimeOrdersCount: { type: Number, default: 0 },
      averageMachineUtilizationPct: { type: Number, default: 0 },
      estimatedOperatingCost: { type: Number, default: 0 },
      estimatedEnergyKwh: { type: Number, default: 0 },
      machineBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    explainability: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const ProductionSchedule = mongoose.model(
  'ProductionSchedule',
  productionScheduleSchema
);
