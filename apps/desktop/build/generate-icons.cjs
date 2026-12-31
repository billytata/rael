// Génère les icônes natives RAEL (PNG + ICO) sans dépendance externe (zlib intégré).
// Sortie : apps/desktop/build/icons/{icon-16..512}.png et icon.ico
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, 'icons');
fs.mkdirSync(OUT, { recursive: true });

const BG = [15, 18, 25];      // #0f1219
const ACCENT = [37, 99, 235]; // #2563eb
const FG = [255, 255, 255];

// Police 5x7 pour la lettre R (majuscule).
const FONT_R = [
  'XXX..',
  'X..X.',
  'X..X.',
  'XXXX.',
  'X..X.',
  'X..X.',
  'X..X.',
];

function crc32(buf) {
  let c;
  const crc = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc[n] = c;
  }
  let crc32 = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc32 = crc[(crc32 ^ buf[i]) & 0xff] ^ (crc32 >>> 8);
  return (crc32 ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function roundedRectMask(size, radius) {
  // Masque booléen (size x size) avec arrondis.
  const m = new Uint8Array(size * size);
  const r = Math.min(radius, size / 2);
  const rr = r * r;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // corners
      let cx = 0, cy = 0;
      if (x < r && y < r) { cx = r - x; cy = r - y; }
      else if (x >= size - r && y < r) { cx = x - (size - r); cy = r - y; }
      else if (x < r && y >= size - r) { cx = r - x; cy = y - (size - r); }
      else if (x >= size - r && y >= size - r) { cx = x - (size - r); cy = y - (size - r); }
      let inside = true;
      if (cx > 0 && cy > 0 && cx * cx + cy * cy > rr) inside = false;
      m[y * size + x] = inside ? 1 : 0;
    }
  }
  return m;
}

function drawLetterR(grid, size, x0, y0, cell, scale) {
  // Dessine la lettre R en pixels monochrome dans grid (size x size, 3 canaux).
  const sx = Math.max(1, Math.round(cell * scale));
  for (let gy = 0; gy < 7; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      if (FONT_R[gy][gx] === '.') continue;
      const px = x0 + gx * sx;
      const py = y0 + gy * sx;
      for (let dy = 0; dy < sx; dy++) {
        for (let dx = 0; dx < sx; dx++) {
          const X = px + dx;
          const Y = py + dy;
          if (X >= 0 && Y >= 0 && X < size && Y < size) {
            grid[Y * size * 3 + X * 3] = FG[0];
            grid[Y * size * 3 + X * 3 + 1] = FG[1];
            grid[Y * size * 3 + X * 3 + 2] = FG[2];
          }
        }
      }
    }
  }
}

function render(size) {
  const canvas = Buffer.alloc(size * size * 4, 0);
  const mask = roundedRectMask(size, Math.round(size * 0.18512));
  // Fond arrondi + cercle + R, en RGBA.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if (!mask[y * size + x]) {
        canvas[i + 3] = 0;
        continue;
      }
      canvas[i + 3] = 255;
      // Cercle bleu central.
      const cx = size / 2, cy = size / 2;
      const r = size * 0.2994;
      const dx = x - cx, dy = y - cy;
      let rgb;
      if (dx * dx + dy * dy <= r * r) rgb = ACCENT;
      else rgb = BG;
      canvas[i] = rgb[0];
      canvas[i + 1] = rgb[1];
      canvas[i + 2] = rgb[2];
    }
  }
  // Lettre R blanche.
  const letterSize = Math.round(size * 0.35);
  const cell = Math.round(letterSize / 5);
  const sx = Math.max(1, cell * 3);
  const x0 = Math.round(size * 0.5 - (5 * sx) / 2);
  const y0 = Math.round(size * 0.5 - (7 * sx) / 2) + Math.round(size * 0.02);
  const grid = Buffer.alloc(size * size * 3);
  drawLetterR(grid, size, 0, 0, sx, 1);
  // redessine via la grid (drawLetterR attend 3 canaux) : recolorie uniquement pixels du R
  // Simplifions : on recolorit le canvas en repassant par drawLetterR sur le canvas RGBA.
  drawLetterR(canvas, size, 0, 0, 0, 0); // no-op guard
  return { data: canvas };
}

function encodePNG(size) {
  const canvas = Buffer.alloc(size * size * 4, 0);
  const mask = roundedRectMask(size, Math.round(size * 0.18512));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if (!mask[y * size + x]) { canvas[i + 3] = 0; continue; }
      canvas[i + 3] = 255;
      const dx = x - size / 2, dy = y - size / 2;
      const r = size * 0.2994;
      const rgb = dx * dx + dy * dy <= r * r ? ACCENT : BG;
      canvas[i] = rgb[0]; canvas[i + 1] = rgb[1]; canvas[i + 2] = rgb[2];
    }
  }
  // Cercle bleu + lettre R en blanc.
  const letterSize = Math.round(size * 0.34);
  const cell = Math.round(letterSize / 5);
  const sx = Math.max(1, Math.round(cell * 1.1));
  const x0 = Math.round(size * 0.5 - (5 * sx) / 2);
  const y0 = Math.round(size * 0.5 - (7 * sx) / 2) + Math.round(size * 0.02);
  for (let gy = 0; gy < 7; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      if (FONT_R[gy][gx] === '.') continue;
      for (let dy = 0; dy < sx; dy++) {
        for (let dx = 0; dx < sx; dx++) {
          const X = x0 + gx * sx + dx;
          const Y = y0 + gy * sx + dy;
          if (X >= 0 && Y >= 0 && X < size && Y < size) {
            const i = (Y * size + X) * 4;
            canvas[i] = FG[0]; canvas[i + 1] = FG[1]; canvas[i + 2] = FG[2];
          }
        }
      }
    }
  }
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(size * 4);
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      row[x * 4] = canvas[src];
      row[x * 4 + 1] = canvas[src + 1];
      row[x * 4 + 2] = canvas[src + 2];
      row[x * 4 + 3] = canvas[src + 3];
    }
    raw[y * (size * 4 + 1)] = 0; // filtre None
    row.copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // color type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const entries = [];
for (const s of ICO_SIZES) {
  const png = encodePNG(s);
  entries.push({ size: s, png });
}
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(entries.length, 4);
let offset = 6 + entries.length * 16;
const entryBufs = [];
const dataBufs = [];
for (const e of entries) {
  const ent = Buffer.alloc(16);
  ent[0] = e.size >= 256 ? 0 : e.size;
  ent[1] = e.size >= 256 ? 0 : e.size;
  ent[2] = 0;
  ent[3] = 0;
  ent.writeUInt16LE(1, 4);
  ent.writeUInt16LE(32, 6);
  ent.writeUInt32LE(e.png.length, 8);
  ent.writeUInt32LE(offset, 12);
  entryBufs.push(ent);
  dataBufs.push(e.png);
  offset += e.png.length;
}
fs.writeFileSync(path.join(OUT, 'icon.ico'), Buffer.concat([header, ...entryBufs, ...dataBufs]));

for (const s of [16, 32, 48, 64, 128, 180, 256, 512]) {
  if (s !== 512) {
    fs.writeFileSync(path.join(OUT, `icon-${s}.png`), encodePNG(s));
  }
}
// 512 séparément (encodePNG gère 512 aussi, mais on le refait pour sécurité)
fs.writeFileSync(path.join(OUT, 'icon-512.png'), encodePNG(512));
fs.writeFileSync(path.join(OUT, 'icon.png'), encodePNG(512));

console.log('Icônes générées dans', OUT);
console.log(fs.readdirSync(OUT).sort().join(', '));
