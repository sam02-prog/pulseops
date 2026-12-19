import mongoose from 'mongoose';

const healthLogSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    status: { type: String, enum: ['UP', 'DOWN', 'SLOW'], required: true },
    statusCode: { type: Number, default: null },
    latencyMs: { type: Number, required: true, min: 0 },
    errorMessage: { type: String, default: null, maxlength: 500 },
    checkedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

healthLogSchema.index({ monitorId: 1, checkedAt: -1 });

// Optional TTL index: health logs expire after 7 days
const ttlDays = Number(process.env.HEALTH_LOG_TTL_DAYS || 7);
if (Number.isFinite(ttlDays) && ttlDays > 0) {
  healthLogSchema.index({ checkedAt: 1 }, { expireAfterSeconds: ttlDays * 24 * 3600 });
}

export const HealthLog = mongoose.model('HealthLog', healthLogSchema);
