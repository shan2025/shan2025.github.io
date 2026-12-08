// Shows a small picture (w × h colours, 0–1 each) as a screen of round, glowing dots.
// The dots are drawn once as a mask; each frame only fills them with colour and adds a soft bloom
// around the brightest ones, so it stays cheap on phones.

export function dotScreen(canvas, w, h) {
  const ctx = canvas.getContext('2d');
  const small = document.createElement('canvas');
  small.width = w; small.height = h;
  const sctx = small.getContext('2d');
  const pixels = sctx.createImageData(w, h);

  const bloom = document.createElement('canvas');
  bloom.width = w; bloom.height = h;
  const bctx = bloom.getContext('2d');
  const glow = bctx.createImageData(w, h);
  const bright = new Float32Array(w * h * 3);
  const tmp = new Float32Array(w * h * 3);

  const dots = document.createElement('canvas');
  const dctx = dots.getContext('2d');
  let cell = 0;

  // sRGB lookup: 0–1 light in, 0–255 out, with a faint floor so unlit dots still show
  const LUT = new Uint8ClampedArray(1025);
  for (let i = 0; i <= 1024; i++) LUT[i] = 5 + (255 - 5) * (i / 1024) ** (1 / 2.2);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const next = Math.max(2, Math.round((canvas.clientWidth * dpr) / w));
    if (next === cell) return;
    cell = next;
    canvas.width = dots.width = w * cell;
    canvas.height = dots.height = h * cell;
  }

  function stamp() {
    // one dot, repeated over the whole screen
    const tile = document.createElement('canvas');
    tile.width = tile.height = cell;
    const t = tile.getContext('2d');
    t.fillStyle = '#fff';
    t.beginPath();
    t.arc(cell / 2, cell / 2, cell * 0.43, 0, Math.PI * 2);
    t.fill();
    return ctx.createPattern(tile, 'repeat');
  }

  function blur(src, dst, dx, dy, r) {
    // a box blur along one direction
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let a = 0, b = 0, c = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + dx * k, yy = y + dy * k;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 3;
          a += src[j]; b += src[j + 1]; c += src[j + 2]; n++;
        }
        const i = (y * w + x) * 3;
        dst[i] = a / n; dst[i + 1] = b / n; dst[i + 2] = c / n;
      }
    }
  }

  let pattern = null, patternCell = 0;

  return function draw(img) {
    resize();
    if (patternCell !== cell) { pattern = stamp(); patternCell = cell; }

    const d = pixels.data, g = glow.data;
    for (let i = 0, j = 0; i < w * h; i++, j += 3) {
      for (let k = 0; k < 3; k++) {
        const v = img[j + k];
        d[i * 4 + k] = LUT[Math.min(1024, Math.max(0, (v * 1024) | 0))];
        bright[j + k] = Math.max(0, v - 0.45);
      }
      d[i * 4 + 3] = 255;
    }
    blur(bright, tmp, 1, 0, 3); blur(tmp, bright, 0, 1, 3);
    blur(bright, tmp, 1, 0, 3); blur(tmp, bright, 0, 1, 3);
    for (let i = 0, j = 0; i < w * h; i++, j += 3) {
      g[i * 4] = bright[j] * 420; g[i * 4 + 1] = bright[j + 1] * 420; g[i * 4 + 2] = bright[j + 2] * 420; g[i * 4 + 3] = 255;
    }
    sctx.putImageData(pixels, 0, 0);
    bctx.putImageData(glow, 0, 0);

    // the dots: the picture, blown up square by square, then cut to circles
    dctx.globalCompositeOperation = 'source-over';
    dctx.imageSmoothingEnabled = false;
    dctx.drawImage(small, 0, 0, dots.width, dots.height);
    dctx.globalCompositeOperation = 'destination-in';
    dctx.fillStyle = pattern;
    dctx.fillRect(0, 0, dots.width, dots.height);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(dots, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  };
}
