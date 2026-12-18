import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { openPhoto, renderCanvas } from '../lib/image.js';
import { readText } from '../lib/ocr.js';
import { emptyFields, parseCardText } from '../lib/parseCard.js';
import { parseQr } from '../lib/parseQr.js';
import { decodeQrFromImage, liveCameraAvailable } from '../lib/qr.js';
import { mailLink, saveToContacts, telLink, timeAgo, websiteLink, whatsappLink } from '../lib/contact.js';
import Icon from './Icon.jsx';
import QrScannerModal from './QrScannerModal.jsx';
import QrSummary from './QrSummary.jsx';

const TEXT_FIELDS = [
  ['name', 'Name', { autoCapitalize: 'words' }],
  ['designation', 'Designation', { autoCapitalize: 'words' }],
  ['company', 'Company', { autoCapitalize: 'words' }],
  ['mobile', 'Mobile', { inputMode: 'tel' }],
  ['phone', 'Phone / Office', { inputMode: 'tel' }],
  ['email', 'Email', { inputMode: 'email', autoCapitalize: 'none' }],
  ['website', 'Website', { inputMode: 'url', autoCapitalize: 'none' }],
  ['linkedin', 'LinkedIn', { inputMode: 'url', autoCapitalize: 'none' }],
];
const INTEREST = [
  ['hot', 'Hot'],
  ['warm', 'Warm'],
  ['cold', 'Cold'],
];
const STATUS = [
  ['new', 'New'],
  ['contacted', 'Contacted'],
  ['meeting', 'Meeting fixed'],
  ['won', 'Won / Order'],
  ['lost', 'Not interested'],
];
const QUICK_NOTES = ['Send quotation', 'Send brochure', 'Call back', 'Wants demo', 'Price enquiry', 'Meeting fixed'];

/** The QR text saved with a lead: the whole raw text for a QR lead, or the "QR: …" part of a card lead. */
function qrTextOfLead(lead) {
  const parts = (lead.rawText || '').split('\n---\n');
  const tagged = parts.find((p) => p.startsWith('QR: '));
  if (tagged) return tagged.slice(4);
  return lead.source === 'qr' ? parts[0] : '';
}

/** A line worth showing: real words, a number or an email, not scraps the reader made from logos. */
function readableLine(line) {
  const l = line.trim();
  if (/@|\d{5,}/.test(l)) return true;
  const alnum = (l.match(/[A-Za-z0-9]/g) || []).length;
  if (alnum < 4 || alnum / l.length < 0.7) return false;
  return /[A-Za-z]*[aeiouy][A-Za-z]*/i.test(l) && /[A-Za-z]{4,}/.test(l);
}

/** The text read from the card photo, without the QR code part and without obvious noise. */
function cardTextOf(rawText, source) {
  const parts = (rawText || '').split('\n---\n').filter((p) => p.trim() && !p.startsWith('QR: '));
  return (source === 'qr' ? parts.slice(1) : parts)
    .join('\n')
    .split(/\r?\n/)
    .filter(readableLine)
    .join('\n');
}

// The photo saved with the lead: big enough to read every line, small enough to keep the database light
const SAVED_PHOTO = { side: 1280, quality: 0.7 };
// The copy sent to the AI reader is sharper, because small print matters there
const AI_PHOTO = { side: 1600, quality: 0.85 };

const kb = (dataUrl) => Math.round((dataUrl.length * 3) / 4 / 1024);

const qrInfo = (text, fromPhoto = false) => (text ? { text, fromPhoto, ...parseQr(text) } : null);

function initialState(draft, defaultEvent) {
  const base = { ...emptyFields(), interest: 'warm', status: 'new', notes: '', event: defaultEvent, rawText: '' };
  if (draft.lead) return { fields: { ...base, ...draft.lead }, qr: qrInfo(qrTextOfLead(draft.lead)) };
  if (draft.qrText) {
    const qr = qrInfo(draft.qrText);
    return { fields: { ...base, ...qr.fields, source: 'qr', rawText: draft.qrText }, qr };
  }
  return { fields: { ...base, source: draft.source || 'manual' }, qr: null };
}

