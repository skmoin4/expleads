import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { warmUpOcr } from '../lib/ocr.js';
import { decodeQrFromFile, liveCameraAvailable, warmUpQr } from '../lib/qr.js';
import Icon from './Icon.jsx';
import LeadCard from './LeadCard.jsx';
import QrScannerModal from './QrScannerModal.jsx';

export default function ScanPage({ refreshKey, onCard, onQr, onManual, onOpenLead, onSeeAll, toast }) {
  const cardCamera = useRef(null);
  const cardGallery = useRef(null);
  const qrPhoto = useRef(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    // Load the card and QR readers in the background while the user is on this screen
    const idle = setTimeout(() => {
      warmUpOcr();
      warmUpQr();
    }, 800);
    return () => clearTimeout(idle);
  }, []);

  useEffect(() => {
    api.stats().then(setStats).catch(() => {});
    api.listLeads({ limit: 5 }).then((r) => setRecent(r.leads)).catch(() => {});
  }, [refreshKey]);

  const pickFile = (e, handler) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handler(file);
  };

  const scanQr = () => {
    if (liveCameraAvailable()) setQrOpen(true);
    else qrPhoto.current.click(); // without HTTPS the browser blocks the live camera, so take a photo
  };

  const onQrPhoto = async (file) => {
    setDecoding(true);
    try {
      onQr(await decodeQrFromFile(file));
    } catch {
      toast('No QR code found. Take the photo closer and keep the QR code sharp.', 'error');
    } finally {
      setDecoding(false);
    }
  };

  return (
    <div className="page">
      <div className="scan-actions">
        <button className="hero-scan" onClick={() => cardCamera.current.click()}>
          <span className="hero-icon">
            <Icon name="camera" size={30} />
          </span>
          <span className="hero-text">
            <span className="hero-title">Scan Visiting Card</span>
            <span className="hero-sub">Card or badge photo. Details and QR code are read automatically.</span>
          </span>
        </button>

        <div className="quick-grid">
          <button className="quick" onClick={scanQr} disabled={decoding}>
            <span className="quick-icon">
              <Icon name="qr" size={22} />
            </span>
            <span>{decoding ? 'Reading…' : 'Scan QR'}</span>
          </button>
          <button className="quick" onClick={() => cardGallery.current.click()}>
            <span className="quick-icon">
              <Icon name="image" size={22} />
            </span>
            <span>From gallery</span>
          </button>
          <button className="quick" onClick={onManual}>
            <span className="quick-icon">
              <Icon name="edit" size={22} />
            </span>
            <span>Type manually</span>
          </button>
        </div>
      </div>

      {stats && (
        <div className="stats-card">
          <div className="stats-item">
            <strong>{stats.today}</strong>
            <span>Today</span>
          </div>
          <div className="stats-item">
            <strong>{stats.total}</strong>
            <span>Total leads</span>
          </div>
          <div className="stats-item stats-hot">
            <strong>{stats.hot}</strong>
            <span>Hot leads</span>
          </div>
        </div>
      )}

      <input ref={cardCamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pickFile(e, onCard)} />
      <input ref={cardGallery} type="file" accept="image/*" hidden onChange={(e) => pickFile(e, onCard)} />
      <input ref={qrPhoto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pickFile(e, onQrPhoto)} />

      {recent.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Recently added</h2>
            <button className="link" onClick={onSeeAll}>
              See all
            </button>
          </div>
          <div className="lead-list">
            {recent.map((lead) => (
              <LeadCard key={lead.id} lead={lead} onOpen={onOpenLead} compact />
            ))}
          </div>
        </section>
      )}

      <details className="tips">
        <summary>
          <Icon name="card" size={18} /> Tips for a good scan
        </summary>
        <ul>
          <li>Keep the card flat on a plain, dark surface with good light.</li>
          <li>Fill the photo with the card and keep the text upright.</li>
          <li>Avoid shine and shadows. Tap <b>Rotate</b> if the card was sideways.</li>
          <li>Badge QR not read from the photo? Use <b>Scan QR</b> and hold the phone close to the QR code.</li>
          <li>Always check the details before saving.</li>
        </ul>
      </details>

      {qrOpen && (
        <QrScannerModal
          onResult={(text) => {
            setQrOpen(false);
            onQr(text);
          }}
          onUsePhoto={() => {
            setQrOpen(false);
            qrPhoto.current.click();
          }}
          onClose={() => setQrOpen(false)}
        />
      )}
    </div>
  );
}
