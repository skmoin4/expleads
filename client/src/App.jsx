import { useCallback, useEffect, useRef, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';
import logo from './assets/morph-logo.png';
import Icon from './components/Icon.jsx';
import Login from './components/Login.jsx';
import ScanPage from './components/ScanPage.jsx';
import LeadForm from './components/LeadForm.jsx';
import LeadsPage from './components/LeadsPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';

const VIEWS = ['scan', 'leads', 'settings', 'form'];
const EVENT_KEY = 'expo.event';

function viewFromHash() {
  const v = window.location.hash.replace(/^#\/?/, '');
  return VIEWS.includes(v) ? v : 'scan';
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [view, setView] = useState(viewFromHash);
  const [draft, setDraft] = useState(null);
  const [event, setEventState] = useState(() => localStorage.getItem(EVENT_KEY) || '');
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, type = 'ok') => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), type === 'error' ? 5000 : 3000);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    api.me().then(setUser).catch(() => setUser(null));
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Does the server read cards with AI? (it does when ANTHROPIC_API_KEY is set)
  useEffect(() => {
    if (user) api.scanStatus().then((r) => setAiEnabled(r.ai)).catch(() => setAiEnabled(false));
  }, [user]);

  // The form needs a draft; after a page reload there is none, so go back to Scan.
  useEffect(() => {
    if (view === 'form' && !draft) {
      window.history.replaceState(null, '', '#/scan');
      setView('scan');
    }
  }, [view, draft]);

  const go = (v) => {
    window.location.hash = `#/${v}`;
  };

  const setEvent = (value) => {
    setEventState(value);
    localStorage.setItem(EVENT_KEY, value);
  };

  /** Opens the lead form. Its own history entry makes the phone's back button close it. */
  const openForm = (next) => {
    setDraft({ ...next, key: Date.now() });
    go('form');
  };

  const closeForm = () => {
    if (view === 'form') window.history.back();
  };

  const onSaved = (lead, isEdit) => {
    setRefreshKey((k) => k + 1);
    showToast(isEdit ? 'Lead updated' : `Saved: ${lead.name || lead.company || 'lead'}`);
    closeForm();
  };

  const onDeleted = () => {
    setRefreshKey((k) => k + 1);
    showToast('Lead deleted');
    closeForm();
  };

  const logout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
  };

  if (user === undefined) {
    return (
      <div className="splash">
        <img src={logo} alt="Morph" className="splash-logo" />
        <span>Loading…</span>
      </div>
    );
  }
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      {view !== 'form' && (
        <header className="topbar">
          <div className="topbar-row">
            <img src={logo} alt="Morph" className="topbar-logo" />
            <span className="staff" title={`Signed in as ${user.staffName}`}>
              <span className="staff-avatar">{(user.staffName || '?').trim().charAt(0).toUpperCase()}</span>
              {user.staffName}
            </span>
          </div>
          <button className={`event-chip ${event ? '' : 'event-chip-empty'}`} onClick={() => go('settings')}>
            <Icon name="pin" size={14} />
            <span>{event || 'Set the exhibition name'}</span>
          </button>
        </header>
      )}

      <main className={view === 'form' ? 'main form-main' : 'main'}>
        {view === 'scan' && (
          <ScanPage
            refreshKey={refreshKey}
            onCard={(file) => openForm({ source: 'card', file })}
            onQr={(qrText) => openForm({ source: 'qr', qrText })}
            onManual={() => openForm({ source: 'manual' })}
            onOpenLead={(lead) => openForm({ lead })}
            onSeeAll={() => go('leads')}
            toast={showToast}
          />
        )}
        {view === 'leads' && (
          <LeadsPage refreshKey={refreshKey} onOpenLead={(lead) => openForm({ lead })} toast={showToast} />
        )}
        {view === 'settings' && (
          <SettingsPage
            user={user}
            aiEnabled={aiEnabled}
            event={event}
            setEvent={setEvent}
            refreshKey={refreshKey}
            onLogout={logout}
            toast={showToast}
          />
        )}
        {view === 'form' && draft && (
          <LeadForm
            key={draft.key}
            draft={draft}
            defaultEvent={event}
            aiEnabled={aiEnabled}
            onSaved={onSaved}
            onDeleted={onDeleted}
            onCancel={closeForm}
            toast={showToast}
          />
        )}
      </main>

      {view !== 'form' && (
        <nav className="bottom-nav">
          {[
            ['scan', 'camera', 'Scan'],
            ['leads', 'users', 'Leads'],
            ['settings', 'settings', 'Settings'],
          ].map(([v, icon, label]) => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}>
              <span className="nav-icon">
                <Icon name={icon} size={22} />
              </span>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {toast && <div className={`toast toast-${toast.type}`}>{toast.message}</div>}
    </div>
  );
}
