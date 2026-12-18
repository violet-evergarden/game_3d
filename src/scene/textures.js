import * as THREE from 'three';
import { mulberry32 } from '../utils/math.js';

let _anisotropy = 4;
export function setTextureAnisotropy(v) {
  _anisotropy = Math.min(8, Math.max(1, v || 1));
}

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

export function toTexture(canvas, { repeat = null, srgb = true, anisotropy = null } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy ?? _anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function addGrain(ctx, w, h, rng, count, alpha, light = '#ffffff', dark = '#000000') {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const s = 0.6 + rng() * 2.2;
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* Ground materials                                                     */
/* ------------------------------------------------------------------ */

export function makeAsphaltTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rng = mulberry32(11);
  ctx.fillStyle = '#4c566a';
  ctx.fillRect(0, 0, 256, 256);
  // Soft large mottling
  for (let i = 0; i < 26; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 24 + rng() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = rng() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  addGrain(ctx, 256, 256, rng, 650, 0.14, '#c9d4e6', '#1b2230');
  return toTexture(canvas, { repeat: [1, 1] });
}

export function makeSidewalkTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rng = mulberry32(23);
  ctx.fillStyle = '#f1e4cf';
  ctx.fillRect(0, 0, 256, 256);
  const cell = 32;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const shade = 236 + Math.floor(rng() * 18);
      const g = shade;
      const b = 214 + Math.floor(rng() * 16);
      ctx.fillStyle = `rgb(${shade},${g - 8},${b - 18})`;
      ctx.fillRect(col * cell + 1, row * cell + 1, cell - 2, cell - 2);
    }
  }
  ctx.strokeStyle = 'rgba(150, 122, 88, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell);
    ctx.lineTo(256, i * cell);
    ctx.stroke();
  }
  addGrain(ctx, 256, 256, rng, 300, 0.1, '#ffffff', '#7a6248');
  return toTexture(canvas, { repeat: [1, 1] });
}

export function makePlazaTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rng = mulberry32(37);
  ctx.fillStyle = '#ead6b8';
  ctx.fillRect(0, 0, 256, 256);
  const s = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const warm = (x + y) % 2 === 0;
      const jitter = Math.floor(rng() * 10);
      ctx.fillStyle = warm ? `rgb(${238 + jitter},${216 + jitter},${184 + jitter})` : `rgb(${224 + jitter},${198 + jitter},${166 + jitter})`;
      ctx.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3);
    }
  }
  ctx.strokeStyle = 'rgba(140, 105, 70, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * s);
    ctx.lineTo(256, i * s);
    ctx.stroke();
  }
  addGrain(ctx, 256, 256, rng, 200, 0.1, '#ffffff', '#7a6248');
  return toTexture(canvas, { repeat: [1, 1] });
}

export function makeGrassTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rng = mulberry32(53);
  ctx.fillStyle = '#73bf4c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 14 + rng() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(170, 235, 110, 0.22)' : 'rgba(42, 120, 50, 0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Little grass tufts
  for (let i = 0; i < 130; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(50, 132, 55, 0.5)' : 'rgba(190, 240, 130, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 5, y - 3 - rng() * 4);
    ctx.stroke();
  }
  return toTexture(canvas, { repeat: [1, 1] });
}

