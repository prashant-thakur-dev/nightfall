import * as THREE from 'three';
import { COLS, ROWS, tileAt } from '../../../../shared/src/map';
import { createRng } from '../../../../shared/src/rng';

/** Every texture is painted at runtime, so the build ships no third-party image assets. */

type Painter = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function paint(w: number, h: number, painter: Painter): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  painter(g, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grime(g: CanvasRenderingContext2D, w: number, h: number, seed: number, amount: number): void {
  const rng = createRng(seed);
  for (let i = 0; i < amount; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 4 + rng() * 38;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${rng() < 0.3 ? '60,34,18' : '0,0,0'},${0.06 + rng() * 0.16})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < amount * 14; i++) {
    g.fillStyle = `rgba(${rng() < 0.5 ? '255,255,255' : '0,0,0'},${rng() * 0.06})`;
    g.fillRect(rng() * w, rng() * h, 2, 2);
  }
}

export const wallTexture = () =>
  paint(256, 384, (g, w, h) => {
    g.fillStyle = '#7d8786';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#56615f';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    g.fillStyle = '#b5893a';
    g.fillRect(0, h * 0.6, w, 7);
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.lineWidth = 3;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h * 0.6);
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,.5)';
    for (const [x, y] of [[14, 14], [w - 14, 14], [14, h * 0.56], [w - 14, h * 0.56]]) {
      g.beginPath();
      g.arc(x, y, 4, 0, 7);
      g.fill();
    }
    const rng = createRng(5);
    for (let i = 0; i < 9; i++) {
      const x = rng() * w;
      const len = 40 + rng() * 170;
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, 'rgba(48,26,14,.5)');
      grad.addColorStop(1, 'rgba(48,26,14,0)');
      g.fillStyle = grad;
      g.fillRect(x, 0, 2 + rng() * 7, len);
    }
    grime(g, w, h, 11, 34);
  });

export const floorTexture = () =>
  paint(256, 256, (g, w, h) => {
    g.fillStyle = '#8b8f8c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.09)';
    g.fillRect(0, 0, w / 2, h / 2);
    g.fillRect(w / 2, h / 2, w / 2, h / 2);
    g.strokeStyle = 'rgba(0,0,0,.45)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, w / 2, h / 2);
    g.strokeRect(w / 2, h / 2, w / 2, h / 2);
    grime(g, w, h, 23, 40);
  });

export const ceilingTexture = () =>
  paint(256, 256, (g, w, h) => {
    g.fillStyle = '#4b5150';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.6)';
    g.lineWidth = 6;
    g.strokeRect(0, 0, w, h);
    g.strokeRect(w / 2, 0, 2, h);
    grime(g, w, h, 37, 30);
  });

export const hazardTexture = () =>
  paint(256, 384, (g, w, h) => {
    g.fillStyle = '#4a5153';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(0, y, w, 4);
    }
    g.save();
    g.beginPath();
    g.rect(0, h * 0.42, w, 54);
    g.clip();
    g.fillStyle = '#c99a2e';
    g.fillRect(0, h * 0.42, w, 54);
    g.fillStyle = '#17181a';
    for (let x = -60; x < w + 60; x += 48) {
      g.beginPath();
      g.moveTo(x, h * 0.42 + 54);
      g.lineTo(x + 24, h * 0.42 + 54);
      g.lineTo(x + 60, h * 0.42);
      g.lineTo(x + 36, h * 0.42);
      g.fill();
    }
    g.restore();
    grime(g, w, h, 41, 26);
  });

export const signTexture = (label: string, bg = '#0d2429', fg = '#9fe9ee') =>
  paint(512, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 5;
    g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 70;
    do g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    while (g.measureText(label).width > w - 60 && --size > 20);
    g.fillText(label, w / 2, h / 2 + 4);
  });

function lines(
  g: CanvasRenderingContext2D, rows: [string, number, string?][], w: number, y: number, align: CanvasTextAlign = 'center',
): void {
  g.textAlign = align;
  g.textBaseline = 'top';
  for (const [text, size, color] of rows) {
    g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    if (color) g.fillStyle = color;
    g.fillText(text, align === 'center' ? w / 2 : 30, y);
    y += size * 1.18;
  }
}

