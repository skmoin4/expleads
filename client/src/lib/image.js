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
  const scale = Math.min(maxUpscale, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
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

/** Grey-scale and stretch the contrast so faint or coloured text reads better. */
export function prepareForOcr(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const y = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    px[i] = y;
    hist[y]++;
  }
  const total = px.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < total * 0.02; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < total * 0.02; hi--);
  const range = Math.max(hi - lo, 40);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Shrinks a large phone photo (QR decoding is faster and more reliable on smaller images). */
export async function shrinkToFile(file, maxSide = 1400) {
  const img = await loadImage(file);
  const canvas = renderCanvas(img, maxSide);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  return new File([blob], 'qr.jpg', { type: 'image/jpeg' });
}
