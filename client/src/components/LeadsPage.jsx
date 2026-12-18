import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import Icon from './Icon.jsx';
import LeadCard from './LeadCard.jsx';

// With hundreds of leads, cards are added in steps as the list is scrolled.
const PAGE = 40;

const FILTERS = [
  ['', 'All'],
  ['hot', 'Hot'],
  ['warm', 'Warm'],
  ['cold', 'Cold'],
];

export default function LeadsPage({ refreshKey, onOpenLead, toast }) {
  const [q, setQ] = useState('');
  const [interest, setInterest] = useState('');
  const [eventFilter, setEventFilter] = useState('');
  const [events, setEvents] = useState([]);
  const [leads, setLeads] = useState(null);
  const [shown, setShown] = useState(PAGE);
  const requestId = useRef(0);
  const moreRef = useRef(null);

  useEffect(() => {
    api.events().then((r) => setEvents(r.events)).catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    const id = ++requestId.current;
    const timer = setTimeout(
      () => {
        api
          .listLeads({ q: q.trim(), interest, event: eventFilter })
          .then((r) => {
            if (id !== requestId.current) return;
            setLeads(r.leads);
            setShown(PAGE);
          })
          .catch((err) => toast(err.message, 'error'));
      },
      q ? 300 : 0
    );
    return () => clearTimeout(timer);
  }, [q, interest, eventFilter, refreshKey, toast]);

  const hasMore = leads ? leads.length > shown : false;
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && setShown((n) => n + PAGE),
      { rootMargin: '800px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, shown]);

  return (
    <div className="page">
      <div className="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, company, phone, notes…"
        />
      </div>

      <div className="filter-row">
        <div className="chips">
          {FILTERS.map(([value, label]) => (
            <button
              key={value || 'all'}
              className={`chip ${value ? `chip-${value}` : ''} ${interest === value ? 'selected' : ''}`}
              onClick={() => setInterest(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {events.length > 1 && (
          <select className="event-select" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
            <option value="">All exhibitions</option>
            {events.map((ev) => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="section-head">
        <h2>{leads ? `${leads.length} lead${leads.length === 1 ? '' : 's'}` : 'Loading…'}</h2>
        <a className="btn btn-light btn-sm" href={api.exportUrl({ q: q.trim(), interest, event: eventFilter })}>
          <Icon name="download" size={16} /> Excel
        </a>
      </div>

      {leads?.length === 0 && (
        <div className="empty">
          {q || interest || eventFilter ? 'No leads match your search.' : 'No leads yet. Scan your first visiting card!'}
        </div>
      )}

      <div className="lead-list">
        {leads?.slice(0, shown).map((lead) => (
          <LeadCard key={lead.id} lead={lead} onOpen={onOpenLead} />
        ))}
      </div>
      {hasMore && (
        <div ref={moreRef} className="list-more">
          Loading more…
        </div>
      )}
    </div>
  );
}
