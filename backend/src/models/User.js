import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['Production Manager', 'Plant Admin', 'Operations Analyst'],
      default: 'Production Manager',
    },
    preferences: {
      makespanWeight: { type: Number, default: 10, min: 0, max: 100 },
      tardinessWeight: { type: Number, default: 25, min: 0, max: 100 },
      costWeight: { type: Number, default: 1, min: 0, max: 50 },
      solverTimeLimitSeconds: { type: Number, default: 10, min: 1, max: 60 },
      lowUtilizationThresholdPct: { type: Number, default: 40, min: 5, max: 90 },
      maintenanceConditionAlertThreshold: { type: Number, default: 70, min: 10, max: 95 },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
