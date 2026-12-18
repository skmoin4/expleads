import { shrinkToFile } from './image.js';

/**
 * Finds and reads a QR code in a photo. elementId must be an element in the page
 * (html5-qrcode needs one, it can be hidden). Throws if no QR code is found.
 */
export async function decodeQrFromFile(file, elementId) {
  const { Html5Qrcode } = await import('html5-qrcode');
  const reader = new Html5Qrcode(elementId, false);
  try {
    // A smaller copy decodes faster; the full photo helps when the QR code is small in the frame
    return await reader.scanFile(await shrinkToFile(file, 1400), false);
  } catch {
    return await reader.scanFile(file, false);
  } finally {
    reader.clear();
  }
}
