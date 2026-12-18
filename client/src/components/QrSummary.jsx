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

const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9@.]/g, '');

/** Splits the QR text into the pieces it was made of: lines, or values joined with | ^ ~ ; */
function piecesOf(text) {
  const t = String(text || '').trim();
  if (t.startsWith('{')) {
    try {
      return Object.entries(JSON.parse(t)).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
    } catch {
      // not JSON after all
    }
  }
  let parts = [t];
  if (/\r?\n/.test(t)) parts = t.split(/\r?\n/);
  else if (/^(MECARD|BIZCARD):/i.test(t)) parts = t.replace(/^(MECARD|BIZCARD):/i, '').split(';');
  else {
    const sep = ['|', '^', '~', '\t'].find((s) => t.split(s).filter((p) => p.trim()).length >= 3);
    if (sep) parts = t.split(sep);
  }
  return parts
    .map((p) => p.trim())
    .filter((p) => p && !/^(BEGIN|END|VERSION):/i.test(p));
}

/** Which field each piece of the QR text was used for. */
function readingOf(text, rows) {
  return piecesOf(text).map((piece) => {
    const p = norm(piece.replace(/^[A-Z;=\-]+:/i, ''));
    // An exact match wins; otherwise the field whose value overlaps this piece the most
    let best = null;
    let bestScore = 0;
    for (const [label, value] of rows) {
      for (const v of String(value).split(/,\s*/).map(norm)) {
        if (v.length < 2 || p.length < 2) continue;
        let score = 0;
        if (p === v) score = 1000;
        else if (p.includes(v) && v.length >= 3) score = v.length;
        else if (v.includes(p) && p.length >= 4) score = p.length;
        if (score > bestScore) {
          bestScore = score;
          best = label;
        }
      }
    }
    if (best) return { piece, use: best };
    if (piece.startsWith('=')) return { piece, use: 'Not used (system code)', skipped: true };
    return { piece, use: 'Not used', skipped: true };
  });
}

/** Shows in plain words what the visitor's QR code contained, and what it did not. */
export default function QrSummary({ qr }) {
  const [showReading, setShowReading] = useState(false);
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

      <button type="button" className="qr-raw-toggle" onClick={() => setShowReading((v) => !v)} aria-expanded={showReading}>
        {showReading ? 'Hide how the QR code was read' : 'See how the QR code was read'}
      </button>
      {showReading && (
        <div className="qr-reading">
          <p className="muted small">The QR code is made of these parts, in this order:</p>
          <ol>
            {readingOf(text, rows).map(({ piece, use, skipped }, i) => (
              <li key={i} className={skipped ? 'skipped' : ''}>
                <span className="qr-piece">{piece}</span>
                <span className="qr-use">{skipped ? use : `→ ${use}`}</span>
              </li>
            ))}
          </ol>
          <p className="qr-exact">
            Exact QR text: <code>{text}</code>
          </p>
        </div>
      )}
    </section>
  );
}
