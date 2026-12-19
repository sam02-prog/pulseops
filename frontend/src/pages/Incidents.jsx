import { useCallback, useEffect, useState } from 'react';
import { incidentsApi } from '../api/index.js';
import IncidentTable from '../components/IncidentTable.jsx';

const FILTERS = ['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'];

export default function Incidents() {
  const [filter, setFilter] = useState('ALL');
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (status) => {
    setLoading(true);
    try {
      const data = await incidentsApi.list(status === 'ALL' ? '' : status);
      setIncidents(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  async function handleUpdate(id, payload) {
    await incidentsApi.update(id, payload);
    await load(filter);
  }

  return (
    <div>
      <div className="page-head">
        <h2>Incidents</h2>
      </div>

      <div className="filter-row">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`btn btn-small ${filter === f ? 'btn-primary' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <div className="empty">Loading incidents...</div>
        ) : (
          <IncidentTable incidents={incidents} onUpdate={handleUpdate} />
        )}
      </div>
    </div>
  );
}
