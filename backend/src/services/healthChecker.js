import { Monitor } from '../models/Monitor.js';
import { HealthLog } from '../models/HealthLog.js';
import { Incident } from '../models/Incident.js';
import { assertSafeExternalUrl } from '../utils/urlGuard.js';
import { env } from '../config/env.js';

const inFlight = new Map();

/**
 * Read at most MAX_RESPONSE_BYTES from the response body, then cancel.
 * This keeps a huge or endless response from crashing or blocking the server.
 */
async function drainResponseWithCap(response) {
  if (!response.body) return;
  const reader = response.body.getReader();
  let total = 0;
  try {
    while (total < env.MAX_RESPONSE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value?.byteLength || 0;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
  }
}

function classify(statusCode, expectedStatus, latencyMs) {
  if (statusCode === expectedStatus) {
    return latencyMs >= env.SLOW_THRESHOLD_MS ? 'SLOW' : 'UP';
  }
  return 'DOWN';
}

async function performCheck(monitor) {
  const start = performance.now();
  let status = 'DOWN';
  let statusCode = null;
  let errorMessage = null;
  let latencyMs = 0;

  try {
    const safeUrl = await assertSafeExternalUrl(monitor.url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.REQUEST_TIMEOUT_MS);

    let response;
    try {
      response = await fetch(safeUrl, {
        method: monitor.method || 'GET',
        signal: controller.signal,
        redirect: 'manual', // do not follow redirects automatically (SSRF)
        headers: {
          'User-Agent': 'PulseOps-Lite/1.0',
          Accept: '*/*',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    statusCode = response.status;
    await drainResponseWithCap(response).catch(() => {});

    latencyMs = Math.round(performance.now() - start);
    status = classify(statusCode, monitor.expectedStatus, latencyMs);

    if (status === 'DOWN') {
      errorMessage = `Expected HTTP ${monitor.expectedStatus}, got ${statusCode}`;
    }
  } catch (err) {
    latencyMs = Math.round(performance.now() - start);
    status = 'DOWN';
    statusCode = null;

    if (err.name === 'AbortError') {
      errorMessage = `Timeout after ${env.REQUEST_TIMEOUT_MS}ms`;
    } else if (err.statusCode) {
      errorMessage = err.message;
    } else {
      const code = err.cause?.code || err.code;
      errorMessage = code ? `Request failed (${code})` : `Request failed: ${err.message}`;
    }
  }

  const log = await HealthLog.create({
    monitorId: monitor._id,
    status,
    statusCode,
    latencyMs,
    errorMessage,
    checkedAt: new Date(),
  });

  monitor.currentStatus = status;
  monitor.lastLatencyMs = latencyMs;
  monitor.lastCheckedAt = new Date();
  await monitor.save();

  const activeIncidentFilter = {
    monitorId: monitor._id,
    status: { $in: ['OPEN', 'ACKNOWLEDGED'] },
  };

  if (status === 'DOWN') {
    // Smart incident suppression: never create duplicate active incidents.
    const existing = await Incident.findOne(activeIncidentFilter);
    if (existing) {
      await Incident.updateOne({ _id: existing._id }, { $inc: { failureCount: 1 } });
    } else {
      try {
        await Incident.create({
          monitorId: monitor._id,
          reason: errorMessage || 'Endpoint unreachable',
          failureCount: 1,
          startedAt: new Date(),
        });
      } catch (err) {
        // Unique partial index guards against a race with another check
        if (err.code !== 11000) throw err;
        await Incident.updateOne(activeIncidentFilter, { $inc: { failureCount: 1 } });
      }
    }
  } else {
    // Auto-resolve active incidents when the service recovers
    await Incident.updateMany(activeIncidentFilter, {
      $set: { status: 'RESOLVED', resolvedAt: new Date() },
    });
  }

  return log.toObject();
}

/**
 * Run one health check for a monitor. Concurrent calls for the same monitor
 * share the in-flight promise so duplicate checks cannot overlap.
 */
export function runSingleCheck(monitor) {
  const key = String(monitor._id);
  if (inFlight.has(key)) return inFlight.get(key);

  const promise = performCheck(monitor).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function startScheduler(tickMs = env.CHECK_TICK_MS) {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const monitors = await Monitor.find({ isPaused: false });
      const due = monitors.filter((m) => {
        if (!m.lastCheckedAt) return true;
        return now - new Date(m.lastCheckedAt).getTime() >= m.intervalSec * 1000;
      });

      const results = await Promise.allSettled(due.map((m) => runSingleCheck(m)));
      for (const r of results) {
        if (r.status === 'rejected') {
          console.error('[scheduler] check failed:', r.reason?.message || r.reason);
        }
      }
    } catch (err) {
      console.error('[scheduler] tick failed:', err.message);
    } finally {
      running = false;
    }
  };

  const firstRun = setTimeout(tick, Math.min(tickMs, 2000));
  const timer = setInterval(tick, tickMs);

  return () => {
    clearTimeout(firstRun);
    clearInterval(timer);
  };
}
