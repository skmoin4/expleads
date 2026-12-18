import { useState } from 'react';
import Icon from './Icon.jsx';

const LABELS = [
  ['name', 'Name'],
  ['designation', 'Designation'],
  ['company', 'Company'],
  ['mobile', 'Mobile'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['website', 'Website'],
  ['linkedin', 'LinkedIn'],
  ['address', 'Address'],
];

/** Shows in plain words what the visitor's QR code contained, and what it did not. */
export default function QrSummary({ qr }) {
  const [showRaw, setShowRaw] = useState(false);
  const { fields, note, text } = qr;

  const badgeId = /^Badge ID:\s*(.+)$/.exec(fields.notes || '')?.[1];
  const rows = [];
  if (badgeId) rows.push(['Badge number', badgeId]);
  for (const [key, label] of LABELS) if (fields[key]) rows.push([label, fields[key]]);
  if (fields.notes && !badgeId) rows.push(['Note', fields.notes]);

  const missing = [!fields.mobile && !fields.phone && 'phone number', !fields.email && 'email'].filter(Boolean);
  const hasDetails = rows.some(([label]) => label !== 'Badge number');

  return (
    <section className="card-section qr-summary">
      <h3 className="section-title">
        <Icon name="qr" size={18} /> What the QR code says
      </h3>

      {hasDetails && <p className="muted small">These details came from the QR code and are filled in below.</p>}

      {rows.length > 0 && (
        <dl className="qr-rows">
          {rows.map(([label, value]) => (
            <div className="qr-row" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {note && <p className="qr-info">{note}</p>}

      {missing.length > 0 && (
        <p className="qr-missing">
          <strong>Not in this QR code:</strong> {missing.join(' and ')}. Ask the visitor, or scan their visiting card.
        </p>
      )}

      <button type="button" className="qr-raw-toggle" onClick={() => setShowRaw((v) => !v)}>
        {showRaw ? 'Hide exact QR text' : 'Show exact QR text'}
      </button>
      {showRaw && <pre className="qr-raw">{text}</pre>}
    </section>
  );
}
