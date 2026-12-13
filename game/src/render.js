// Ashen Banner - all drawing. One 1280x800 canvas: the battlefield,
// unit figures with a distinct silhouette per class, movement and range
// overlays that never hide the board, the initiative turn-order strip,
// the side panel with unit cards and damage forecasts, and the title,
// briefing, help and victory screens. No image files: every tree, roof
// and sword is drawn from shapes, so the game loads offline instantly.

import { CLASSES, TERRAIN, TILE, BOARD_X, BOARD_Y, GRID_W, GRID_H, STATUS, DIFFICULTY } from './config.js';
import { statsOf } from './engine.js';

export const tileCX = (x) => BOARD_X + x * TILE + TILE / 2;
export const tileCY = (y) => BOARD_Y + y * TILE + TILE / 2;

function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lh = size * 1.35, weight = '500') {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color, 'left', weight);
      line = ''; yy += lh;
    }
    line += w + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, 'left', weight);
  return yy + lh;
}

// A button that draws itself and registers its click rectangle.
export function button(G, ctx, x, y, w, h, label, action, opts = {}) {
  const hot = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const dis = opts.disabled;
  ctx.save();
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = dis ? '#3a3f4a' : opts.primary ? (hot ? '#c75b39' : '#a84a2e')
    : hot ? '#4b5872' : '#39445c';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#f0b27a' : '#7d8aa5';
  ctx.lineWidth = hot && !dis ? 2 : 1;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16, dis ? '#8a90a0' : '#f5efe2', 'center', '700');
  ctx.restore();
  if (!dis) G.buttons.push({ x, y, w, h, action });
  return hot;
}

// ---------- terrain ----------

