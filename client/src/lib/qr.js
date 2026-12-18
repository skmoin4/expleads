// QR reading with ZXing-C++ (WebAssembly). It reads small, dense badge QR codes that
// lighter decoders miss. The .wasm file is bundled with the app, so no internet is needed.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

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

/** Finds and reads a QR code in a photo. Throws if no QR code is found. */
export async function decodeQrFromFile(file) {
  const { readBarcodes } = await getReader();
  const text = firstText(await readBarcodes(file, OPTIONS));
  if (!text) throw new Error('No QR code found');
  return text;
}