export const posterTexture = () =>
  paint(384, 512, (g, w, h) => {
    g.fillStyle = '#e3d3a5';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#b23a2a';
    g.fillRect(16, 16, w - 32, 280);
    // Four cheerful colleagues; one of them has far too many arms.
    ['#f0d9ae', '#f0d9ae', '#f0d9ae', '#1b1b1f'].forEach((c, i) => {
      const x = 72 + i * 80;
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, i === 3 ? 96 : 150, 25, 0, 7);
      g.fill();
      g.fillRect(x - 18, i === 3 ? 122 : 176, 36, i === 3 ? 174 : 120);
      g.strokeStyle = c;
      g.lineWidth = 9;
      for (let k = 0; k < (i === 3 ? 3 : 1); k++) {
        g.beginPath();
        g.moveTo(x - 18, 190 + k * 26);
        g.lineTo(x - 62, 172 + k * 34);
        g.stroke();
      }
    });
    lines(g, [['TEAMWORK MAKES', 46, '#241a12'], ['THE SCREAM WORK', 46], ['Morrowgate HR · Please smile', 22, '#6d5a3c']], w, 322);
    grime(g, w, h, 53, 14);
  });

export const memoTexture = () =>
  paint(384, 512, (g, w, h) => {
    g.fillStyle = '#ddd9cc';
    g.fillRect(0, 0, w, h);
    lines(g, [
      ['MEMO', 58, '#222'], ['', 14], ['Please do not', 40], ['feed the', 40], ['unregistered', 40], ['entities.', 40],
      ['', 18], ['Kevin, this', 36, '#a02a1c'], ['means you.', 36],
    ], w, 34, 'left');
    grime(g, w, h, 59, 14);
  });

export const incidentsTexture = () =>
  paint(512, 512, (g, w, h) => {
    g.fillStyle = '#1e5a38';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#eee9da';
    g.fillRect(18, 18, w - 36, h - 36);
    lines(g, [['SAFETY FIRST', 58, '#1e5a38'], ['DAYS SINCE', 44, '#222'], ['LAST INCIDENT', 44]], w, 40);
    lines(g, [['0', 190, '#b2281b']], w, 205);
    g.save();
    g.translate(w / 2, 440);
    g.rotate(-0.07);
    g.fillStyle = '#28489a';
    g.font = 'italic 40px "Comic Sans MS", cursive';
    g.textAlign = 'center';
    g.fillText('personal best!', 0, 14);
    g.restore();
  });

export const vendingTexture = () =>
  paint(384, 640, (g, w, h) => {
    g.fillStyle = '#7e1d22';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#10181b';
    g.fillRect(26, 90, 240, 420);
    const colors = ['#c9a13b', '#3f8f86', '#b0553a', '#7a7f86'];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r * 3 + c) % 4 === 1) continue;
        g.fillStyle = colors[(r + c) % 4];
        g.fillRect(40 + c * 57, 108 + r * 82, 34, 52);
      }
      g.fillStyle = '#46545a';
      g.fillRect(26, 164 + r * 82, 240, 5);
    }
    g.fillStyle = '#e8d9b0';
    g.textAlign = 'center';
    g.font = '700 50px "Arial Narrow", Arial';
    g.fillText('SNAK·O·TRON', w / 2, 62);
    g.fillStyle = '#0b0c0d';
    g.fillRect(40, 545, 210, 60);
    g.fillRect(292, 180, 60, 90);
    g.save();
    g.translate(150, 300);
    g.rotate(-0.12);
    g.fillStyle = '#eee8d4';
    g.fillRect(-122, -58, 244, 116);
    g.fillStyle = '#a3231a';
    g.font = '700 40px "Arial Narrow", Arial';
    g.fillText('OUT OF ORDER', 0, -8);
    g.fillText('— AGAIN —', 0, 36);
    g.restore();
    grime(g, w, h, 61, 20);
  });

export const mapTexture = () =>
  paint(256, 184, (g, w, h) => {
    g.fillStyle = '#e8dcb4';
    g.fillRect(0, 0, w, h);
    const s = w / COLS;
    g.fillStyle = '#7c6a48';
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tileAt(r, c) === '#') g.fillRect(c * s, r * (h / ROWS), s + 0.5, h / ROWS + 0.5);
    g.strokeStyle = 'rgba(120,70,20,.5)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(190, 120, 24, 0, 6);
    g.stroke();
  });

export const badgeTexture = () =>
  paint(256, 160, (g, w, h) => {
    g.fillStyle = '#f1eee3';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#a8322a';
    g.fillRect(0, 0, w, 62);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '700 30px Arial';
    g.fillText('HELLO my name is', w / 2, 41);
    g.fillStyle = '#1d2440';
    g.font = 'italic 700 58px "Comic Sans MS", cursive';
    g.fillText('Kevin', w / 2, 126);
  });

