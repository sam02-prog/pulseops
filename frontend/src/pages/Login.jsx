import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isSignup = mode === 'signup';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email');
      return;
    }
    if (isSignup && password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (!password) {
      setError('Password is required');
      return;
    }

    setBusy(true);
    try {
      if (isSignup) {
        await signup(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={handleSubmit}>
        <h1>PulseOps Lite</h1>
        <p className="muted">
          {isSignup ? 'Create an account' : 'Sign in to your dashboard'}
        </p>

        {isSignup && (
          <label>
            Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={80}
            />
          </label>
        )}

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
            required
          />
        </label>

        {error && <div className="alert alert-error">{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Please wait...' : isSignup ? 'Sign up' : 'Login'}
        </button>

        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setMode(isSignup ? 'login' : 'signup');
            setError('');
          }}
        >
          {isSignup ? 'Already have an account? Login' : 'New here? Create an account'}
        </button>
      </form>
    </div>
  );
}
