import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { shrinkToFile } from '../lib/image.js';
import { warmUpOcr } from '../lib/ocr.js';
import Icon from './Icon.jsx';
import LeadCard from './LeadCard.jsx';
import QrScannerModal from './QrScannerModal.jsx';

const liveCameraAvailable = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

async function decodeQrPhoto(file) {
  const { Html5Qrcode } = await import('html5-qrcode');
  const reader = new Html5Qrcode('qr-file-reader', false);
  try {
    return await reader.scanFile(await shrinkToFile(file), false);
  } catch {
    return await reader.scanFile(file, false); // try the full-size photo once more
  } finally {
    reader.clear();
  }
}

export default function ScanPage({ refreshKey, onCard, onQr, onManual, onOpenLead, onSeeAll, toast }) {
  const cardCamera = useRef(null);
  const cardGallery = useRef(null);
  const qrPhoto = useRef(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    // Load the card reader in the background while the user is on this screen
    const idle = setTimeout(warmUpOcr, 800);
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
      onQr(await decodeQrPhoto(file));
    } catch {
      toast('No QR code found. Take the photo closer and keep the QR code sharp.', 'error');
    } finally {
      setDecoding(false);
    }
  };

  return (
    <div className="page">
      {stats && (
        <div className="stat-row">
          <div className="stat">
            <strong>{stats.today}</strong>
            <span>Today</span>
          </div>
          <div className="stat">
            <strong>{stats.total}</strong>
            <span>Total leads</span>
          </div>
          <div className="stat hot">
            <strong>{stats.hot}</strong>
            <span>Hot</span>
          </div>
        </div>
      )}

      <div className="scan-actions">
        <button className="scan-btn scan-btn-primary" onClick={() => cardCamera.current.click()}>
          <Icon name="card" size={40} />
          <span className="scan-title">Scan Visiting Card</span>
          <span className="scan-sub">Take a photo, details fill in automatically</span>
        </button>
        <button className="scan-btn" onClick={scanQr} disabled={decoding}>
          <Icon name="qr" size={40} />
          <span className="scan-title">{decoding ? 'Reading QR…' : 'Scan QR Code'}</span>
          <span className="scan-sub">vCard, badge or contact QR</span>
        </button>
      </div>

      <div className="link-row">
        <button className="btn btn-light" onClick={() => cardGallery.current.click()}>
          <Icon name="image" size={18} /> Card from gallery
        </button>
        <button className="btn btn-light" onClick={onManual}>
          <Icon name="edit" size={18} /> Type manually
        </button>
      </div>

      <input ref={cardCamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pickFile(e, onCard)} />
      <input ref={cardGallery} type="file" accept="image/*" hidden onChange={(e) => pickFile(e, onCard)} />
      <input ref={qrPhoto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pickFile(e, onQrPhoto)} />
      <div id="qr-file-reader" style={{ display: 'none' }} />

      <details className="tips">
        <summary>Tips for a good scan</summary>
        <ul>
          <li>Keep the card flat on a plain, dark surface with good light.</li>
          <li>Fill the photo with the card and keep the text upright.</li>
          <li>Avoid shine and shadows. Tap <b>Rotate</b> if the card was sideways.</li>
          <li>Always check the details before saving.</li>
        </ul>
      </details>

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