export const screenTexture = (seed: number, color: string) =>
  paint(256, 160, (g, w, h) => {
    g.fillStyle = '#04100f';
    g.fillRect(0, 0, w, h);
    const rng = createRng(seed);
    g.fillStyle = color;
    for (let y = 12; y < h - 10; y += 14) g.fillRect(12, y, 20 + rng() * 150, 5);
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x < w; x += 6) g.lineTo(x, 118 + Math.sin(x * 0.09 + seed) * 18 * rng());
    g.stroke();
  });

export const haloTexture = () =>
  paint(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,.9)');
    grad.addColorStop(0.35, 'rgba(255,255,255,.25)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });

export const boxFaceTexture = (icon: string, color: string) =>
  paint(256, 166, (g, w, h) => {
    g.fillStyle = '#071013';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = color;
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${icon.length > 2 ? 84 : 104}px "Segoe UI Emoji", "Arial Narrow", Arial`;
    g.fillText(icon, w / 2, h / 2 + 6);
  });

export const noteTexture = (symbol: string, digit: number) =>
  paint(192, 192, (g, w, h) => {
    g.fillStyle = '#f0dc5c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,90,0,.25)';
    g.fillRect(0, 0, w, 26);
    g.fillStyle = '#1c1a12';
    g.textAlign = 'center';
    g.font = '700 26px "Comic Sans MS", cursive';
    g.fillText('do NOT share', w / 2, 58);
    g.font = '700 84px "Comic Sans MS", cursive';
    g.fillText(`${symbol} ${digit}`, w / 2, 146);
  });

/** The face in the dark: gouged eyes, a mouth that opens too far. */
export const phantomTexture = () =>
  paint(384, 512, (g, w, h) => {
    const rng = createRng(666);
    const cx = w / 2;
    g.save();
    g.beginPath();
    g.ellipse(cx, h * 0.47, w * 0.42, h * 0.46, 0, 0, 7);
    g.clip();
    const skin = g.createRadialGradient(cx, h * 0.33, 20, cx, h * 0.5, h * 0.5);
    skin.addColorStop(0, '#f1ece2');
    skin.addColorStop(0.55, '#b9b2a6');
    skin.addColorStop(1, '#2b2626');
    g.fillStyle = skin;
    g.fillRect(0, 0, w, h);
    // Veins
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(70,20,34,${0.15 + rng() * 0.35})`;
      g.lineWidth = 0.8 + rng() * 2;
      g.beginPath();
      let x = rng() * w;
      let y = rng() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += (rng() - 0.5) * 44), (y += rng() * 26));
      g.stroke();
    }
    const hole = (x: number, y: number, rx: number, ry: number, tilt: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(tilt);
      g.scale(rx, ry);
      const d = g.createRadialGradient(0, 0, 0.35, 0, 0, 1.45);
      d.addColorStop(0, '#000');
      d.addColorStop(0.55, 'rgba(8,0,2,.96)');
      d.addColorStop(1, 'rgba(40,8,14,0)');
      g.fillStyle = d;
      g.fillRect(-1.5, -1.5, 3, 3);
      g.restore();
    };
    for (const s of [-1, 1]) {
      const x = cx + s * w * 0.185;
      hole(x, h * 0.34, 50, 60, s * -0.25);
      // Something has been running down its cheeks
      for (let i = 0; i < 5; i++) {
        const dx = x + (rng() - 0.5) * 50;
        const len = 60 + rng() * 170;
        const run = g.createLinearGradient(0, h * 0.4, 0, h * 0.4 + len);
        run.addColorStop(0, 'rgba(12,0,3,.95)');
        run.addColorStop(1, 'rgba(50,0,8,0)');
        g.fillStyle = run;
        g.fillRect(dx, h * 0.39, 3 + rng() * 7, len);
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x + s * -4, h * 0.345, 6.5, 0, 7);
      g.fill();
      // Hollow cheeks
      hole(cx + s * w * 0.31, h * 0.58, 26, 60, s * 0.2);
    }
    hole(cx - 9, h * 0.5, 7, 15, 0.2);
    hole(cx + 9, h * 0.5, 7, 15, -0.2);
    // Mouth
    hole(cx, h * 0.73, 74, 104, 0);
    g.fillStyle = '#050001';
    g.beginPath();
    g.ellipse(cx, h * 0.73, 66, 96, 0, 0, 7);
    g.fill();
    const throat = g.createRadialGradient(cx, h * 0.77, 4, cx, h * 0.77, 60);
    throat.addColorStop(0, 'rgba(120,6,16,.75)');
    throat.addColorStop(1, 'rgba(60,0,6,0)');
    g.fillStyle = throat;
    g.fillRect(0, h * 0.55, w, h * 0.4);
    for (const up of [1, -1]) {
      for (let i = -5; i <= 5; i++) {
        const x = cx + i * 11.5;
        const edge = h * 0.73 - up * 94 * Math.sqrt(Math.max(0, 1 - ((i * 11.5) / 68) ** 2));
        const len = (22 + rng() * 24) * up;
        g.fillStyle = `rgb(${190 + rng() * 40},${176 + rng() * 30},${130 + rng() * 30})`;
        g.beginPath();
        g.moveTo(x - 6, edge);
        g.lineTo(x + 6, edge);
        g.lineTo(x + (rng() - 0.5) * 6, edge + len);
        g.fill();
      }
    }
    grime(g, w, h, 71, 26);
    g.restore();
  });

