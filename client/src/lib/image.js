export function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This photo could not be opened. Try taking it again.'));
    };
    img.src = url;
  });
}

/** Draws the photo scaled to fit maxSide (optionally enlarged) and rotated by 0/90/180/270 degrees. */
export function renderCanvas(img, maxSide, rotation = 0, maxUpscale = 1) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.min(maxUpscale, maxSide / Math.max(iw, ih));
  const w = Math.round(iw * scale);
  const h = Math.round(ih * scale);
  const sideways = rotation % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = sideways ? h : w;
  canvas.height = sideways ? w : h;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/**
 * Opens a phone photo once and returns it as a canvas no bigger than maxSide.
 * createImageBitmap decodes the 12-50 MP photo off the main thread (an <img> drawn to a canvas
 * decodes on it, which takes many seconds on a budget phone), and the smaller copy saves memory.
 */
export async function openPhoto(file, maxSide = 3200) {
  let source = null;
  if (typeof createImageBitmap === 'function') {
    try {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      source = null; // older browser or a format it can't decode this way: use an <img>
    }
  }
  if (!source) {
    source = await loadImage(file);
    await source.decode?.().catch(() => {});
  }
  try {
    return renderCanvas(source, maxSide);
  } finally {
    if (source.close) source.close();
    else URL.revokeObjectURL(source.src);
  }
}
