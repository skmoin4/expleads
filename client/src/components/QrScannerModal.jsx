import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

export default function QrScannerModal({ onResult, onUsePhoto, onClose }) {
  const [error, setError] = useState('');

  useEffect(() => {
    let scanner = null;
    let finished = false;
    let cancelled = false;

    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      if (cancelled) return;
      scanner = new Html5Qrcode('qr-live-reader', {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (w, h) => {
              const size = Math.floor(Math.min(w, h) * 0.7);
              return { width: size, height: size };
            },
          },
          (text) => {
            if (finished) return;
            finished = true;
            navigator.vibrate?.(80);
            scanner.stop().catch(() => {}).finally(() => onResult(text));
          },
          () => {} // called for every frame without a QR code
        );
        if (cancelled) scanner.stop().catch(() => {});
      } catch (err) {
        if (!cancelled) {
          setError(
            /permission|notallowed/i.test(String(err))
              ? 'Camera permission was denied. Allow the camera in your browser settings, or take a photo instead.'
              : 'The camera could not be started. Take a photo of the QR code instead.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (scanner?.isScanning && !finished) scanner.stop().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="modal" role="dialog" aria-label="Scan QR code">
      <div className="modal-box">
        <div className="modal-head">
          <h2>Scan QR Code</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div id="qr-live-reader" className="qr-reader" />
        {error ? <p className="error">{error}</p> : <p className="muted center">Point the camera at the QR code</p>}
        <button className="btn btn-light btn-block" onClick={onUsePhoto}>
          <Icon name="camera" size={18} /> Take a photo instead
        </button>
      </div>
    </div>
  );
}
