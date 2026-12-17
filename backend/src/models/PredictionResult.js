import mongoose from 'mongoose';

const predictionResultSchema = new mongoose.Schema(
  {
    orderId: { type: String, default: null, index: true },
    machineType: { type: String, required: true },
    productType: { type: String, required: true },
    quantity: { type: Number, required: true },
    processingSpeed: { type: Number, required: true },
    jobComplexity: { type: Number, required: true },
    historicalProcessingTime: { type: Number, required: true },
    machineUtilization: { type: Number, required: true },
    maintenanceCondition: { type: Number, required: true },
    predictedProcessingTime: { type: Number, required: true },
    estimatedCompletionTime: { type: String, required: true },
    delayRisk: { type: String, enum: ['Low', 'Medium', 'High'], required: true },
    confidence: { type: Number, required: true },
    uncertaintyRange: {
      minHours: { type: Number, required: true },
      maxHours: { type: Number, required: true },
    },
    modelUsed: { type: String, required: true },
    isSyntheticModel: { type: Boolean, default: true },
    dataNotice: { type: String, default: '' },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const PredictionResult = mongoose.model('PredictionResult', predictionResultSchema);
