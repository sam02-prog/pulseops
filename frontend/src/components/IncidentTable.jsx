import { useState } from 'react';

function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString();
}

export default function IncidentTable({ incidents, onUpdate }) {
  const [resolving, setResolving] = useState(null);
  const [notes, setNotes] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  async function update(incident, payload) {
    setError('');
    setBusyId(incident._id);
    try {
      await onUpdate(incident._id, payload);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  function openResolve(incident) {
    setResolving(incident);
    setNotes(incident.notes || '');
    setError('');
  }

  async function submitResolve(e) {
    e.preventDefault();
    const ok = await update(resolving, {
      status: 'RESOLVED',
      notes: notes.trim(),
    });
    if (ok) setResolving(null);
  }

  if (!incidents.length) {
    return <div className="empty">No incidents found.</div>;
  }

  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Monitor</th>
              <th>Status</th>
              <th>Reason</th>
              <th>Failures</th>
              <th>Started</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((inc) => {
              const monitor = inc.monitorId;
              const busy = busyId === inc._id;
              return (
                <tr key={inc._id}>
                  <td>
                    <strong>{monitor?.name || 'Deleted monitor'}</strong>
                    {monitor?.url && <div className="muted small">{monitor.url}</div>}
                  </td>
                  <td>
                    <span className={`badge badge-${inc.status.toLowerCase()}`}>
                      {inc.status}
                    </span>
                  </td>
                  <td>{inc.reason}</td>
                  <td>{inc.failureCount}</td>
                  <td>{formatDate(inc.startedAt)}</td>
                  <td className="notes-cell">{inc.notes || '-'}</td>
                  <td className="actions-cell">
                    {inc.status === 'OPEN' && (
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={busy}
                        onClick={() => update(inc, { status: 'ACKNOWLEDGED' })}
                      >
                        Acknowledge
                      </button>
                    )}
                    {inc.status !== 'RESOLVED' && (
                      <button
                        type="button"
                        className="btn btn-small btn-primary"
                        disabled={busy}
                        onClick={() => openResolve(inc)}
                      >
                        Resolve
                      </button>
                    )}
                    {inc.status === 'RESOLVED' && (
                      <span className="muted small">
                        Resolved {formatDate(inc.resolvedAt)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {resolving && (
        <div className="modal-backdrop" onClick={() => setResolving(null)}>
          <form
            className="card modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitResolve}
          >
            <h3>Resolve incident</h3>
            <p className="muted">{resolving.reason}</p>
            <label>
              Root cause notes
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What caused this incident?"
                maxLength={1000}
              />
            </label>
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busyId === resolving._id}
              >
                {busyId === resolving._id ? 'Saving...' : 'Mark resolved'}
              </button>
              <button type="button" className="btn" onClick={() => setResolving(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
