import { Monitor } from '../models/Monitor.js';
import { HealthLog } from '../models/HealthLog.js';
import { Incident } from '../models/Incident.js';
import { assertSafeExternalUrl } from '../utils/urlGuard.js';
import { runSingleCheck } from '../services/healthChecker.js';

export async function listMonitors(req, res, next) {
  try {
    const monitors = await Monitor.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .lean();

    const summary = {
      total: monitors.length,
      up: 0,
      down: 0,
      slow: 0,
      unknown: 0,
      paused: 0,
      activeIncidents: 0,
      avgLatencyMs: null,
    };

    let latencySum = 0;
    let latencyCount = 0;

    for (const m of monitors) {
      if (m.isPaused) summary.paused += 1;
      switch (m.currentStatus) {
        case 'UP':
          summary.up += 1;
          break;
        case 'DOWN':
          summary.down += 1;
          break;
        case 'SLOW':
          summary.slow += 1;
          break;
        default:
          summary.unknown += 1;
      }
      if (typeof m.lastLatencyMs === 'number') {
        latencySum += m.lastLatencyMs;
        latencyCount += 1;
      }
    }

    summary.avgLatencyMs = latencyCount ? Math.round(latencySum / latencyCount) : null;

    const ids = monitors.map((m) => m._id);
    if (ids.length) {
      summary.activeIncidents = await Incident.countDocuments({
        monitorId: { $in: ids },
        status: { $in: ['OPEN', 'ACKNOWLEDGED'] },
      });
    }

    res.json({ data: monitors, summary });
  } catch (err) {
    next(err);
  }
}

export async function createMonitor(req, res, next) {
  try {
    const body = req.validatedBody;
    const safeUrl = await assertSafeExternalUrl(body.url);

    const monitor = await Monitor.create({
      ...body,
      url: safeUrl,
      userId: req.userId,
      currentStatus: 'UNKNOWN',
    });

    // Kick off the first check in the background so creation stays fast
    setImmediate(() => {
      runSingleCheck(monitor).catch((err) =>
        console.error('[monitor] initial check failed:', err.message)
      );
    });

    res.status(201).json({ data: monitor });
  } catch (err) {
    next(err);
  }
}

export async function updateMonitor(req, res, next) {
  try {
    const updates = { ...req.validatedBody };
    if (updates.url) {
      updates.url = await assertSafeExternalUrl(updates.url);
    }

    const monitor = await Monitor.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updates,
      { new: true, runValidators: true }
    );

    if (!monitor) return res.status(404).json({ error: 'Monitor not found' });
    return res.json({ data: monitor });
  } catch (err) {
    return next(err);
  }
}

export async function deleteMonitor(req, res, next) {
  try {
    const deleted = await Monitor.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deleted) return res.status(404).json({ error: 'Monitor not found' });

    // Cascade delete health logs and incidents
    await Promise.all([
      HealthLog.deleteMany({ monitorId: deleted._id }),
      Incident.deleteMany({ monitorId: deleted._id }),
    ]);

    return res.json({ deleted: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
}

export async function checkMonitor(req, res, next) {
  try {
    const monitor = await Monitor.findOne({ _id: req.params.id, userId: req.userId });
    if (!monitor) return res.status(404).json({ error: 'Monitor not found' });

    const log = await runSingleCheck(monitor);
    return res.json({ data: log });
  } catch (err) {
    return next(err);
  }
}

export async function listLogs(req, res, next) {
  try {
    const exists = await Monitor.exists({ _id: req.params.id, userId: req.userId });
    if (!exists) return res.status(404).json({ error: 'Monitor not found' });

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const logs = await HealthLog.find({ monitorId: req.params.id })
      .sort({ checkedAt: -1 })
      .limit(limit)
      .lean();

    return res.json({ data: logs.reverse() });
  } catch (err) {
    return next(err);
  }
}
