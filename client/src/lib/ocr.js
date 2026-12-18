import { createWorker } from 'tesseract.js';

// OCR files are served from our own server (public/ocr), so no internet is needed.
const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;

let workerPromise = null;
let progressListener = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      workerPath: `${base}worker.min.js`,
      corePath: `${base}core`,
      langPath: `${base}lang`,
      logger: (m) => progressListener?.(m),
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

/** Start loading the OCR engine in the background so the first scan is quicker. */
export function warmUpOcr() {
  getWorker().catch(() => {});
}

/**
 * Reads text from a canvas. onProgress receives (fraction 0..1, label).
 */
export async function readText(canvas, onProgress) {
  progressListener = (m) => {
    if (m.status === 'recognizing text') onProgress?.(m.progress, 'Reading card…');
    else onProgress?.(0.05, 'Loading card reader…');
  };
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  } finally {
    progressListener = null;
  }
}
