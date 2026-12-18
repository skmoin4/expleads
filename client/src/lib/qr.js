// QR reading with ZXing-C++ (WebAssembly). It reads small, dense badge QR codes that
// lighter decoders miss. The .wasm file is bundled with the app, so no internet is needed.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { openPhoto } from './image.js';

const OPTIONS = {
  formats: ['QRCode'],
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  maxNumberOfSymbols: 1,
};

let readerPromise = null;

function getReader() {
  if (!readerPromise) {
    readerPromise = import('zxing-wasm/reader')
      .then((zxing) => {
        zxing.prepareZXingModule({
          overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
        });
        return zxing;
      })
      .catch((err) => {
        readerPromise = null; // let the next scan try again
        throw err;
      });
  }
  return readerPromise;
}

/** The live camera needs HTTPS (or localhost) and a browser that allows it. */
export const liveCameraAvailable = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

/** Loads the QR reader ahead of time so the first scan is quick. */
export function warmUpQr() {
  getReader().catch(() => {});
}

function firstText(results) {
  const hit = results.find((r) => r.isValid && r.text);
  return hit ? hit.text : '';
}

/** Reads a QR code from a frame of the live camera (ImageData). Returns '' when there is none. */
export async function decodeQrFromImageData(imageData) {
  const { readBarcodes } = await getReader();
  return firstText(await readBarcodes(imageData, { ...OPTIONS, tryRotate: false, tryInvert: false }));
}

// Phone photos are 12-50 MP. Reading them whole is slow and can run out of memory on a phone,
// so the photo is read at a modest size first and larger only when the QR code is not found.
const PHOTO_SIDES = [1600, 2400, 3200];

/** Finds and reads a QR code in a photo file. Throws if no QR code is found. */
export async function decodeQrFromFile(file) {
  return decodeQrFromImage(await openPhoto(file, PHOTO_SIDES[PHOTO_SIDES.length - 1]));
}

/** Finds and reads a QR code in a photo that is already open (canvas, <img> or bitmap). Throws if none is found. */
export async function decodeQrFromImage(photo) {
  const { readBarcodes } = await getReader();
  const width = photo.naturalWidth || photo.width;
  const height = photo.naturalHeight || photo.height;
  for (const side of PHOTO_SIDES) {
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const text = firstText(await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), OPTIONS));
    canvas.width = 0; // free the memory now, phones have little of it
    if (text) return text;
    if (scale === 1) break; // already read at full size
  }
  throw new Error('No QR code found');
}
