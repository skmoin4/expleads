import { useState } from 'react';
import { api } from '../api.js';
import logo from '../assets/morph-logo.png';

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
      <div className="login-brand">
        <img src={logo} alt="Morph" className="login-logo" />
      </div>
      <form className="login-box" onSubmit={submit}>
        <h1>Expo Lead Scanner</h1>
        <p className="muted">Scan visiting cards and badge QR codes at the exhibition.</p>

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
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="login-foot">Ask your team lead for the team password.</p>
    </div>
  );
}
