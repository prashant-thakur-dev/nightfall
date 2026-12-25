/** Cut the doll out of the owner's concept sheet: node scripts/doll-art.mjs <sheet.png> */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const src = `data:image/png;base64,${readFileSync(process.argv[2]).toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const out = await page.evaluate(async (url) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  const cut = (x, y, w, h, scale, soft, tolerance, seeds, open) => {
    const c = document.createElement('canvas');
    c.width = w * scale;
    c.height = h * scale;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height);
    const { width: W, height: H, data: p } = d;
    // Flood the flat backdrop in from the edges, comparing with the local backdrop colour.
    const bg = new Uint8Array(W * H);
    const stack = [];
    for (let i = 0; i < W; i++) stack.push(i, (H - 1) * W + i);
    for (let i = 0; i < H; i++) stack.push(i * W, i * W + W - 1);
    const flat = (i) => {
      const [r, gr, b] = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
      return b >= r - 1 && b - r < 16 && r + gr + b > tolerance[0] && r + gr + b < tolerance[1] && Math.abs(r - gr) < 7;
    };
    for (const [sx, sy] of seeds) stack.push(Math.round(sy * H) * W + Math.round(sx * W));
    while (stack.length) {
      const i = stack.pop();
      if (bg[i] || !flat(i)) continue;
      bg[i] = 1;
      const X = i % W;
      if (X > 0) stack.push(i - 1);
      if (X < W - 1) stack.push(i + 1);
      if (i >= W) stack.push(i - W);
      if (i < W * (H - 1)) stack.push(i + W);
    }
    // Keep only the largest piece: the rest is lettering and smoke from neighbouring panels.
    const part = new Int32Array(W * H);
    let best = 0;
    let bestSize = 0;
    for (let s = 0, id = 0; s < W * H; s++) {
      if (bg[s] || part[s]) continue;
      id++;
      let size = 0;
      const todo = [s];
      part[s] = id;
      while (todo.length) {
        const i = todo.pop();
        size++;
        for (const n of [i - 1, i + 1, i - W, i + W]) if (n >= 0 && n < W * H && !bg[n] && !part[n]) { part[n] = id; todo.push(n); }
      }
      if (size > bestSize) { best = id; bestSize = size; }
    }
    for (let i = 0; i < W * H; i++) p[i * 4 + 3] = part[i] === best ? 255 : 0;
    g.putImageData(d, 0, 0);
    const o = document.createElement('canvas');
    o.width = W;
    o.height = H;
    const q = o.getContext('2d');
    q.filter = `blur(${soft}px)`;
    q.drawImage(c, 0, 0);
    q.filter = 'none';
    q.globalCompositeOperation = 'source-in';
    q.drawImage(img, x, y, w, h, 0, 0, W, H);
    q.globalCompositeOperation = 'source-over';
    if (open) {
      // Drop the jaw with a smooth warp: skin below the lips slides down and the neck is squeezed under it.
      const [mx, my, tilt, half, drop] = open;
      const from = q.getImageData(0, 0, W, H).data;
      const to = q.createImageData(W, H);
      const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
      const gape = (u) => (Math.abs(u) < half ? drop * Math.cos((u / half) * (Math.PI / 2)) ** 1.25 : 0);
      const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
      let seed = 5;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const CELL = 13;
      const teeth = Array.from({ length: 80 }, () => [0.55 + rnd() * 0.45, (rnd() - 0.5) * 5, 0.55 + rnd() * 0.35]);
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        const u = (X - mx) * cos + (Y - my) * sin;
        const v = -(X - mx) * sin + (Y - my) * cos;
        const k = gape(u);
        const top = -k * 0.16;
        let sv = v;
        if (v < top) sv = v + k * 0.16 * smooth(-45, 0, v - top);
        else if (v > k) {
          let a = 0;
          let b = v;
          for (let n = 0; n < 14; n++) { const m = (a + b) / 2; if (m + k * (1 - smooth(70, 260, m)) < v) a = m; else b = m; }
          sv = a;
        } else sv = v < k / 2 ? 0 : 1;
        const px = Math.min(W - 1.01, Math.max(0, mx + u * cos - sv * sin));
        const py = Math.min(H - 1.01, Math.max(0, my + u * sin + sv * cos));
        const [ix, iy] = [Math.floor(px), Math.floor(py)];
        const [fx, fy] = [px - ix, py - iy];
        const at = (Y * W + X) * 4;
        for (let c = 0; c < 4; c++) {
          const n = (iy * W + ix) * 4 + c;
          to.data[at + c] = (from[n] * (1 - fx) + from[n + 4] * fx) * (1 - fy) + (from[n + W * 4] * (1 - fx) + from[n + W * 4 + 4] * fx) * fy;
        }
        if (k < 2) continue;
        // Distance inside the mouth, positive inwards; the rim is torn, wet and dark.
        const ragged = Math.sin(u * 0.31) * 1.6 + Math.sin(u * 0.83) * 1.1;
        const inside = Math.min(v - top, k - v) + ragged;
        const rim = smooth(-20, 1, inside) * smooth(2, 26, k);
        const mix = (r, g, b, a) => { [r, g, b].forEach((c, n) => { to.data[at + n] = to.data[at + n] * (1 - a) + c * a; }); };
        mix(48, 6, 8, rim * 0.72);
        const hole = smooth(-2, 4, inside);
        const depth = smooth(0, 34, inside);
        mix(46 * (1 - depth) + 3, 5 * (1 - depth), 7 * (1 - depth) + 1, hole);
        for (const up of [true, false]) {
          const cell = Math.floor((u + 500) / CELL);
          const [long, lean, tone] = teeth[(cell + (up ? 0 : 37)) % 80];
          const len = Math.min(30, k * 0.34) * long;
          const d = (up ? v - top : k - v) - 1;
          if (d < 0 || d > len) continue;
          const f = d / len;
          const off = Math.abs(((u + 500) % CELL) - CELL / 2 - lean * f * 0.6);
          const wide = CELL * 0.47 * (1 - f) ** 0.6;
          const lit = tone * (0.3 + 0.7 * smooth(0, 0.6, f)) * (1 - 0.35 * (off / (wide + 0.1)));
          mix(186 * lit, 166 * lit, 128 * lit, smooth(0, 1.6, wide - off) * hole);
        }
      }
      q.putImageData(to, 0, 0);
    }
    return o.toDataURL('image/webp', 0.88);
  };
  return {
    body: cut(498, 30, 230, 494, 2, 1.2, [60, 140], [[0.53, 0.81], [0.55, 0.9]]),
    face: cut(728, 96, 236, 208, 4, 3, [60, 140], []),
    scream: cut(728, 96, 236, 208, 4, 3, [60, 140], [], [545, 628, 0.2, 105, 122]),
  };
}, src);
for (const [n, d] of Object.entries(out)) writeFileSync(`client/src/game/world/art/doll-${n}.webp`, Buffer.from(d.split(',')[1], 'base64'));
await page.setContent(`<body style="margin:0;background:#0a4a5a"><img src="${out.body}" style="height:800px"><img src="${out.face}" style="height:800px"><img src="${out.scream}" style="height:800px">`);
await page.setViewportSize({ width: 2200, height: 800 });
await page.screenshot({ path: 'artifacts/doll-cut.png' });
await browser.close();
