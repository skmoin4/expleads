import { useState } from 'react';
import { api } from '../api.js';
import Icon from './Icon.jsx';

const NAME_KEY = 'expo.staffName';

export default function Login({ onLogin }) {
  const [staffName, setStaffName] = useState(() => localStorage.getItem(NAME_KEY) || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await api.login(staffName.trim(), password);
      localStorage.setItem(NAME_KEY, user.staffName);
      onLogin(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="login-box" onSubmit={submit}>
        <div className="login-logo">
          <Icon name="card" size={34} />
        </div>
        <h1>Expo Lead Scanner</h1>
        <p className="muted">Scan visiting cards and QR codes at the exhibition</p>

        <label>
          Your name
          <input
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            placeholder="e.g. Rahul"
            autoComplete="name"
            required
          />
        </label>
        <label>
          Team password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
