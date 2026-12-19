import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';

export async function listIncidents(req, res, next) {
  try {
    const { status } = req.validatedQuery;
    const monitors = await Monitor.find({ userId: req.userId }).select('_id').lean();
    const monitorIds = monitors.map((m) => m._id);

    if (!monitorIds.length) {
      return res.json({ data: [] });
    }

    const filter = { monitorId: { $in: monitorIds } };
    if (status) filter.status = status;

    const incidents = await Incident.find(filter)
      .populate('monitorId', 'name url currentStatus')
      .sort({ startedAt: -1 })
      .limit(200)
      .lean();

    return res.json({ data: incidents });
  } catch (err) {
    return next(err);
  }
}

export async function updateIncident(req, res, next) {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const ownsMonitor = await Monitor.exists({
      _id: incident.monitorId,
      userId: req.userId,
    });
    if (!ownsMonitor) return res.status(404).json({ error: 'Incident not found' });

    const { status, notes } = req.validatedBody;
    const updates = {};

    if (typeof notes === 'string') updates.notes = notes;

    if (status === 'ACKNOWLEDGED') {
      updates.status = 'ACKNOWLEDGED';
      if (!incident.acknowledgedAt) updates.acknowledgedAt = new Date();
    } else if (status === 'RESOLVED') {
      updates.status = 'RESOLVED';
      updates.resolvedAt = new Date();
    } else if (status === 'OPEN') {
      updates.status = 'OPEN';
      updates.acknowledgedAt = null;
      updates.resolvedAt = null;
    }

    const updated = await Incident.findByIdAndUpdate(incident._id, updates, {
      new: true,
      runValidators: true,
    }).populate('monitorId', 'name url currentStatus');

    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}
