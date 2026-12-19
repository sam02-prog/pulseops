import { useState } from 'react';
import { monitorsApi } from '../api/index.js';

const DEFAULTS = {
  name: '',
  url: '',
  intervalSec: 60,
  expectedStatus: 200,
};

function validate(values) {
  const errors = {};

  if (!values.name.trim()) errors.name = 'Name is required';
  else if (values.name.trim().length > 100) errors.name = 'Name is too long';

  if (!values.url.trim()) {
    errors.url = 'URL is required';
  } else {
    try {
      const parsed = new URL(values.url.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        errors.url = 'Only http:// and https:// URLs are allowed';
      }
    } catch {
      errors.url = 'Enter a valid URL, e.g. https://example.com';
    }
  }

  const interval = Number(values.intervalSec);
  if (!Number.isInteger(interval) || interval < 30 || interval > 3600) {
    errors.intervalSec = 'Interval must be a whole number from 30 to 3600';
  }

  const status = Number(values.expectedStatus);
  if (!Number.isInteger(status) || status < 100 || status > 599) {
    errors.expectedStatus = 'Expected status must be from 100 to 599';
  }

  return errors;
}

export default function MonitorForm({ monitor, onSaved, onCancel }) {
  const isEdit = Boolean(monitor);
  const [values, setValues] = useState(
    monitor
      ? {
          name: monitor.name,
          url: monitor.url,
          intervalSec: monitor.intervalSec,
          expectedStatus: monitor.expectedStatus,
        }
      : DEFAULTS
  );
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  function setField(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');

    const nextErrors = validate(values);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    const payload = {
      name: values.name.trim(),
      url: values.url.trim(),
      intervalSec: Number(values.intervalSec),
      expectedStatus: Number(values.expectedStatus),
    };

    setBusy(true);
    try {
      if (isEdit) {
        await monitorsApi.update(monitor._id, payload);
      } else {
        await monitorsApi.create(payload);
      }
      onSaved();
    } catch (err) {
      setServerError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card monitor-form" onSubmit={handleSubmit} noValidate>
      <h3>{isEdit ? 'Edit monitor' : 'Add monitor'}</h3>

      <div className="form-row">
        <label>
          Name
          <input
            type="text"
            value={values.name}
            onChange={(e) => setField('name', e.target.value)}
            placeholder="My API"
          />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </label>

        <label>
          URL
          <input
            type="text"
            value={values.url}
            onChange={(e) => setField('url', e.target.value)}
            placeholder="https://httpbin.org/status/200"
          />
          {errors.url && <span className="field-error">{errors.url}</span>}
        </label>
      </div>

      <div className="form-row">
        <label>
          Check interval (seconds)
          <input
            type="number"
            min={30}
            max={3600}
            value={values.intervalSec}
            onChange={(e) => setField('intervalSec', e.target.value)}
          />
          {errors.intervalSec && <span className="field-error">{errors.intervalSec}</span>}
        </label>

        <label>
          Expected HTTP status
          <input
            type="number"
            min={100}
            max={599}
            value={values.expectedStatus}
            onChange={(e) => setField('expectedStatus', e.target.value)}
          />
          {errors.expectedStatus && (
            <span className="field-error">{errors.expectedStatus}</span>
          )}
        </label>
      </div>

      {serverError && <div className="alert alert-error">{serverError}</div>}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving...' : isEdit ? 'Save changes' : 'Create monitor'}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