/** Staff-room humour. Original drawings; only the jokes are borrowed from the internet at large. */
type Meme = [title: string, rows: [string, number, string?][], bg: string, art?: string];
const MEMES: Meme[] = [
  ['fine', [['THIS IS FINE', 56, '#2a1206']], '#f0a03c', '🦆'],
  ['skill', [['SKILL', 92, '#fff'], ['ISSUE', 92], ['', 10], ['Morrowgate Safety Dept.', 26, '#ffd9cf']], '#a3231a', '💀'],
  ['month', [['EMPLOYEE', 54, '#4a3208'], ['OF THE MONTH', 54], ['Kevin (12 months running)', 28, '#7a5a1c']], '#f2dc9a', '👹'],
  ['exit', [['404', 120, '#9fe9ee'], ['EXIT NOT FOUND', 46, '#fff']], '#0d2429', '🚪'],
  ['nobody', [['Nobody:', 46, '#222'], ['Absolutely nobody:', 38], ['Kevin at 3 a.m.:', 42, '#a02a1c'], ['*breathing*', 46]], '#ecebe4', '👁️'],
  ['turn', [['HAVE YOU TRIED', 46, '#12331d'], ['TURNING IT OFF', 46], ['AND NOT', 46], ['LOOKING BEHIND YOU?', 36, '#a02a1c']], '#b9dcbf', '🔌'],
  ['calm', [['KEEP CALM', 62, '#fff'], ['AND', 34], ["DON'T TURN", 58], ['AROUND', 62]], '#7a1420', '🕯️'],
  ['simply', [['ONE DOES NOT', 50, '#fff'], ['SIMPLY', 62], ['WALK PAST KEVIN', 42, '#ffd35a']], '#3a3f34', '🚶'],
  ['duck', [['RUBBER DUCK', 54, '#3a2a02'], ['DEBUGGING', 56], ['It listens. It judges.', 28, '#6a4c08']], '#ffd84a', '🦆'],
  ['meeting', [['THIS HUNT', 54, '#1d2440'], ['COULD HAVE BEEN', 42], ['AN EMAIL', 60]], '#cfd8ea', '📧'],
  ['grass', [['TOUCH GRASS', 56, '#0f3316'], ['(surface access revoked)', 27, '#3c6a44']], '#a8dc8e', '🌱'],
  ['sus', [['IF YOU SEE', 50, '#fff'], ['SOMETHING SUS', 50, '#ff8f6b'], ['no you did not', 36, '#fff']], '#22262e', '📮'],
];
export const memeTexture = (index: number) => {
  const [, rows, bg, art] = MEMES[index % MEMES.length];
  return paint(384, 480, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
    if (art) {
      g.font = '150px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#fff';
      if (index % MEMES.length === 0) {
        g.font = '92px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
        for (const x of [66, 192, 318]) g.fillText('🔥', x, 210);
        g.font = '150px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      }
      g.fillText(art, w / 2, 128);
    }
    const total = rows.reduce((n, [, size]) => n + size * 1.18, 0);
    lines(g, rows, w, 225 + (230 - total) / 2);
    grime(g, w, h, 80 + index, 16);
  });
};
export const MEME_COUNT = MEMES.length;
