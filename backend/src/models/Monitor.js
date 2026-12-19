import mongoose from 'mongoose';

const monitorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    method: { type: String, enum: ['GET', 'HEAD'], default: 'GET' },
    intervalSec: { type: Number, min: 30, max: 3600, default: 60 },
    expectedStatus: { type: Number, min: 100, max: 599, default: 200 },
    isPaused: { type: Boolean, default: false },
    currentStatus: {
      type: String,
      enum: ['UP', 'DOWN', 'SLOW', 'UNKNOWN'],
      default: 'UNKNOWN',
    },
    lastCheckedAt: { type: Date, default: null },
    lastLatencyMs: { type: Number, default: null },
  },
  { timestamps: true }
);

monitorSchema.index({ isPaused: 1, currentStatus: 1 });
monitorSchema.index({ userId: 1, createdAt: -1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
