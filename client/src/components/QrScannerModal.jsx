import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { decodeQrFromImageData } from '../lib/qr.js';

// Badge QR codes are small and dense, so ask for a sharp camera picture and read the middle of it
const CAMERA = { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } };
const SCAN_EVERY_MS = 200;

export default function QrScannerModal({ onResult, onUsePhoto, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream = null;
    let timer = null;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };

    async function scanFrame() {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth) {
        // The square in the middle of the picture (where the guide box is)
        const side = Math.floor(Math.min(video.videoWidth, video.videoHeight) * 0.85);
        canvas.width = side;
        canvas.height = side;
        ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, side, side);
        try {
          const text = await decodeQrFromImageData(ctx.getImageData(0, 0, side, side));
          if (text && !stopped) {
            stop();
            navigator.vibrate?.(80);
            onResult(text);
            return;
          }
        } catch {
          // reader still loading or a bad frame: try the next one
        }
      }
      timer = setTimeout(scanFrame, SCAN_EVERY_MS);
    }

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA, audio: false });
        if (stopped) return stop();
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        scanFrame();
      } catch (err) {
        if (!stopped) {
          setError(
            /permission|notallowed/i.test(String(err?.name || err))
              ? 'Camera permission was denied. Allow the camera in your browser settings, or take a photo instead.'
              : 'The camera could not be started. Take a photo of the QR code instead.'
          );
        }
      }
    })();

    return stop;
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
        <div className="qr-reader">
          <video ref={videoRef} muted playsInline />
          <div className="qr-guide" aria-hidden="true" />
        </div>
        {error ? (
          <p className="error">{error}</p>
        ) : (
          <p className="muted center">Hold the QR code inside the box. Move closer if it does not read.</p>
        )}
        <button className="btn btn-light btn-block" onClick={onUsePhoto}>
          <Icon name="camera" size={18} /> Take a photo instead
        </button>
      </div>
    </div>
  );
}
