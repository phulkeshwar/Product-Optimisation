import mongoose from 'mongoose';

const optimizationRunSchema = new mongoose.Schema(
  {
    runType: {
      type: String,
      enum: ['Optimization', 'Simulation'],
      default: 'Optimization',
      index: true,
    },
    baselineStrategy: { type: String, default: 'EDD' },
    baselineScheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductionSchedule',
      default: null,
    },
    optimizedScheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductionSchedule',
      required: true,
    },
    comparison: { type: mongoose.Schema.Types.Mixed, default: {} },
    scenarioDetails: { type: mongoose.Schema.Types.Mixed, default: null },
    weights: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const OptimizationRun = mongoose.model('OptimizationRun', optimizationRunSchema);
