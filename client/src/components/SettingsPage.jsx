import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Icon from './Icon.jsx';

export default function SettingsPage({ user, aiEnabled, event, setEvent, refreshKey, onLogout, toast }) {
  const [value, setValue] = useState(event);
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.events().then((r) => setEvents(r.events)).catch(() => {});
    api.stats().then(setStats).catch(() => {});
  }, [refreshKey]);

  const saveEvent = (e) => {
    e.preventDefault();
    setEvent(value.trim());
    toast(value.trim() ? `New leads will be tagged "${value.trim()}"` : 'Exhibition name cleared');
  };

  return (
    <div className="page">
      <form className="card-section" onSubmit={saveEvent}>
        <h2>Current exhibition</h2>
        <p className="muted small">Every lead you save on this phone is tagged with this name.</p>
        <div className="inline-form">
          <input
            list="event-list"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. BuildTech Expo Mumbai 2026"
          />
          <datalist id="event-list">
            {events.map((ev) => (
              <option key={ev} value={ev} />
            ))}
          </datalist>
          <button className="btn btn-primary">Save</button>
        </div>
      </form>

      {stats && (
        <section className="card-section">
          <h2>Summary</h2>
          <div className="stat-row">
            <div className="stat">
              <strong>{stats.total}</strong>
              <span>Total</span>
            </div>
            <div className="stat hot">
              <strong>{stats.hot}</strong>
              <span>Hot</span>
            </div>
            <div className="stat warm">
              <strong>{stats.warm}</strong>
              <span>Warm</span>
            </div>
            <div className="stat cold">
              <strong>{stats.cold}</strong>
              <span>Cold</span>
            </div>
          </div>
          {stats.byStaff.length > 0 && (
            <>
              <h3>Leads by team member</h3>
              <ul className="staff-list">
                {stats.byStaff.map((s) => (
                  <li key={s.staff}>
                    <span>{s.staff}</span>
                    <strong>{s.count}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section className="card-section">
        <h2>Export</h2>
        <p className="muted small">Download every lead as a spreadsheet that opens in Excel or Google Sheets.</p>
        <a className="btn btn-light btn-block" href={api.exportUrl()}>
          <Icon name="download" size={18} /> Download all leads (Excel / CSV)
        </a>
        {event && (
          <a className="btn btn-light btn-block" href={api.exportUrl({ event })}>
            <Icon name="download" size={18} /> Download only "{event}"
          </a>
        )}
      </section>

      <section className="card-section">
        <h2>Card reader</h2>
        <p className="muted small">
          {aiEnabled
            ? 'AI card reading is on: visiting cards and exhibition badges are read by Claude.'
            : 'Basic card reader (free, on the phone). For much better results, add ANTHROPIC_API_KEY on the server.'}
        </p>
      </section>

      <section className="card-section">
        <h2>Account</h2>
        <p className="muted small">
          Signed in as <b>{user.staffName}</b>
        </p>
        <button className="btn btn-light btn-block" onClick={onLogout}>
          <Icon name="logout" size={18} /> Sign out
        </button>
      </section>
    </div>
  );
}
