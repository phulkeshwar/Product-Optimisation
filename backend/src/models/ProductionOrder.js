import mongoose from 'mongoose';

const productionOrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    productName: { type: String, required: true, trim: true },
    productType: {
      type: String,
      required: true,
      default: 'Aerospace Bracket',
      trim: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      index: true,
    },
    orderCreationDate: { type: Date, default: Date.now },
    deadline: { type: Date, required: true, index: true },
    estimatedProcessingTime: { type: Number, required: true, min: 0.1 }, // hours
    actualProcessingTime: { type: Number, default: null, min: 0 },
    complexity: { type: Number, default: 3, min: 1, max: 5 },
    requiredMachines: { type: [String], default: [] },
    dependencies: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['Pending', 'Scheduled', 'In Progress', 'Completed', 'Delayed', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    assignedMachineId: { type: String, default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

productionOrderSchema.index({ status: 1, priority: 1 });

export const ProductionOrder = mongoose.model('ProductionOrder', productionOrderSchema);
