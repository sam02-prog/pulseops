import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'],
      default: 'OPEN',
    },
    reason: { type: String, required: true, maxlength: 500 },
    failureCount: { type: Number, default: 1, min: 1 },
    notes: { type: String, default: '', maxlength: 1000 },
    startedAt: { type: Date, default: Date.now },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Fast deduplication lookups
incidentSchema.index({ monitorId: 1, status: 1 });
incidentSchema.index({ status: 1, startedAt: -1 });

// At most one active (OPEN / ACKNOWLEDGED) incident per monitor
incidentSchema.index(
  { monitorId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['OPEN', 'ACKNOWLEDGED'] } },
    name: 'one_active_incident_per_monitor',
  }
);

export const Incident = mongoose.model('Incident', incidentSchema);
