import { useCallback, useEffect, useState } from 'react';
import { monitorsApi } from '../api/index.js';
import MonitorForm from '../components/MonitorForm.jsx';
import LatencyChart from '../components/LatencyChart.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

function formatTime(value) {
  if (!value) return 'Never';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleTimeString();
}

function formatMs(value) {
  return typeof value === 'number' ? `${value} ms` : '-';
}

export default function Dashboard() {
  const [monitors, setMonitors] = useState([]);
  const [summary, setSummary] = useState(null);
  const [logs, setLogs] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [checkingId, setCheckingId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadLogs = useCallback(async (monitorId) => {
    if (!monitorId) {
      setLogs([]);
      return;
    }
    try {
      const data = await monitorsApi.logs(monitorId, 50);
      setLogs(data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadMonitors = useCallback(async () => {
    try {
      const res = await monitorsApi.list();
      setMonitors(res.data);
      setSummary(res.summary);
      setError('');
      setSelectedId((current) => {
        if (current && res.data.some((m) => m._id === current)) return current;
        return res.data[0]?._id || '';
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonitors();
  }, [loadMonitors]);

  useEffect(() => {
    loadLogs(selectedId);
  }, [selectedId, loadLogs]);

  useEffect(() => {
    const timer = setInterval(() => {
      loadMonitors();
      if (selectedId) loadLogs(selectedId);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadMonitors, loadLogs, selectedId]);

  async function handleCheckNow(id) {
    setCheckingId(id);
    setError('');
    try {
      await monitorsApi.check(id);
      await loadMonitors();
      if (id === selectedId) await loadLogs(id);
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingId(null);
    }
  }

  async function handleTogglePause(monitor) {
    setError('');
    try {
      await monitorsApi.update(monitor._id, { isPaused: !monitor.isPaused });
      await loadMonitors();
    } catch (err) {
      setError(err.message);
    }
  }

  function openDelete(monitor) {
    setDeleting(monitor);
    setError('');
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setError('');
    try {
      await monitorsApi.remove(deleting._id);
      setDeleting(null);
      await loadMonitors();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  function openAdd() {
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(monitor) {
    setEditing(monitor);
    setShowForm(true);
  }

  async function handleSaved() {
    setShowForm(false);
    setEditing(null);
    await loadMonitors();
    if (selectedId) await loadLogs(selectedId);
  }

  const selected = monitors.find((m) => m._id === selectedId);
  const recentLogs = [...logs].reverse().slice(0, 15);

  return (
    <div>
      <div className="page-head">
        <h2>Dashboard</h2>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          + Add monitor
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {showForm && (
        <MonitorForm
          monitor={editing}
          onSaved={handleSaved}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
          }}
        />
      )}

      <div className="kpi-grid">
        <div className="card kpi">
          <span className="kpi-label">Total Monitors</span>
          <span className="kpi-value">{summary?.total ?? 0}</span>
        </div>
        <div className="card kpi">
          <span className="kpi-label">Up</span>
          <span className="kpi-value text-up">{summary?.up ?? 0}</span>
        </div>
        <div className="card kpi">
          <span className="kpi-label">Down</span>
          <span className="kpi-value text-down">{summary?.down ?? 0}</span>
        </div>
        <div className="card kpi">
          <span className="kpi-label">Slow</span>
          <span className="kpi-value text-slow">{summary?.slow ?? 0}</span>
        </div>
        <div className="card kpi">
          <span className="kpi-label">Avg Latency</span>
          <span className="kpi-value">{formatMs(summary?.avgLatencyMs)}</span>
        </div>
      </div>

      <div className="card">
        <h3>Monitors</h3>
        {loading ? (
          <div className="empty">Loading monitors...</div>
        ) : monitors.length === 0 ? (
          <div className="empty">No monitors yet. Click "Add monitor" to start.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Last latency</th>
                  <th>Last checked</th>
                  <th>Interval</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {monitors.map((m) => (
                  <tr
                    key={m._id}
                    className={m._id === selectedId ? 'row-selected' : ''}
                    onClick={() => setSelectedId(m._id)}
                  >
                    <td>
                      <strong>{m.name}</strong>
                      <div className="muted small">{m.url}</div>
                    </td>
                    <td>
                      <StatusBadge status={m.currentStatus} />
                      {m.isPaused && <span className="muted small"> paused</span>}
                    </td>
                    <td>{formatMs(m.lastLatencyMs)}</td>
                    <td>{formatTime(m.lastCheckedAt)}</td>
                    <td>{m.intervalSec}s</td>
                    <td className="actions-cell" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={checkingId === m._id}
                        onClick={() => handleCheckNow(m._id)}
                      >
                        {checkingId === m._id ? 'Checking...' : 'Check now'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => handleTogglePause(m)}
                      >
                        {m.isPaused ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => openEdit(m)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-danger"
                        onClick={() => openDelete(m)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>
          Latency trend{' '}
          {selected && <span className="muted">- {selected.name}</span>}
        </h3>
        {selected ? (
          <LatencyChart logs={logs} />
        ) : (
          <div className="empty">Select a monitor to view its latency chart.</div>
        )}
      </div>

      <div className="card">
        <h3>Recent health logs</h3>
        {recentLogs.length === 0 ? (
          <div className="empty">No health logs yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Status</th>
                  <th>HTTP</th>
                  <th>Latency</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {recentLogs.map((log) => (
                  <tr key={log._id}>
                    <td>{new Date(log.checkedAt).toLocaleString()}</td>
                    <td>
                      <StatusBadge status={log.status} />
                    </td>
                    <td>{log.statusCode ?? '-'}</td>
                    <td>{log.latencyMs} ms</td>
                    <td>{log.errorMessage || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleting && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!deleteBusy) setDeleting(null);
          }}
        >
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h3>Delete monitor</h3>
            <p className="muted">
              Delete &quot;{deleting.name}&quot; and all its logs and incidents? This
              cannot be undone.
            </p>
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteBusy}
                onClick={confirmDelete}
              >
                {deleteBusy ? 'Deleting...' : 'Delete'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={deleteBusy}
                onClick={() => setDeleting(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