export default function LeadForm({ draft, defaultEvent, aiEnabled, onSaved, onDeleted, onCancel, toast }) {
  const isEdit = Boolean(draft.lead?.id);
  const [init] = useState(() => initialState(draft, defaultEvent));
  const [fields, setFields] = useState(init.fields);
  const [qr, setQr] = useState(init.qr); // what the QR code said, shown in plain words
  const [qrStatus, setQrStatus] = useState(''); // '', 'reading', 'none' or an error message for the photo's QR
  const [liveQr, setLiveQr] = useState(false); // live camera QR scanner open over the form
  const [photo, setPhoto] = useState(null); // new card photo (JPEG data URL) to upload
  const [ocr, setOcr] = useState(null); // { progress, label } while the card is being read
  const [saving, setSaving] = useState(false);
  const [showCardText, setShowCardText] = useState(false);
  const [viewPhoto, setViewPhoto] = useState(false); // the card photo full screen

  const imgRef = useRef(null);
  const rotationRef = useRef(0);
  const lastOcrRef = useRef(emptyFields());
  // Raw text saved with the lead: what came with it, the photo's QR, the card text
  const rawRef = useRef({ base: init.fields.rawText || '', qr: '', card: '' });
  const aliveRef = useRef(true);
  const cameraInput = useRef(null);
  const galleryInput = useRef(null);

  // Open the form at the top, not at the place the previous screen was scrolled to
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    if (draft.file) handlePhoto(draft.file);
    return () => {
      aliveRef.current = false;
      imgRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key, value) => setFields((f) => ({ ...f, [key]: value }));

  const rawText = () => {
    const { base, qr, card } = rawRef.current;
    return [base, qr && `QR: ${qr}`, card].filter(Boolean).join('\n---\n');
  };

  async function handlePhoto(file) {
    try {
      setOcr({ progress: 0.2, label: 'Opening photo…', busy: true });
      const img = await openPhoto(file); // a canvas, at most 3200 px
      if (!aliveRef.current) return;
      imgRef.current = img;
      rotationRef.current = 0;
      // A badge or card may also carry a QR code. Read it first: it takes a second and is exact,
      // and on a phone anything running at the same time (card reader, photo compression) slows it a lot.
      setOcr({ progress: 0.5, label: 'Looking for a QR code…', busy: true });
      await readQrInPhoto(img);
      showPhoto();
      await readCard();
    } catch (err) {
      if (!aliveRef.current) return;
      setOcr(null);
      toast(err.message || 'This photo could not be opened. Try taking it again.', 'error');
    }
  }

  async function readQrInPhoto(img) {
    let text;
    setQrStatus('reading');
    try {
      text = await decodeQrFromImage(img);
    } catch (err) {
      if (!aliveRef.current) return;
      setQrStatus(/no qr code/i.test(err?.message) ? 'none' : `The QR reader failed: ${err?.message || err}`);
      // no QR code in this photo: forget the one from an earlier photo
      if (rawRef.current.qr) {
        rawRef.current.qr = '';
        setQr((q) => (q?.fromPhoto ? null : q));
      }
      return;
    }
    if (!aliveRef.current) return;
    setQrStatus('');
    applyQrText(text, true);
  }

  /** Puts what a QR code says into the form (from the photo, or from the live camera scanner). */
  function applyQrText(text, fromPhoto) {
    if (!text || text === rawRef.current.qr) return;
    rawRef.current.qr = text;
    const info = qrInfo(text, fromPhoto);
    const fromQr = info.fields;
    setQr(info);
    // The QR box appears above the photo: bring it into view, unless the user is typing in a field
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (!typing) window.scrollTo({ top: 0, behavior: 'smooth' });
    // QR data is exact, so it wins over text read from the photo; the user's own typing is kept
    setFields((f) => {
      const next = { ...f, rawText: rawText() };
      for (const [key, value] of Object.entries(fromQr)) {
        if (value && (!f[key] || f[key] === lastOcrRef.current[key])) next[key] = value;
      }
      return next;
    });
    const found = Object.values(fromQr).filter(Boolean).length;
    if (found) toast(`QR code read: ${found} details added.`);
  }

  /** Reads the card text with AI when the server has it, otherwise with the free in-browser OCR. */
  async function extract(img, rotation) {
    if (aiEnabled) {
      setOcr({ progress: 0.5, label: 'Reading card with AI…', busy: true });
      try {
        const sharp = renderCanvas(img, AI_PHOTO.side, rotation).toDataURL('image/jpeg', AI_PHOTO.quality);
        const { fields: fromAi, rawText: text } = await api.scanCard(sharp);
        return { parsed: { ...emptyFields(), ...fromAi }, text };
      } catch (err) {
        if (aliveRef.current) toast(`${err.message}. Using the basic card reader instead.`, 'error');
      }
    }
    setOcr({ progress: 0, label: 'Preparing photo…' });
    // The photo goes in as it is: contrast tricks were tested and made real badge photos read worse
    const text = await readText(renderCanvas(img, 2400, rotation), (progress, label) => {
      if (aliveRef.current) setOcr({ progress, label });
    });
    return { parsed: parseCardText(text), text };
  }

  /** The compressed copy of the photo that is shown and saved with the lead. */
  function showPhoto() {
    setPhoto(renderCanvas(imgRef.current, SAVED_PHOTO.side, rotationRef.current).toDataURL('image/jpeg', SAVED_PHOTO.quality));
  }

  async function readCard() {
    const img = imgRef.current;
    const rotation = rotationRef.current;
    try {
      const { parsed, text } = await extract(img, rotation);
      if (!aliveRef.current) return;

      const previous = lastOcrRef.current;
      lastOcrRef.current = parsed;
      rawRef.current.card = (text || '').trim();
      // Fill empty fields and replace what the last read filled in, but never overwrite the user's typing
      setFields((f) => {
        const next = { ...f };
        for (const key of Object.keys(parsed)) {
          const untouched = !f[key] || f[key] === previous[key];
          if (untouched) next[key] = parsed[key] || (f[key] === previous[key] ? '' : f[key]);
        }
        next.rawText = rawText();
        return next;
      });

      const found = Object.values(parsed).filter(Boolean).length;
      if (!found) toast('Could not read this card. Try Rotate, or retake the photo closer and in better light.', 'error');
      else toast(`Found ${found} details. Please check them before saving.`);
    } catch (err) {
      if (aliveRef.current) toast(`Card reader failed: ${err.message || err}`, 'error');
    } finally {
      if (aliveRef.current) setOcr(null);
    }
  }

  const rotate = () => {
    if (!imgRef.current) return;
    rotationRef.current = (rotationRef.current + 90) % 360;
    showPhoto();
    readCard();
  };

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handlePhoto(file);
  };

  const addNote = (text) => {
    setFields((f) => ({ ...f, notes: f.notes ? `${f.notes.replace(/\s+$/, '')}, ${text}` : text }));
  };

  async function save(force = false) {
    setSaving(true);
    const payload = { ...fields, ...(photo ? { image: photo } : {}), ...(force ? { force: true } : {}) };
    try {
      const { lead } = isEdit ? await api.updateLead(draft.lead.id, payload) : await api.createLead(payload);
      onSaved(lead, isEdit);
    } catch (err) {
      const dup = err.data?.duplicate;
      if (err.status === 409 && dup) {
        const who = dup.name || dup.company || 'This visitor';
        const by = dup.capturedBy ? ` by ${dup.capturedBy}` : '';
        if (window.confirm(`${who} is already saved${by} (${timeAgo(dup.createdAt)}).\n\nSave again anyway?`)) {
          await save(true);
        }
      } else {
        toast(err.message, 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete ${fields.name || fields.company || 'this lead'}? This cannot be undone.`)) return;
    try {
      await api.deleteLead(draft.lead.id);
      onDeleted();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const imageSrc = photo || (isEdit && draft.lead.hasImage ? api.imageUrl(draft.lead) : null);
  const number = fields.mobile || fields.phone;
  const cardText = cardTextOf(fields.rawText, fields.source);

  const copyCardText = async () => {
    try {
      await navigator.clipboard.writeText(cardText);
      toast('Text copied. Paste it into any field.');
    } catch {
      toast('Copy is not allowed here. Press and hold the text to copy it.', 'error');
    }
  };
  const title = isEdit ? 'Edit Lead' : { card: 'Visiting Card', qr: 'QR Code', manual: 'New Lead' }[fields.source] || 'New Lead';

  return (
    <div className="form-page">
      <header className="form-head">
        <button className="icon-btn" onClick={onCancel} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
        {isEdit && (
          <button className="icon-btn danger" onClick={remove} aria-label="Delete lead">
            <Icon name="trash" />
          </button>
        )}
      </header>

      {qr && (
        <div className="qr-summary-wrap">
          <QrSummary qr={qr} />
        </div>
      )}

      <div className="photo-box">
        {imageSrc ? (
          <button type="button" className="card-photo-btn" onClick={() => setViewPhoto(true)} aria-label="See the card photo bigger">
            <img src={imageSrc} alt="Visiting card" className="card-photo" />
            <span className="photo-zoom-hint">Tap to see bigger</span>
          </button>
        ) : (
          <div className="photo-empty">No card photo</div>
        )}
        {ocr && (
          <div className="ocr-overlay">
            <div className="ocr-label">{ocr.label}</div>
            <div className={`progress ${ocr.busy ? 'progress-busy' : ''}`}>
              <div style={ocr.busy ? undefined : { width: `${Math.max(5, Math.round(ocr.progress * 100))}%` }} />
            </div>
          </div>
        )}
        <div className="photo-tools">
          {imgRef.current && (
            <button className="btn btn-light btn-sm" onClick={rotate} disabled={!!ocr}>
              <Icon name="rotate" size={16} /> Rotate
            </button>
          )}
          <button className="btn btn-light btn-sm" onClick={() => cameraInput.current.click()} disabled={!!ocr}>
            <Icon name="camera" size={16} /> {imageSrc ? 'Retake' : 'Add card photo'}
          </button>
          <button className="btn btn-light btn-sm" onClick={() => galleryInput.current.click()} disabled={!!ocr}>
            <Icon name="image" size={16} /> Gallery
          </button>
        </div>
        {qrStatus && (
          <p className={`qr-status ${qrStatus === 'reading' ? '' : 'qr-status-none'}`}>
            <Icon name="qr" size={14} />
            {qrStatus === 'reading'
              ? 'Looking for a QR code in the photo…'
              : qrStatus === 'none'
                ? liveCameraAvailable()
                  ? 'No QR code found in this photo. If the badge has a QR code, scan it with the camera:'
                  : 'No QR code found in this photo. If the badge has a QR code, retake the photo closer, with the QR code sharp.'
                : qrStatus}
          </p>
        )}
        {qrStatus && qrStatus !== 'reading' && liveCameraAvailable() && (
          <div className="qr-status-action">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setLiveQr(true)}>
              <Icon name="qr" size={16} /> Scan the QR code with the camera
            </button>
          </div>
        )}

        {imageSrc && !ocr && (
          <p className="photo-saved">
            <Icon name="image" size={14} />
            {photo ? `This photo will be saved with the lead (${kb(photo)} KB).` : 'Card photo saved with this lead.'}
          </p>
        )}

        {cardText && !ocr && (
          <div className="card-text">
            <button type="button" className="card-text-toggle" onClick={() => setShowCardText((v) => !v)} aria-expanded={showCardText}>
              <span>
                <strong>All text found on the card</strong>
                <span className="muted small">What the app could read in the photo. It may have small mistakes; copy from here if a detail is missing below.</span>
              </span>
              <svg className={`chevron ${showCardText ? 'open' : ''}`} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {showCardText && (
              <div className="card-text-body">
                <pre>{cardText}</pre>
                <button type="button" className="btn btn-light btn-sm" onClick={copyCardText}>
                  Copy text
                </button>
              </div>
            )}
          </div>
        )}

        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pickFile} />
        <input ref={galleryInput} type="file" accept="image/*" hidden onChange={pickFile} />
      </div>

      {isEdit && (
        <div className="quick-actions">
          {number && (
            <a className="action" href={telLink(number)}>
              <Icon name="phone" size={18} /> Call
            </a>
          )}
          {number && (
            <a className="action action-wa" href={whatsappLink(number)} target="_blank" rel="noreferrer">
              <Icon name="chat" size={18} /> WhatsApp
            </a>
          )}
          {fields.email && (
            <a className="action" href={mailLink(fields.email)}>
              <Icon name="mail" size={18} /> Email
            </a>
          )}
          {fields.website && (
            <a className="action" href={websiteLink(fields.website)} target="_blank" rel="noreferrer">
              <Icon name="globe" size={18} /> Website
            </a>
          )}
          <button className="action" onClick={() => saveToContacts(fields)}>
            <Icon name="userPlus" size={18} /> Contact
          </button>
        </div>
      )}

      <form
        className="lead-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <section className="card-section">
          <h3 className="section-title">Interest</h3>
          <div className="chips">
            {INTEREST.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`chip chip-${value} ${fields.interest === value ? 'selected' : ''}`}
                onClick={() => set('interest', value)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="card-section">
          <h3 className="section-title">Contact details</h3>
          {TEXT_FIELDS.map(([key, label, props]) => (
            <label key={key} className="field">
              <span>{label}</span>
              <input value={fields[key] || ''} onChange={(e) => set(key, e.target.value)} autoComplete="off" {...props} />
            </label>
          ))}
          <label className="field">
            <span>Address</span>
            <textarea rows={2} value={fields.address || ''} onChange={(e) => set('address', e.target.value)} />
          </label>
        </section>

        <section className="card-section">
          <h3 className="section-title">Follow-up</h3>
          <div className="chips chips-wrap">
            {QUICK_NOTES.map((n) => (
              <button type="button" key={n} className="chip chip-note" onClick={() => addNote(n)}>
                + {n}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Notes</span>
            <textarea
              rows={3}
              value={fields.notes || ''}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="What are they looking for? Products, quantity, budget…"
            />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={fields.status} onChange={(e) => set('status', e.target.value)}>
              {STATUS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Exhibition</span>
            <input value={fields.event || ''} onChange={(e) => set('event', e.target.value)} />
          </label>
        </section>

        {isEdit && (
          <p className="muted small center">
            Added {timeAgo(draft.lead.createdAt)}
            {draft.lead.capturedBy && ` by ${draft.lead.capturedBy}`}
          </p>
        )}

        <div className="save-bar">
          <button type="button" className="btn btn-light" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !!ocr}>
            {saving ? 'Saving…' : ocr ? 'Reading card…' : isEdit ? 'Save changes' : 'Save lead'}
          </button>
        </div>
      </form>

      {liveQr && (
        <QrScannerModal
          onResult={(text) => {
            setLiveQr(false);
            setQrStatus('');
            applyQrText(text, false);
          }}
          onUsePhoto={() => {
            setLiveQr(false);
            cameraInput.current.click();
          }}
          onClose={() => setLiveQr(false)}
        />
      )}

      {viewPhoto && imageSrc && (
        <div className="photo-viewer" role="dialog" aria-label="Card photo">
          <button type="button" className="photo-viewer-close" onClick={() => setViewPhoto(false)} aria-label="Close">
            <Icon name="close" />
          </button>
          <img src={imageSrc} alt="Visiting card" onClick={() => setViewPhoto(false)} />
          <p className="photo-viewer-hint">Pinch to zoom. Tap the photo to close.</p>
        </div>
      )}
    </div>
  );
}