function drawTile(ctx, ch, x, y, t) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const r1 = hash(x, y, 1), r2 = hash(x, y, 2), r3 = hash(x, y, 3);
  const base = {
    '.': (x + y) % 2 ? '#5d7d43' : '#648549', '=': '#9a8258', 'F': '#49683a',
    'H': '#7d8a4e', 'R': '#6e6a5e', 'V': '#7a7a4c', '~': '#2e5f7a', 'B': '#8a6f4d',
    'M': '#5a5560', 'W': '#4c4653', 'S': '#8a7a63',
  }[ch] || '#5d7d43';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = `rgba(0,0,0,${0.04 + r1 * 0.06})`;
  ctx.fillRect(px, py + TILE - 8, TILE, 8);

  if (ch === '.' || ch === 'F' || ch === 'H' || ch === 'V') {
    ctx.strokeStyle = 'rgba(30,60,25,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 6 + hash(x, y, 10 + i) * (TILE - 12);
      const gy = py + 10 + hash(x, y, 20 + i) * (TILE - 16);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
    }
    if (r2 > 0.72) { // ember flowers
      ctx.fillStyle = '#e8a13c';
      ctx.beginPath(); ctx.arc(px + 12 + r3 * 34, py + 12 + r1 * 34, 2.4, 0, 7); ctx.fill();
    }
  }
  if (ch === '=') {
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + hash(x, y, 30 + i) * 44, py + 6 + hash(x, y, 40 + i) * 44, 7, 4);
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(190,230,250,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 13 + i * 17 + Math.sin(t / 600 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + TILE / 2, wy - 5, px + TILE - 6, wy);
      ctx.stroke();
    }
  }
  if (ch === 'B') {
    ctx.fillStyle = '#a07c52';
    ctx.fillRect(px, py + 6, TILE, TILE - 12);
    ctx.strokeStyle = 'rgba(60,40,20,0.6)'; ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(px + i * TILE / 5, py + 6); ctx.lineTo(px + i * TILE / 5, py + TILE - 6); ctx.stroke(); }
    ctx.fillStyle = '#6e5436';
    ctx.fillRect(px, py + 2, TILE, 5); ctx.fillRect(px, py + TILE - 7, TILE, 5);
  }
  if (ch === 'F') {
    for (const [ox, oy, s] of [[16, 34, 1], [38, 28, 1.25], [27, 44, 0.85]]) {
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(px + ox - 2.5 * s, py + oy - 4, 5 * s, 12 * s);
      ctx.fillStyle = '#2e5426';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 30 * s);
      ctx.lineTo(px + ox - 13 * s, py + oy); ctx.lineTo(px + ox + 13 * s, py + oy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a6b30';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 30 * s);
      ctx.lineTo(px + ox - 8 * s, py + oy - 8 * s); ctx.lineTo(px + ox + 8 * s, py + oy - 8 * s); ctx.closePath(); ctx.fill();
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = '#93a05c';
    ctx.beginPath(); ctx.ellipse(px + 29, py + 38, 24, 13, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#a8b46e';
    ctx.beginPath(); ctx.ellipse(px + 29, py + 30, 15, 9, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#6d7a44';
    ctx.beginPath(); ctx.moveTo(px + 29, py + 12); ctx.lineTo(px + 24, py + 22); ctx.lineTo(px + 34, py + 22); ctx.closePath(); ctx.fill();
  }
  if (ch === 'R') {
    ctx.fillStyle = '#8d8778';
    ctx.fillRect(px + 7, py + 20, 18, 30); ctx.fillRect(px + 33, py + 12, 15, 38);
    ctx.fillStyle = '#a39b89';
    ctx.fillRect(px + 7, py + 20, 18, 5); ctx.fillRect(px + 33, py + 12, 15, 5);
    ctx.fillStyle = '#4c483e';
    ctx.fillRect(px + 13, py + 32, 6, 10); ctx.fillRect(px + 38, py + 24, 5, 8);
    ctx.strokeStyle = 'rgba(40,38,30,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px + 7, py + 34); ctx.lineTo(px + 25, py + 34);
    ctx.moveTo(px + 33, py + 30); ctx.lineTo(px + 48, py + 30); ctx.stroke();
  }
  if (ch === 'V') {
    ctx.fillStyle = '#c9b18c'; ctx.fillRect(px + 12, py + 26, 34, 24);
    ctx.fillStyle = '#9c4a32';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 27); ctx.lineTo(px + 29, py + 10); ctx.lineTo(px + 50, py + 27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4230'; ctx.fillRect(px + 25, py + 36, 8, 14);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(px + 16, py + 32, 6, 6); ctx.fillRect(px + 37, py + 32, 6, 6);
  }
  if (ch === 'M') {
    ctx.fillStyle = '#6b6572';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 52); ctx.lineTo(px + 29, py + 6); ctx.lineTo(px + 54, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7e7787';
    ctx.beginPath(); ctx.moveTo(px + 29, py + 6); ctx.lineTo(px + 54, py + 52); ctx.lineTo(px + 29, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e4ee';
    ctx.beginPath(); ctx.moveTo(px + 29, py + 6); ctx.lineTo(px + 21, py + 20); ctx.lineTo(px + 26, py + 17);
    ctx.lineTo(px + 30, py + 21); ctx.lineTo(px + 34, py + 17); ctx.lineTo(px + 37, py + 20); ctx.closePath(); ctx.fill();
  }
  if (ch === 'W') {
    ctx.fillStyle = '#5d5666'; ctx.fillRect(px + 2, py + 8, TILE - 4, TILE - 14);
    ctx.fillStyle = '#6e6579';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 14, py + 2, 9, 10);
    ctx.strokeStyle = 'rgba(25,22,32,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px + 2, py + 26); ctx.lineTo(px + TILE - 2, py + 26);
    ctx.moveTo(px + 2, py + 40); ctx.lineTo(px + TILE - 2, py + 40); ctx.stroke();
  }
  if (ch === 'S') {
    ctx.fillStyle = 'rgba(60,50,38,0.35)';
    for (let i = 0; i < 6; i++) ctx.beginPath(),
      ctx.arc(px + 6 + hash(x, y, 50 + i) * 46, py + 6 + hash(x, y, 60 + i) * 46, 2.6, 0, 7), ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,22,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px + 14 + r1 * 20, py + 48); ctx.lineTo(px + 20 + r1 * 20, py + 34);
    ctx.lineTo(px + 14 + r1 * 20, py + 26); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,26,18,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------- unit figures ----------

// One figure, feet at (x, y), height about 46*scale. Foes face left.
export function drawFigure(ctx, cls, x, y, scale, side, t, opts = {}) {
  const c = CLASSES[cls];
  const flip = side === 'foe' ? -1 : 1;
  const bob = opts.still ? 0 : Math.sin(t / 420 + (opts.phase || 0)) * 1.6 * scale;
  const big = cls === 'brute' || cls === 'warlord' ? 1.16 : 1;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(flip * scale * big, scale * big);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.flash) ctx.globalCompositeOperation = 'lighter';

  // cloak / body
  ctx.fillStyle = opts.flash ? '#ffffff' : c.color;
  ctx.beginPath();
  ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-13, -24, -7, -32);
  ctx.lineTo(7, -32); ctx.quadraticCurveTo(13, -24, 11, 0);
  ctx.quadraticCurveTo(0, -4, -11, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = opts.flash ? '#ffffff' : c.trim;
  ctx.fillRect(-7, -32, 14, 4); // collar
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-2, -28, 4, 26); // belt shadow line
  // arms
  ctx.strokeStyle = opts.flash ? '#fff' : c.color;
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-7, -28); ctx.lineTo(-13, -16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, -28); ctx.lineTo(13, -18); ctx.stroke();
  // head
  const skin = cls === 'wraith' ? '#cfe0ea' : cls === 'brute' || cls === 'warlord' ? '#b98a68' : '#e8c39a';
  ctx.fillStyle = opts.flash ? '#fff' : skin;
  ctx.beginPath(); ctx.arc(0, -38, 7.5, 0, 7); ctx.fill();

  const dark = '#2b2430';
  if (!['rogue', 'wraith', 'brute', 'warlord'].includes(cls) && !opts.flash) {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(-2.8, -37.5, 1.15, 0, 7); ctx.arc(2.8, -37.5, 1.15, 0, 7); ctx.fill();
  }
  if (cls === 'knight') {
    ctx.fillStyle = '#b9c6d4';
    ctx.beginPath(); ctx.arc(0, -39, 8.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.4, -39, 16.8, 3);
    ctx.fillStyle = '#c7503c'; // plume
    ctx.beginPath(); ctx.moveTo(0, -47); ctx.quadraticCurveTo(-12, -50, -14, -40);
    ctx.quadraticCurveTo(-6, -42, 0, -43); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe9f2'; // shield
    rr(ctx, -19, -30, 13, 20, 4); ctx.fill();
    ctx.strokeStyle = '#7d94ad'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#c7503c';
    ctx.fillRect(-14.5, -27, 3, 14); ctx.fillRect(-18, -22, 10, 3);
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3; // sword
    ctx.beginPath(); ctx.moveTo(13, -18); ctx.lineTo(23, -34); ctx.stroke();
    ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(10, -21); ctx.lineTo(16, -15); ctx.stroke();
  }
  if (cls === 'archer' || cls === 'slinger') {
    ctx.fillStyle = cls === 'archer' ? '#2e6b45' : '#8c4d20'; // hood / headband
    ctx.beginPath(); ctx.arc(0, -39, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(0, -50); ctx.lineTo(8, -40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2.6; // bow
    ctx.beginPath(); ctx.arc(16, -24, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(20.5, -38); ctx.lineTo(20.5, -10); ctx.stroke();
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 1.8; // nocked arrow
    ctx.beginPath(); ctx.moveTo(6, -24); ctx.lineTo(24, -24); ctx.stroke();
  }
  if (cls === 'mage' || cls === 'hexer') {
    ctx.fillStyle = cls === 'mage' ? '#5e3791' : '#4a2440'; // tall hat
    ctx.beginPath(); ctx.moveTo(-10, -42); ctx.lineTo(3, -62); ctx.lineTo(9, -42); ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, -44, 24, 3.4);
    ctx.strokeStyle = '#6e5436'; ctx.lineWidth = 3; // staff
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(17, -44); ctx.stroke();
    const glow = 0.65 + Math.sin(t / 260) * 0.35;
    ctx.fillStyle = cls === 'mage' ? `rgba(255,150,60,${glow})` : `rgba(190,90,200,${glow})`;
    ctx.beginPath(); ctx.arc(17.5, -47, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff2d8';
    ctx.beginPath(); ctx.arc(17.5, -47, 2, 0, 7); ctx.fill();
  }
  if (cls === 'cleric') {
    ctx.fillStyle = '#f3e9cf'; // veil
    ctx.beginPath(); ctx.arc(0, -38, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9, -38, 3.4, 12); ctx.fillRect(5.6, -38, 3.4, 12);
    ctx.strokeStyle = '#d8a93c'; ctx.lineWidth = 2.4; // circlet
    ctx.beginPath(); ctx.arc(0, -40, 7.8, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3; // mace staff
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(16, -40); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(14.6, -48, 3, 11); ctx.fillRect(11.4, -45, 9.4, 3);
  }
  if (cls === 'rogue') {
    ctx.fillStyle = '#333c4a'; // hood
    ctx.beginPath(); ctx.arc(0, -39, 8.8, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillRect(-8, -40, 16, 4.4); // mask band
    ctx.fillStyle = '#cfe8e2';
    ctx.fillRect(-5, -38.6, 3, 1.8); ctx.fillRect(2, -38.6, 3, 1.8); // eyes
    ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = 2.6; // twin daggers
    ctx.beginPath(); ctx.moveTo(13, -18); ctx.lineTo(21, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-13, -16); ctx.lineTo(-20, -24); ctx.stroke();
  }
  if (cls === 'brute') {
    ctx.strokeStyle = '#e6d9c4'; ctx.lineWidth = 3.4; // horns
    ctx.beginPath(); ctx.moveTo(-7, -43); ctx.quadraticCurveTo(-15, -48, -14, -54); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -43); ctx.quadraticCurveTo(15, -48, 14, -54); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fillRect(-5, -39, 3, 2.2); ctx.fillRect(2, -39, 3, 2.2); // glare
    ctx.strokeStyle = '#6e5436'; ctx.lineWidth = 3.4; // axe haft
    ctx.beginPath(); ctx.moveTo(13, -10); ctx.lineTo(20, -38); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath(); ctx.moveTo(20, -44); ctx.quadraticCurveTo(32, -36, 26, -24);
    ctx.quadraticCurveTo(20, -30, 18, -36); ctx.closePath(); ctx.fill();
  }
  if (cls === 'wraith') {
    ctx.globalAlpha *= 0.88;
    ctx.fillStyle = 'rgba(190,215,230,0.9)'; // shroud
    ctx.beginPath(); ctx.arc(0, -39, 9.4, Math.PI, 0);
    ctx.lineTo(9.4, -30); ctx.lineTo(-9.4, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#16222e'; // hollow eyes
    ctx.beginPath(); ctx.arc(-3.4, -38, 2, 0, 7); ctx.arc(3.4, -38, 2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a9c6d6'; ctx.lineWidth = 2.6; // chill blade
    ctx.beginPath(); ctx.moveTo(13, -18); ctx.lineTo(22, -32); ctx.stroke();
  }
  if (cls === 'warlord') {
    ctx.fillStyle = '#5e1f28'; // cape
    ctx.beginPath(); ctx.moveTo(-8, -34); ctx.lineTo(-20, 2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0aa4e'; // crown
    ctx.beginPath();
    ctx.moveTo(-8, -44); ctx.lineTo(-8, -52); ctx.lineTo(-4, -46); ctx.lineTo(0, -54);
    ctx.lineTo(4, -46); ctx.lineTo(8, -52); ctx.lineTo(8, -44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-5, -39, 3, 2.2); ctx.fillRect(2, -39, 3, 2.2);
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 4; // Bannerbreaker
    ctx.beginPath(); ctx.moveTo(13, -16); ctx.lineTo(26, -40); ctx.stroke();
    ctx.fillStyle = '#c7503c';
    ctx.beginPath(); ctx.arc(0, -24, 3.4, 0, 7); ctx.fill(); // ember sigil
  }
  ctx.restore();
}

function drawUnitOnBoard(G, ctx, u, t) {
  const px = u.px !== undefined ? u.px : tileCX(u.x);
  const py = u.py !== undefined ? u.py : tileCY(u.y);
  const isActive = G.active === u && G.screen === 'battle';
  const done = G.queueDone && G.queueDone.has(u);
  // shadow and team ring
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(px, py + 21, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#6db3f2' : '#f2795c';
  ctx.lineWidth = isActive ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(px, py + 21, 19, 7.5, 0, 0, 7); ctx.stroke();
  if (isActive) {
    const bounce = Math.sin(t / 240) * 4;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 62 + bounce); ctx.lineTo(px + 8, py - 62 + bounce);
    ctx.lineTo(px, py - 50 + bounce); ctx.closePath(); ctx.fill();
  }
  drawFigure(ctx, u.cls, px, py + 22, 0.92, u.side, t,
    { phase: u.id * 1.7, alpha: done ? 0.62 : 1, flash: u.flashUntil > t });
  // HP bar with numbers, readable at a glance
  const w = 42, frac = Math.max(0, u.hp / u.maxHp);
  rr(ctx, px - w / 2, py + 26, w, 9, 3);
  ctx.fillStyle = 'rgba(18,20,26,0.82)'; ctx.fill();
  rr(ctx, px - w / 2 + 1, py + 27, (w - 2) * frac, 7, 3);
  ctx.fillStyle = frac > 0.5 ? '#63c74d' : frac > 0.25 ? '#e8b13c' : '#e05252';
  ctx.fill();
  text(ctx, `${u.hp}`, px, py + 30.5, 9.5, '#ffffff', 'center', '800');
  // status dots
  let sx = px - 14;
  for (const id of Object.keys(STATUS)) {
    if (u.status[id] > 0) {
      ctx.fillStyle = STATUS[id].color;
      ctx.beginPath(); ctx.arc(sx, py - 44, 4.4, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      sx += 11;
    }
  }
  if (u.level > 1) text(ctx, 'Lv' + u.level, px + 17, py - 40, 10, '#ffd98a', 'left', '800');
}

// ---------- screens ----------

function backdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#1d2333'); g.addColorStop(0.55, '#2a2f42'); g.addColorStop(1, '#171b28');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  // drifting embers
  for (let i = 0; i < 42; i++) {
    const ex = (hash(i, 7) * 1280 + t / 90 * (0.4 + hash(i, 8))) % 1280;
    const ey = 800 - ((hash(i, 9) * 800 + t / 55 * (0.5 + hash(i, 10))) % 800);
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 11) * 70)},60,${0.25 + hash(i, 12) * 0.5})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash(i, 13) * 2, 0, 7); ctx.fill();
  }
}

function panel(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(24,28,40,0.92)'; ctx.fill();
  ctx.strokeStyle = '#55627f'; ctx.lineWidth = 1.4; ctx.stroke();
}

export function drawTitle(G, ctx, t) {
  backdrop(ctx, t);
  // distant peaks and the vale
  ctx.fillStyle = '#232a3e';
  ctx.beginPath(); ctx.moveTo(0, 470);
  for (let i = 0; i <= 8; i++) ctx.lineTo(i * 160, 470 - (i % 2 ? 150 : 60) - hash(i, 3) * 50);
  ctx.lineTo(1280, 470); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e3a2e';
  ctx.fillRect(0, 470, 1280, 330);
  ctx.fillStyle = '#37492f';
  ctx.beginPath(); ctx.ellipse(640, 820, 900, 300, 0, Math.PI, 0); ctx.fill();
  // the banner pole
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(1085, 470); ctx.lineTo(1085, 120); ctx.stroke();
  const wave = Math.sin(t / 380) * 7;
  ctx.fillStyle = '#a84a2e';
  ctx.beginPath(); ctx.moveTo(1085, 128);
  ctx.quadraticCurveTo(1150, 118 + wave, 1215, 140 + wave);
  ctx.quadraticCurveTo(1150, 168 + wave, 1085, 186); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(1132, 152 + wave * 0.6, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#a84a2e';
  ctx.beginPath(); ctx.arc(1132, 152 + wave * 0.6, 7, 0, 7); ctx.fill();

  text(ctx, 'ASHEN BANNER', 640, 92, 76, '#f5e9cf', 'center', '800');
  text(ctx, 'Tactics of the Ember Vale', 640, 140, 27, '#e8b13c', 'center', '600');
  text(ctx, 'Five heroes. Four battles. One warlord who burned the Vale.', 640, 176, 17, '#c8d2e4', 'center', '500');

  // hero lineup
  const lineup = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
  const names = ['Ser Branna', 'Tovin', 'Isolde', 'Mother Sera', 'Nix'];
  lineup.forEach((cls, i) => {
    const hx = 330 + i * 155;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(hx, 472, 44, 11, 0, 0, 7); ctx.fill();
    drawFigure(ctx, cls, hx, 470, 2.5, 'hero', t, { phase: i * 1.3 });
    text(ctx, names[i], hx, 492, 15, '#e9e2cf', 'center', '700');
    text(ctx, CLASSES[cls].title, hx, 512, 12.5, '#9fb2cc', 'center', '500');
  });

  // mission cards
  G.missions.forEach((m, i) => {
    const x = 70 + i * 295, y = 548, w = 275, h = 118;
    const unlocked = i <= G.unlocked;
    panel(ctx, x, y, w, h);
    if (!unlocked) ctx.fillStyle = 'rgba(10,12,18,0.55)', rr(ctx, x, y, w, h, 12), ctx.fill();
    text(ctx, m.title, x + 16, y + 24, 16.5, unlocked ? '#f5e9cf' : '#7d8698', 'left', '800');
    wrap(ctx, m.objective, x + 16, y + 48, w - 32, 13.5, unlocked ? '#b9c6da' : '#6d7688', 18);
    const stars = G.stars[m.id] || 0;
    for (let s = 0; s < 3; s++) {
      text(ctx, s < stars ? '★' : '☆', x + 22 + s * 24, y + h - 20, 19,
        s < stars ? '#ffd166' : '#5a6478', 'center', '800');
    }
    text(ctx, unlocked ? (stars ? 'Cleared' : 'Ready') : 'Locked', x + w - 16, y + h - 20, 13,
      unlocked ? '#8fd07a' : '#7d8698', 'right', '700');
    if (unlocked) G.buttons.push({ x, y, w, h, action: 'mission:' + i });
  });

  // difficulty + help row
  text(ctx, 'Difficulty:', 70, 712, 16, '#c8d2e4', 'left', '700');
  Object.entries(DIFFICULTY).forEach(([id, d], i) => {
    const x = 180 + i * 150;
    button(G, ctx, x, 692, 138, 40, d.label, 'difficulty:' + id,
      { primary: G.difficulty === id, size: 15 });
  });
  text(ctx, DIFFICULTY[G.difficulty].blurb, 650, 712, 14.5, '#9fb2cc', 'left', '500');
  button(G, ctx, 1030, 692, 180, 40, 'How to play (H)', 'help', { size: 15 });
  text(ctx, 'Mouse or keyboard. No network, no downloads: the whole campaign is in these files.',
    640, 762, 13.5, '#7d8aa5', 'center', '500');
}

export function drawBrief(G, ctx, t) {
  backdrop(ctx, t);
  const m = G.mission;
  panel(ctx, 240, 90, 800, 620);
  text(ctx, m.title, 640, 140, 36, '#f5e9cf', 'center', '800');
  text(ctx, m.place + '  ·  ' + DIFFICULTY[G.difficulty].label, 640, 178, 17, '#e8b13c', 'center', '600');
  let y = wrap(ctx, m.intro, 310, 228, 660, 18, '#d8e0ee', 27);
  y += 12;
  text(ctx, 'Objective', 310, y, 16, '#e8b13c', 'left', '800'); y += 28;
  y = wrap(ctx, m.objective, 310, y, 660, 17, '#f0e8d5', 25);
  y += 14;
  text(ctx, 'The enemy', 310, y, 16, '#e8b13c', 'left', '800'); y += 16;
  const counts = {};
  for (const e of m.enemies) counts[e.cls] = (counts[e.cls] || 0) + 1;
  let ex = 330;
  for (const [cls, n] of Object.entries(counts)) {
    drawFigure(ctx, cls, ex, y + 62, 1.15, 'foe', t, { still: true });
    text(ctx, CLASSES[cls].title + ' x' + n, ex, y + 82, 13.5, '#e9c9bd', 'center', '700');
    ex += 128;
  }
  y += 116;
  y = wrap(ctx, m.tip, 310, y, 660, 15.5, '#9fc5e8', 23);
  button(G, ctx, 440, 622, 190, 52, 'Begin battle', 'begin', { primary: true, size: 18 });
  button(G, ctx, 655, 622, 150, 52, 'Back', 'title', { size: 16 });
}

export function drawHelp(G, ctx, t) {
  backdrop(ctx, t);
  panel(ctx, 150, 60, 980, 680);
  text(ctx, 'How to play', 640, 104, 36, '#f5e9cf', 'center', '800');
  const cols = [
    ['The turn order', [
      'Units act one at a time, fastest first. The strip at the top shows whose turn is next: blue rings are your heroes, red rings the Horde.',
      'On a hero turn: click a blue tile to move, then attack, use the class ability, or Wait. You may also attack without moving.',
      'Hover any enemy to read the forecast: damage, hit chance, crit, and whether they will counter. Nothing is hidden.',
    ]],
    ['Ground wins battles', [
      'Thornwood: +1 DEF, attackers -20% hit. Ruined fort: +3 DEF and heals. Village heals more. Hills give +10% hit and +1 range to bows and spells. Rivers block; bridges cross.',
      'Flank an enemy (an ally already beside them) for +2 damage and +10% hit. Nix gets +4. Mages and hexers ignore half of DEF.',
      'Fireball blasts 3x3 and sets survivors burning. Venom poisons. Pinning Volley cuts movement. Shield Wall braces Branna. Mend heals 12.',
    ]],
    ['Controls', [
      'Mouse: click tiles, enemies and buttons. Right-click or Esc cancels a move.',
      'Keyboard: arrows move the cursor, Enter selects and confirms, Tab jumps to the active hero, A attack, Q ability, E or Space wait, H help, M mute.',
      'Win by routing the Horde, or by felling Vex Morath in the keep. If every hero falls, the banner falls. Heroes level up between missions.',
    ]],
  ];
  cols.forEach(([head, paras], i) => {
    const x = 195 + i * 320;
    text(ctx, head, x, 156, 19, '#e8b13c', 'left', '800');
    let y = 190;
    for (const p of paras) y = wrap(ctx, p, x, y, 292, 14.5, '#d8e0ee', 21) + 12;
  });
  button(G, ctx, 545, 668, 190, 48, 'Back to battle', 'closehelp', { primary: true, size: 16 });
}

function drawTopBar(G, ctx, t) {
  ctx.fillStyle = 'rgba(20,24,36,0.96)';
  ctx.fillRect(0, 0, 1280, 62);
  ctx.strokeStyle = '#55627f'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(1280, 62); ctx.stroke();
  text(ctx, 'ASHEN BANNER', 20, 22, 17, '#f5e9cf', 'left', '800');
  text(ctx, G.mission.title.replace(/^Mission \d: /, ''), 20, 45, 13.5, '#9fb2cc', 'left', '600');
  text(ctx, 'Round ' + G.round, 252, 32, 19, '#ffd166', 'center', '800');
  // initiative strip: the turn order, readable at a glance
  text(ctx, 'Turn order: fastest acts first', 330, 11, 11, '#7d8aa5', 'left', '700');
  G.queue.forEach((u, i) => {
    const x = 330 + i * 62, y = 42;
    const done = G.queueDone.has(u);
    const active = G.active === u;
    ctx.save();
    if (done || u.hp <= 0) ctx.globalAlpha = 0.38;
    rr(ctx, x - 26, y - 19, 52, 38, 8);
    ctx.fillStyle = active ? '#5a4a26' : '#262d40'; ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : u.side === 'hero' ? '#6db3f2' : '#f2795c';
    ctx.lineWidth = active ? 2.6 : 1.6; ctx.stroke();
    drawFigure(ctx, u.cls, x, y + 16, 0.58, u.side, t, { still: true });
    ctx.restore();
    if (u.hp <= 0) text(ctx, '✕', x, y, 22, '#e05252', 'center', '800');
    else text(ctx, u.hp + '', x + 17, y - 13, 11, '#cfe3c0', 'center', '800');
  });
  const foesLeft = G.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  text(ctx, 'Foes left: ' + foesLeft, 1258, 22, 15, '#f2a08c', 'right', '800');
  text(ctx, DIFFICULTY[G.difficulty].label + (G.muted ? '  ·  muted (M)' : '  ·  M mute'),
    1258, 45, 12.5, '#7d8aa5', 'right', '600');
}

function drawOverlays(G, ctx, t) {
  if (G.screen !== 'battle' || G.animating) return;
  const active = G.active;
  if (!active || active.side !== 'hero') return;
  if (G.mode === 'move' && G.reachable) {
    for (const node of G.reachable.values()) {
      if (node.x === active.x && node.y === active.y) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(90,160,255,0.27)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(170,210,255,0.9)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
    // path preview to the hovered tile
    const hov = G.hoverTile;
    if (hov && G.reachable.has(hov.x + ',' + hov.y)) {
      const path = G.reachable.get(hov.x + ',' + hov.y).path;
      ctx.fillStyle = '#ffe9a8';
      for (const p of path.slice(1)) {
        ctx.beginPath(); ctx.arc(tileCX(p.x), tileCY(p.y), 5, 0, 7); ctx.fill();
      }
      const terr = TERRAIN[G.mission.rows[hov.y][hov.x]];
      text(ctx, terr.name, tileCX(hov.x), BOARD_Y + hov.y * TILE - 8, 12.5, '#ffe9a8', 'center', '800');
    }
  }
  // attackable / targetable rings
  for (const u of G.units) {
    if (u.hp <= 0) continue;
    const targetable = G.targets && G.targets.has(u);
    if (!targetable) continue;
    const px = tileCX(u.x), py = tileCY(u.y);
    const pulse = 1 + Math.sin(t / 200) * 0.08;
    ctx.strokeStyle = u.side === 'foe' ? '#ff5c4d' : '#7ed957';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, py + 21, 24 * pulse, 10 * pulse, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = u.side === 'foe' ? '#ff5c4d' : '#7ed957';
    ctx.beginPath();
    ctx.moveTo(px - 7, py - 58); ctx.lineTo(px + 7, py - 58); ctx.lineTo(px, py - 47);
    ctx.closePath(); ctx.fill();
  }
  // fireball area preview
  if (G.mode === 'aoe' && G.hoverTile) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = G.hoverTile.x + dx, y = G.hoverTile.y + dy;
      if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
      ctx.fillStyle = dx === 0 && dy === 0 ? 'rgba(255,110,40,0.55)' : 'rgba(255,150,60,0.38)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // keyboard cursor
  if (G.cursor) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.4;
    ctx.strokeRect(BOARD_X + G.cursor.x * TILE + 1.5, BOARD_Y + G.cursor.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
}

function statChip(ctx, x, y, label, value) {
  rr(ctx, x, y, 62, 40, 7);
  ctx.fillStyle = '#262d40'; ctx.fill();
  ctx.strokeStyle = '#45536e'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, label, x + 31, y + 12, 10.5, '#8fa2bf', 'center', '800');
  text(ctx, value, x + 31, y + 28, 16, '#f5efe2', 'center', '800');
}

function drawSidePanel(G, ctx, t) {
  const x = 848, w = 414;
  panel(ctx, x, 74, w, 638);
  const u = G.inspect || G.active;
  text(ctx, 'Objective', x + 18, 96, 12.5, '#e8b13c', 'left', '800');
  wrap(ctx, G.mission.objective, x + 18, 116, w - 36, 14.5, '#d8e0ee', 20);

  if (u) {
    const c = CLASSES[u.cls], s = statsOf(u);
    // portrait medallion
    ctx.save();
    rr(ctx, x + 18, 158, 92, 104, 10);
    ctx.fillStyle = u.side === 'hero' ? '#22344d' : '#47262a'; ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#6db3f2' : '#f2795c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); rr(ctx, x + 18, 158, 92, 104, 10); ctx.clip();
    drawFigure(ctx, u.cls, x + 64, 256, 1.55, u.side, t, { phase: u.id });
    ctx.restore();
    text(ctx, u.name, x + 126, 176, 22, '#f5e9cf', 'left', '800');
    text(ctx, c.title + '  ·  Level ' + u.level + (u.side === 'hero' ? '  ·  Hero' : '  ·  Ashen Horde'),
      x + 126, 200, 14, '#9fb2cc', 'left', '600');
    // HP bar
    const frac = Math.max(0, u.hp / u.maxHp);
    rr(ctx, x + 126, 214, 262, 20, 6);
    ctx.fillStyle = '#1a1f2c'; ctx.fill();
    rr(ctx, x + 127, 215, 260 * frac, 18, 6);
    ctx.fillStyle = frac > 0.5 ? '#63c74d' : frac > 0.25 ? '#e8b13c' : '#e05252'; ctx.fill();
    text(ctx, `HP ${u.hp} / ${u.maxHp}`, x + 257, 224, 14, '#ffffff', 'center', '800');
    const terr = TERRAIN[G.mission.rows[u.y][u.x]];
    text(ctx, 'Standing on: ' + terr.name, x + 126, 248, 13.5, '#c8d2e4', 'left', '600');
    const statuses = Object.keys(STATUS).filter((id) => u.status[id] > 0)
      .map((id) => STATUS[id].label).join(', ');
    if (statuses) text(ctx, statuses, x + 126, 268, 13, '#ffb27a', 'left', '700');

    statChip(ctx, x + 18, 278, 'ATK', s.atk);
    statChip(ctx, x + 88, 278, 'DEF', s.def);
    statChip(ctx, x + 158, 278, 'MOV', s.move);
    statChip(ctx, x + 228, 278, 'SPD', s.speed);
    statChip(ctx, x + 298, 278, 'RANGE', s.range[0] + '-' + s.range[1]);
    text(ctx, c.weapon + '  ·  Hit ' + s.hit + '%  ·  Crit ' + s.crit + '%',
      x + 18, 336, 13.5, '#9fb2cc', 'left', '600');
    wrap(ctx, c.blurb, x + 18, 358, w - 36, 13.5, '#b9c6da', 19);
  }

  // forecast box: the heart of the tactics feel
  const fc = G.forecastView;
  const fy = 404;
  rr(ctx, x + 18, fy, w - 36, 118, 10);
  ctx.fillStyle = fc ? '#33261f' : '#202636'; ctx.fill();
  ctx.strokeStyle = fc ? '#c97a4a' : '#3c4763'; ctx.lineWidth = 1.6; ctx.stroke();
  if (fc) {
    const f = fc.f;
    text(ctx, fc.title, x + 34, fy + 22, 16.5, '#ffd9b0', 'left', '800');
    text(ctx, `${fc.attacker.name}  →  ${fc.target.name}`, x + w - 34, fy + 22, 13.5, '#c8b299', 'right', '700');
    text(ctx, 'Damage', x + 34, fy + 52, 13, '#9fb2cc', 'left', '700');
    text(ctx, f.damage + (f.damage >= fc.target.hp ? '  (lethal!)' : ''), x + 150, fy + 52, 19,
      f.damage >= fc.target.hp ? '#ff8a6b' : '#f5efe2', 'left', '800');
    text(ctx, 'Hit', x + 250, fy + 52, 13, '#9fb2cc', 'left', '700');
    text(ctx, f.hit + '%', x + 292, fy + 52, 19, '#f5efe2', 'left', '800');
    text(ctx, 'Crit', x + 34, fy + 80, 13, '#9fb2cc', 'left', '700');
    text(ctx, f.crit + '%', x + 150, fy + 80, 16, '#ffd166', 'left', '800');
    text(ctx, 'Counter', x + 250, fy + 80, 13, '#9fb2cc', 'left', '700');
    text(ctx, f.counter ? `${f.counter.damage} dmg · ${f.counter.hit}%` : 'none',
      x + w - 34, fy + 80, 15, f.counter ? '#f2a08c' : '#8fd07a', 'right', '800');
    const notes = [];
    if (f.flank) notes.push('Flanking bonus');
    if (f.cover > 0) notes.push(f.terrainName + ' cover -' + f.cover + '% hit');
    if (f.magic) notes.push('Magic ignores half DEF');
    if (fc.note) notes.push(fc.note);
    text(ctx, notes.join('  ·  ') || 'Clean shot, no cover.', x + 34, fy + 104, 12.5, '#a8b8d0', 'left', '600');
  } else {
    text(ctx, 'Battle forecast', x + 34, fy + 24, 15, '#7d8aa5', 'left', '800');
    wrap(ctx, G.hint || 'Hover an enemy in range to see exact damage, hit chance and the counter before you commit.',
      x + 34, fy + 52, w - 68, 14, '#93a5c2', 20);
  }

  // action buttons for the active hero
  const by = 538;
  const active = G.active;
  const heroTurn = active && active.side === 'hero' && !G.animating && G.screen === 'battle';
  const ability = active ? CLASSES[active.cls].ability : null;
  const canAttack = heroTurn && G.mode !== 'move' ? true : heroTurn && G.attackTargets.size > 0;
  button(G, ctx, x + 18, by, 118, 46, 'Attack (A)', 'attack',
    { primary: G.mode === 'attack', disabled: !heroTurn || G.attackTargets.size === 0, size: 15 });
  button(G, ctx, x + 146, by, 150, 46,
    ability ? ability.name + (active.abilityCd > 0 ? ` (${active.abilityCd})` : ' (Q)') : 'Ability',
    'ability', { primary: G.mode === 'ability' || G.mode === 'aoe',
      disabled: !heroTurn || !active || active.abilityCd > 0, size: 14.5 });
  button(G, ctx, x + 306, by, 90, 46, 'Wait (E)', 'wait', { disabled: !heroTurn, size: 15 });
  button(G, ctx, x + 18, by + 56, 118, 40, 'Undo move', 'undo',
    { disabled: !heroTurn || !G.movedFrom, size: 14 });
  button(G, ctx, x + 146, by + 56, 150, 40, 'How to play', 'help', { size: 14 });
  button(G, ctx, x + 306, by + 56, 90, 40, 'Menu', 'title', { size: 14 });
  if (ability && active && active.side === 'hero') {
    wrap(ctx, ability.name + ': ' + ability.blurb, x + 18, by + 116, w - 36, 12.5, '#8fa2bf', 17);
  }
}

function drawBottomBar(G, ctx) {
  ctx.fillStyle = 'rgba(20,24,36,0.96)';
  ctx.fillRect(0, 722, 1280, 78);
  ctx.strokeStyle = '#55627f'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, 722); ctx.lineTo(1280, 722); ctx.stroke();
  const lines = G.log.slice(-2);
  lines.forEach((line, i) => text(ctx, line, 20, 744 + i * 24, 15,
    i === lines.length - 1 ? '#e9e2cf' : '#8fa2bf', 'left', '600'));
  text(ctx, 'Click: move / target   Esc: cancel   A: attack   Q: ability   E: wait   H: help   M: mute',
    1260, 780, 12.5, '#66738e', 'right', '600');
}

export function drawBattle(G, ctx, t) {
  backdrop(ctx, t);
  // board frame
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 12);
  ctx.fillStyle = '#202636'; ctx.fill();
  ctx.strokeStyle = '#55627f'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    drawTile(ctx, G.mission.rows[y][x], x, y, t);
  }
  drawOverlays(G, ctx, t);
  const sorted = [...G.units].filter((u) => u.hp > 0 || u.dying)
    .sort((a, b) => (a.py !== undefined ? a.py : a.y) - (b.py !== undefined ? b.py : b.y));
  for (const u of sorted) {
    if (u.dying) {
      const a = Math.max(0, 1 - (t - u.dying) / 700);
      if (a > 0) {
        ctx.save(); ctx.globalAlpha = a;
        drawFigure(ctx, u.cls, tileCX(u.x), tileCY(u.y) + 22 + (1 - a) * 10, 0.92, u.side, t, { still: true });
        ctx.restore();
      }
    } else drawUnitOnBoard(G, ctx, u, t);
  }
  // projectiles
  for (const p of G.projectiles) {
    const k = Math.min(1, (t - p.t0) / p.dur);
    const px = p.x0 + (p.x1 - p.x0) * k;
    const py = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * p.arc;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, p.r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.85)';
    ctx.beginPath(); ctx.arc(px, py, p.r * 0.45, 0, 7); ctx.fill();
  }
  // particles
  for (const p of G.particles) {
    const age = (t - p.t0) / p.life;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 + age * age * 46, p.r * (1 - age * 0.5), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat numbers
  for (const f of G.floaters) {
    const age = (t - f.t0) / 1150;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age * age;
    text(ctx, f.text, f.x, f.y - age * 52, f.size, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;

  drawTopBar(G, ctx, t);
  drawSidePanel(G, ctx, t);
  drawBottomBar(G, ctx);

  if (G.banner && t < G.banner.until) {
    const k = Math.min(1, (G.banner.until - t) / 350, (t - G.banner.t0) / 200 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, k));
    rr(ctx, 240, 318, 560, 92, 14);
    ctx.fillStyle = 'rgba(22,20,30,0.88)'; ctx.fill();
    ctx.strokeStyle = '#e8b13c'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, G.banner.text, 520, 352, 34, '#f5e9cf', 'center', '800');
    if (G.banner.sub) text(ctx, G.banner.sub, 520, 386, 16, '#c8d2e4', 'center', '600');
    ctx.restore();
  }
}

export function drawEnd(G, ctx, t) {
  drawBattle(G, ctx, t);
  ctx.fillStyle = 'rgba(12,14,22,0.62)';
  ctx.fillRect(0, 0, 1280, 800);
  const won = G.screen === 'victory';
  panel(ctx, 340, 130, 600, 540);
  text(ctx, won ? (G.campaignDone ? 'THE VALE IS FREE' : 'VICTORY') : 'THE BANNER FALLS',
    640, 192, 42, won ? '#ffd166' : '#f2795c', 'center', '800');
  text(ctx, G.mission.title, 640, 232, 17, '#c8d2e4', 'center', '600');
  if (won) {
    for (let s = 0; s < 3; s++) {
      text(ctx, s < G.earnedStars ? '★' : '☆', 580 + s * 60, 282, 44,
        s < G.earnedStars ? '#ffd166' : '#5a6478', 'center', '800');
    }
  }
  let y = 336;
  const rows = [
    ['Rounds fought', G.round],
    ['Heroes standing', G.units.filter((u) => u.side === 'hero' && u.hp > 0).length + ' / 5'],
    ['Foes felled', G.kills],
    ['Damage dealt', G.damageDealt],
  ];
  for (const [label, value] of rows) {
    text(ctx, label, 440, y, 16, '#9fb2cc', 'left', '600');
    text(ctx, value + '', 840, y, 17, '#f5efe2', 'right', '800');
    y += 30;
  }
  if (won && G.levelUps.length) {
    y += 8;
    text(ctx, 'The banner grows stronger:', 640, y, 15.5, '#8fd07a', 'center', '800'); y += 28;
    for (const line of G.levelUps) { text(ctx, line, 640, y, 15, '#d8e8cf', 'center', '600'); y += 24; }
  }
  if (!won) {
    y += 10;
    wrap(ctx, 'The Horde holds the field this time. Use the forests, mind the forecast, and keep Mother Sera close.',
      440, y, 400, 15, '#c8b299', 22);
  }
  const by = 590;
  if (won && !G.campaignDone) {
    button(G, ctx, 410, by, 210, 52, 'Next mission', 'next', { primary: true, size: 17 });
    button(G, ctx, 640, by, 150, 52, 'Replay', 'replay', { size: 16 });
    button(G, ctx, 810, by, 120, 52, 'Menu', 'title', { size: 16 });
  } else if (won) {
    button(G, ctx, 470, by, 220, 52, 'Play again', 'title', { primary: true, size: 17 });
    button(G, ctx, 710, by, 160, 52, 'Replay keep', 'replay', { size: 16 });
  } else {
    button(G, ctx, 470, by, 220, 52, 'Try again', 'replay', { primary: true, size: 17 });
    button(G, ctx, 710, by, 160, 52, 'Menu', 'title', { size: 16 });
  }
}