export function makeRoofTexture(base = '#b8b3ad') {
  const { canvas, ctx } = makeCanvas(128, 128);
  const rng = mulberry32(71);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 128; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  addGrain(ctx, 128, 128, rng, 120, 0.14);
  return toTexture(canvas, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/* Building facades                                                     */
/* ------------------------------------------------------------------ */

const FONT_STACK =
  '"Arial Rounded MT Bold", "Hiragino Maru Gothic ProN", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0.05, Math.min(0.97, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

function drawWindow(ctx, x, y, w, h, { trim, lit = false, style = 'shop', rng }) {
  ctx.save();
  // Frame
  ctx.fillStyle = trim;
  roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 4);
  ctx.fill();
  // Glass
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  if (lit) {
    g.addColorStop(0, '#fff3c2');
    g.addColorStop(1, '#ffd578');
  } else {
    g.addColorStop(0, '#bfe9ff');
    g.addColorStop(0.55, '#7cc8f2');
    g.addColorStop(1, '#4a9bd6');
  }
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 2.5);
  ctx.fill();
  // Reflection streak
  ctx.save();
  roundRect(ctx, x, y, w, h, 2.5);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.moveTo(x - 4, y + h * 0.7);
  ctx.lineTo(x + w * 0.55, y - 4);
  ctx.lineTo(x + w * 0.85, y - 4);
  ctx.lineTo(x - 4, y + h * 0.98);
  ctx.closePath();
  ctx.fill();
  if (rng && rng() > 0.6) {
    ctx.fillStyle = lit ? 'rgba(220, 120, 60, 0.25)' : 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y, w * 0.24, h);
  }
  ctx.restore();
  // Mullions
  ctx.strokeStyle = trim;
  ctx.lineWidth = Math.max(1.8, Math.min(4, w * 0.09));
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  if (style !== 'apartment' && h > 30) {
    ctx.moveTo(x, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.5);
  }
  ctx.stroke();
  // Sill
  ctx.fillStyle = shade(trim, -0.08);
  roundRect(ctx, x - 5, y + h + 1, w + 10, 4, 2);
  ctx.fill();
  ctx.restore();
}

function drawUpperFacade(ctx, W, H, top, height, spec, rng) {
  const { floors, cols, trim, style, wall, accent } = spec;
  const upperFloors = Math.max(1, floors - 1);
  const floorH = height / upperFloors;
  const margin = 16;
  const usable = W - margin * 2;
  const cellW = usable / cols;
  for (let f = 0; f < upperFloors; f++) {
    const y0 = top + f * floorH;
    if (style === 'office') {
      const wx = margin - 4;
      const ww = usable + 8;
      const wh = Math.min(floorH * 0.56, 44);
      const wy = y0 + (floorH - wh) / 2;
      ctx.fillStyle = trim;
      roundRect(ctx, wx - 4, wy - 4, ww + 8, wh + 8, 5);
      ctx.fill();
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#a9e1ff');
      g.addColorStop(0.5, '#69b9ea');
      g.addColorStop(1, '#3f8ac9');
      ctx.fillStyle = g;
      roundRect(ctx, wx, wy, ww, wh, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh * 0.55);
      ctx.lineTo(wx + ww * 0.36, wy);
      ctx.lineTo(wx + ww * 0.52, wy);
      ctx.lineTo(wx, wy + wh * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      for (let c = 1; c < cols + 2; c++) {
        const x = wx + (ww / (cols + 1)) * c;
        ctx.beginPath();
        ctx.moveTo(x, wy);
        ctx.lineTo(x, wy + wh);
        ctx.stroke();
      }
      if (rng() > 0.55) {
        ctx.fillStyle = 'rgba(255, 232, 160, 0.5)';
        const c = Math.floor(rng() * (cols + 1));
        ctx.fillRect(wx + (ww / (cols + 1)) * c + 3, wy + 2, ww / (cols + 1) - 6, wh - 4);
      }
      continue;
    }
    for (let c = 0; c < cols; c++) {
      const cx = margin + cellW * (c + 0.5);
      const ww = Math.min(40, cellW * 0.56);
      const wh = Math.min(floorH * 0.56, 58);
      const wx = cx - ww / 2;
      const wy = y0 + (floorH - wh) * 0.52;
      const lit = rng() > 0.84;
      drawWindow(ctx, wx, wy, ww, wh, { trim, lit, style, rng });
      if (style === 'apartment' && (f + c) % 2 === 0 && floorH > 34) {
        // Balcony rail
        ctx.fillStyle = shade(wall, -0.16);
        roundRect(ctx, wx - 11, wy + wh + 6, ww + 22, 5, 2);
        ctx.fill();
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= 5; i++) {
          const bx = wx - 9 + ((ww + 18) / 5) * i;
          ctx.moveTo(bx, wy + wh + 6);
          ctx.lineTo(bx, wy + wh - 11);
        }
        ctx.moveTo(wx - 11, wy + wh - 9);
        ctx.lineTo(wx + ww + 11, wy + wh - 9);
        ctx.stroke();
      }
      if ((style === 'shop' || style === 'hotel') && floorH > 36 && (f * cols + c) % 3 === 1) {
        // Flower box
        ctx.fillStyle = shade(accent, -0.08);
        roundRect(ctx, wx - 2, wy + wh + 4, ww + 4, 8, 3);
        ctx.fill();
        const cols4 = ['#ff7b8a', '#ffd166', '#ff9f68', '#ffffff'];
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = cols4[(k + c) % 4];
          ctx.beginPath();
          ctx.arc(wx + 4 + ((ww - 8) / 3) * k, wy + wh + 3, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (style === 'hotel' && rng() > 0.72 && floorH > 36) {
        const cw = ww + 12;
        for (let s = 0; s < 5; s++) {
          ctx.fillStyle = s % 2 === 0 ? accent : '#fff7e8';
          ctx.fillRect(wx - 6 + (cw / 5) * s, wy - 9, cw / 5, 7);
        }
      }
    }
  }
}

function drawShopFront(ctx, W, H, spec, rng) {
  const { trim, accent, sign, signFg = '#ffffff' } = spec;
  // Sign board
  const sx = 15;
  const sy = 8;
  const sw = W - 30;
  const sh = 38;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  roundRect(ctx, sx + 2, sy + 3, sw, sh, 10);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, sx, sy, sw, sh, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, sx + 4, sy + 4, sw - 8, sh - 8, 7);
  ctx.stroke();
  let fontSize = 26;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  do {
    ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
    fontSize -= 1;
  } while (ctx.measureText(sign).width > sw - 22 && fontSize > 11);
  ctx.fillStyle = signFg;
  ctx.fillText(sign, W / 2, sy + sh / 2 + 2);

  // Striped awning painted band with scalloped edge
  const ay = sy + sh + 4;
  const ah = 16;
  ctx.save();
  roundRect(ctx, sx, ay, sw, ah + 9, 5);
  ctx.clip();
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? accent : '#fff8ea';
    ctx.fillRect(sx + (sw / stripes) * i, ay, sw / stripes + 1, ah);
  }
  ctx.fillStyle = accent;
  for (let i = 0; i < stripes; i += 2) {
    ctx.beginPath();
    ctx.arc(sx + (sw / stripes) * (i + 0.5), ay + ah, sw / stripes / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.restore();

  // Display window + door
  const wy = ay + ah + 8;
  const bottom = H - 9;
  const wh = bottom - wy;
  const winX = 16;
  const doorW = 54;
  const winW = 150;
  ctx.fillStyle = trim;
  roundRect(ctx, winX - 4, wy - 4, winW + 8, wh + 8, 6);
  ctx.fill();
  const g = ctx.createLinearGradient(winX, wy, winX + winW * 0.4, wy + wh);
  g.addColorStop(0, '#fff0bf');
  g.addColorStop(0.48, '#ffd98a');
  g.addColorStop(0.5, '#9edbf7');
  g.addColorStop(1, '#5aacea');
  ctx.fillStyle = g;
  roundRect(ctx, winX, wy, winW, wh, 3);
  ctx.fill();
  ctx.save();
  roundRect(ctx, winX, wy, winW, wh, 3);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.beginPath();
  ctx.moveTo(winX, wy + wh * 0.82);
  ctx.lineTo(winX + winW * 0.42, wy + 2);
  ctx.lineTo(winX + winW * 0.62, wy + 2);
  ctx.lineTo(winX, wy + wh);
  ctx.closePath();
  ctx.fill();
  // Shelf and goods
  ctx.fillStyle = 'rgba(120, 72, 40, 0.38)';
  ctx.fillRect(winX + 8, wy + wh - 22, winW - 16, 4);
  for (let i = 0; i < 4; i++) {
    const ix = winX + 14 + i * ((winW - 34) / 4);
    const ih = 10 + rng() * 10;
    ctx.fillStyle = ['#ff8c69', '#ffd166', '#7dd3fc', '#c4b5fd'][(i + Math.floor(rng() * 4)) % 4];
    roundRect(ctx, ix, wy + wh - 22 - ih, 13 + rng() * 5, ih, 2.5);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, wy);
  ctx.lineTo(winX + winW / 2, wy + wh);
  ctx.stroke();

  // Door
  const dx = winX + winW + 14;
  ctx.fillStyle = shade(accent, -0.08);
  roundRect(ctx, dx - 3, wy - 3, doorW + 6, bottom - wy + 3, 5);
  ctx.fill();
  ctx.fillStyle = trim;
  roundRect(ctx, dx + 4, wy + 4, doorW - 8, bottom - wy - 4, 3);
  ctx.fill();
  const dg = ctx.createLinearGradient(dx, wy, dx + doorW, bottom);
  dg.addColorStop(0, '#c7ecff');
  dg.addColorStop(1, '#63afe2');
  ctx.fillStyle = dg;
  roundRect(ctx, dx + 8, wy + 8, doorW - 16, bottom - wy - 16, 2.5);
  ctx.fill();
  ctx.fillStyle = '#f8d477';
  ctx.beginPath();
  ctx.arc(dx + doorW - 14, wy + (bottom - wy) * 0.56, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Base plinth
  ctx.fillStyle = shade(spec.wall, -0.25);
  ctx.fillRect(0, H - 8, W, 8);
}

function drawLobbyFront(ctx, W, H, spec, rng) {
  const { trim, accent, style } = spec;
  // Canopy fascia
  const fy = 12;
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  roundRect(ctx, 16, fy + 3, W - 32, 18, 6);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, 14, fy, W - 28, 18, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 10; i++) ctx.fillRect(24 + i * ((W - 52) / 9), fy + 5, 9, 8);

  const wy = fy + 26;
  const bottom = H - 8;
  const wh = bottom - wy;
  // Left window, door, right window
  const bays = [
    [18, 72],
    [96, 56],
    [158, 80],
  ];
  bays.forEach(([bx, bw], i) => {
    ctx.fillStyle = trim;
    roundRect(ctx, bx - 3, wy - 3, bw + 6, wh + 6, 6);
    ctx.fill();
    const g = ctx.createLinearGradient(bx, wy, bx + bw, bottom);
    if (i === 1) {
      g.addColorStop(0, '#d3f1ff');
      g.addColorStop(0.5, '#88d0f5');
      g.addColorStop(1, '#4c9fdc');
    } else {
      g.addColorStop(0, '#fff2c9');
      g.addColorStop(1, '#ffd480');
    }
    ctx.fillStyle = g;
    roundRect(ctx, bx, wy, bw, wh + 1, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(bx, wy + wh * 0.7);
    ctx.lineTo(bx + bw * 0.55, wy);
    ctx.lineTo(bx + bw * 0.78, wy);
    ctx.lineTo(bx, wy + wh);
    ctx.closePath();
    ctx.fill();
    if (i === 1) {
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, wy);
      ctx.lineTo(bx + bw / 2, bottom);
      ctx.stroke();
      ctx.fillStyle = '#f8d477';
      ctx.beginPath();
      ctx.arc(bx + bw / 2 - 6, wy + wh * 0.55, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx + bw / 2 + 6, wy + wh * 0.55, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, wy);
      ctx.lineTo(bx + bw / 2, bottom);
      ctx.stroke();
      // Potted plant silhouette in lobby window
      if (rng() > 0.3) {
        ctx.fillStyle = 'rgba(46,125,80,0.55)';
        ctx.beginPath();
        ctx.arc(bx + bw * 0.3, wy + wh * 0.52, bw * 0.14, 0, Math.PI * 2);
        ctx.arc(bx + bw * 0.42, wy + wh * 0.42, bw * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(180,110,70,0.65)';
        ctx.fillRect(bx + bw * 0.26, wy + wh * 0.62, bw * 0.2, wh * 0.26);
      }
    }
  });
  if (style === 'hotel') {
    ctx.fillStyle = accent;
    roundRect(ctx, 100, bottom - 12, 48, 12, 4);
    ctx.fill();
  }
  ctx.fillStyle = shade(spec.wall, -0.25);
  ctx.fillRect(0, H - 8, W, 8);
}

function drawSideBase(ctx, W, H, spec, rng) {
  const { trim, accent } = spec;
  const wy = 16;
  const bottom = H - 8;
  const wh = bottom - wy;
  // Door/window bays on the side wall
  for (const [bx, bw] of [[20, 64], [100, 64], [180, 56]]) {
    ctx.fillStyle = trim;
    roundRect(ctx, bx - 3, wy - 3, bw + 6, wh + 6, 6);
    ctx.fill();
    if (bx === 180) {
      ctx.fillStyle = accent;
      roundRect(ctx, bx, wy, bw, wh, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      roundRect(ctx, bx + 8, wy + 10, bw - 16, 6, 2);
      ctx.fill();
      roundRect(ctx, bx + 8, wy + 22, bw - 24, 6, 2);
      ctx.fill();
      roundRect(ctx, bx + 8, wy + 34, bw - 14, 6, 2);
      ctx.fill();
    } else {
      const g = ctx.createLinearGradient(bx, wy, bx + bw, bottom);
      g.addColorStop(0, '#c7ecff');
      g.addColorStop(0.5, '#7cc9f3');
      g.addColorStop(1, '#4c9fdc');
      ctx.fillStyle = g;
      roundRect(ctx, bx, wy, bw, wh, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(bx, wy + wh * 0.75);
      ctx.lineTo(bx + bw * 0.5, wy);
      ctx.lineTo(bx + bw * 0.74, wy);
      ctx.lineTo(bx, wy + wh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, wy);
      ctx.lineTo(bx + bw / 2, bottom);
      ctx.stroke();
    }
  }
  ctx.fillStyle = shade(spec.wall, -0.25);
  ctx.fillRect(0, H - 8, W, 8);
}

/**
 * Build front + side facade textures for a cartoon building.
 * @param {object} spec {wall, trim, accent, style, floors, cols, sign, seed, shop}
 */
export function makeFacadeTextures(spec) {
  const W = 256;
  const H = 384;
  const rng = mulberry32(spec.seed || 1);
  const { wall, trim, shop = true } = spec;
  const groundH = shop ? H * 0.4 : H * 0.28;
  const roofBand = 14;
  const top = roofBand;

  // ---------- Front ----------
  const front = makeCanvas(W, H);
  {
    const { ctx } = front;
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    addGrain(ctx, W, H, rng, 260, 0.06, '#ffffff', '#4b3a2a');
    ctx.fillStyle = shade(wall, 0.16);
    ctx.fillRect(0, 0, W, roofBand);
    ctx.fillStyle = shade(wall, -0.12);
    ctx.fillRect(0, roofBand - 3, W, 3);
    ctx.fillStyle = shade(wall, 0.22);
    ctx.fillRect(0, 0, 7, H);
    ctx.fillRect(W - 7, 0, 7, H);
    // Upper floors
    drawUpperFacade(ctx, W, H, top + 8, H - groundH - top - 16, spec, rng);
    // Ground floor
    ctx.save();
    ctx.translate(0, H - groundH);
    ctx.fillStyle = shade(wall, 0.06);
    ctx.fillRect(0, 0, W, groundH);
    if (shop) drawShopFront(ctx, W, groundH, spec, rng);
    else drawLobbyFront(ctx, W, groundH, spec, rng);
    ctx.restore();
    ctx.fillStyle = shade(trim, -0.05);
    ctx.fillRect(0, H - groundH - 5, W, 7);
  }

  // ---------- Side ----------
  const side = makeCanvas(W, H);
  {
    const { ctx } = side;
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    addGrain(ctx, W, H, rng, 260, 0.06, '#ffffff', '#4b3a2a');
    ctx.fillStyle = shade(wall, 0.16);
    ctx.fillRect(0, 0, W, roofBand);
    ctx.fillStyle = shade(wall, -0.12);
    ctx.fillRect(0, roofBand - 3, W, 3);
    ctx.fillStyle = shade(wall, 0.22);
    ctx.fillRect(0, 0, 7, H);
    ctx.fillRect(W - 7, 0, 7, H);
    const sideCols = Math.max(2, (spec.cols || 4) - 1);
    drawUpperFacade(ctx, W, H, top + 8, H - groundH - top - 8, { ...spec, cols: sideCols }, rng);
    ctx.save();
    ctx.translate(0, H - groundH);
    ctx.fillStyle = shade(wall, 0.02);
    ctx.fillRect(0, 0, W, groundH);
    drawSideBase(ctx, W, groundH, spec, rng);
    ctx.restore();
    ctx.fillStyle = shade(trim, -0.05);
    ctx.fillRect(0, H - groundH - 5, W, 7);
  }

  return {
    front: toTexture(front.canvas),
    side: toTexture(side.canvas),
  };
}

/* ------------------------------------------------------------------ */
/* Signs, sprites, small utility textures                               */
/* ------------------------------------------------------------------ */

export function makeRoundedSignTexture({ text, bg = '#ff6b57', fg = '#ffffff', sub = '', border = '#ffffff', w = 256, h = 128 }) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = bg;
  roundRect(ctx, 4, 4, w - 8, h - 8, h * 0.18);
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(4, h * 0.05);
    roundRect(ctx, 10, 10, w - 20, h - 20, h * 0.14);
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = Math.floor(h * (sub ? 0.36 : 0.46));
  do {
    ctx.font = `900 ${fs}px ${FONT_STACK}`;
    fs -= 2;
  } while (ctx.measureText(text).width > w - 36 && fs > 12);
  ctx.fillText(text, w / 2, sub ? h * 0.42 : h * 0.52);
  if (sub) {
    ctx.font = `800 ${Math.floor(h * 0.14)}px ${FONT_STACK}`;
    ctx.globalAlpha = 0.9;
    ctx.fillText(sub, w / 2, h * 0.72);
  }
  return toTexture(canvas);
}

export function makeGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const { canvas, ctx } = makeCanvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return toTexture(canvas, { srgb: false });
}

export function makeStripeTexture(c1 = '#ff6b57', c2 = '#fff8ea', stripes = 8) {
  const { canvas, ctx } = makeCanvas(128, 64);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, 128, 64);
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillStyle = c1;
    ctx.fillRect((128 / stripes) * i, 0, 128 / stripes, 64);
  }
  return toTexture(canvas, { repeat: [1, 1] });
}

export function makeCheckerTexture(c1 = '#1f2937', c2 = '#fde047', cells = 8) {
  const { canvas, ctx } = makeCanvas(128, 128);
  const s = 128 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return toTexture(canvas, { repeat: [1, 1] });
}

/** ASCII-ish icon drawn on canvas for traffic signs. */
export function makeTrafficSignTexture(kind) {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  if (kind === 'roundabout') {
    ctx.fillStyle = '#1d6fd6';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.stroke();
    // three curved arrows
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a0 = (i * Math.PI * 2) / 3 - 0.55;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 25, a0, a0 + 1.05);
      ctx.stroke();
      const ae = a0 + 1.05;
      const ax = 64 + Math.cos(ae) * 25;
      const ay = 64 + Math.sin(ae) * 25;
      const tx = -Math.sin(ae);
      const ty = Math.cos(ae);
      const nx = Math.cos(ae);
      const ny = Math.sin(ae);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(ax + tx * 10, ay + ty * 10);
      ctx.lineTo(ax - tx * 4 + nx * 10, ay - ty * 4 + ny * 10);
      ctx.lineTo(ax - tx * 4 - nx * 10, ay - ty * 4 - ny * 10);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'yield') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(64, 118);
    ctx.lineTo(8, 14);
    ctx.lineTo(120, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e53935';
    ctx.beginPath();
    ctx.moveTo(64, 100);
    ctx.lineTo(24, 22);
    ctx.lineTo(104, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 22px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('让', 64, 50);
  } else if (kind === 'crossing') {
    ctx.fillStyle = '#1d6fd6';
    roundRect(ctx, 8, 8, 112, 112, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, 14, 14, 100, 100, 12);
    ctx.fill();
    // walking figure
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(64, 38, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1f2937';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64, 50);
    ctx.lineTo(60, 76);
    ctx.lineTo(46, 98);
    ctx.moveTo(60, 76);
    ctx.lineTo(78, 96);
    ctx.moveTo(63, 58);
    ctx.lineTo(46, 68);
    ctx.moveTo(63, 58);
    ctx.lineTo(82, 66);
    ctx.stroke();
    // stripes
    ctx.fillStyle = '#1f2937';
    for (let i = 0; i < 5; i++) ctx.fillRect(24 + i * 18, 104, 10, 6);
  } else if (kind === 'speed') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e53935';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(64, 64, 51, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.font = `900 52px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('30', 64, 68);
  } else if (kind === 'parking') {
    ctx.fillStyle = '#1d6fd6';
    roundRect(ctx, 8, 8, 112, 112, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 86px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 64, 70);
  }
  return toTexture(canvas);
}

/** Directional green road sign. */
export function makeDirectionSignTexture(lines) {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = '#1e8e5a';
  roundRect(ctx, 4, 4, 504, 152, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  roundRect(ctx, 13, 13, 486, 134, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = lines.length === 1 ? 82 : 52 + i * 54;
    ctx.font = `900 44px ${FONT_STACK}`;
    ctx.fillText(line, 42, y);
  });
  // Arrow on the right
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(410, 82);
  ctx.lineTo(470, 82);
  ctx.moveTo(444, 54);
  ctx.lineTo(472, 82);
  ctx.lineTo(444, 110);
  ctx.stroke();
  return toTexture(canvas);
}

/** Neon sign texture: dark panel with a glowing coloured tube outline and glowing text. */
export function makeNeonTexture({ text, sub = '', color = '#ff5ad1', bg = '#160b22', w = 512, h = 160 }) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  // dark backing panel
  ctx.fillStyle = bg;
  roundRect(ctx, 8, 8, w - 16, h - 16, h * 0.2);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, 16, 16, w - 32, h - 32, h * 0.16);
  ctx.fill();
  ctx.globalAlpha = 1;
  // glowing tube border
  ctx.shadowColor = color;
  ctx.shadowBlur = 26;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(5, h * 0.045);
  roundRect(ctx, 14, 14, w - 28, h - 28, h * 0.17);
  ctx.stroke();
  ctx.stroke();
  // text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = color;
  ctx.shadowBlur = 30;
  let fs = Math.floor(h * (sub ? 0.42 : 0.52));
  do {
    ctx.font = `900 ${fs}px ${FONT_STACK}`;
    fs -= 2;
  } while (ctx.measureText(text).width > w - 70 && fs > 14);
  ctx.fillText(text, w / 2, sub ? h * 0.4 : h * 0.52);
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, sub ? h * 0.4 : h * 0.52);
  if (sub) {
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.font = `800 ${Math.floor(h * 0.16)}px ${FONT_STACK}`;
    ctx.fillText(sub, w / 2, h * 0.72);
  }
  ctx.shadowBlur = 0;
  return toTexture(canvas);
}
