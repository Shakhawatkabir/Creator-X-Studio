/**
 * Pure Node.js generator for Creator X Studio's Windows app icon (`build/icon.png` + `build/icon.ico`).
 * Matches the unified Creator X Studio logo (dark graphite rounded tile + red geometric ribbon emblem).
 * Zero external dependencies — embeds a crisp 256x256 PNG directly inside the Windows ICO container.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;
const pixels = Buffer.alloc(SIZE * SIZE * 4);

function setPixel(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  const alpha = a / 255;
  const inv = 1 - alpha;
  pixels[i] = Math.round(r * alpha + pixels[i] * inv);
  pixels[i + 1] = Math.round(g * alpha + pixels[i + 1] * inv);
  pixels[i + 2] = Math.round(b * alpha + pixels[i + 2] * inv);
  pixels[i + 3] = Math.min(255, Math.round(a + pixels[i + 3] * inv));
}

// 10-vertex geometric ribbon emblem transformed to 256x256 matching AppLogo (`translate(8.3, 8.3) scale(0.74)` in 64x64)
const POLY = [
  [10.5, 51],
  [32, 13],
  [53.5, 13],
  [42.7, 32],
  [40.8, 28.8],
  [47.7, 16.5],
  [34.0, 16.5],
  [16.3, 47.5],
  [30.2, 47.5],
  [32.0, 51.0],
].map(([px, py]) => [(8.3 + px * 0.74) * 4, (8.3 + py * 0.74) * 4]);

function pointInPoly(px, py) {
  let inside = false;
  for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) {
    const [xi, yi] = POLY[i];
    const [xj, yj] = POLY[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const margin = 8;
const radius = 56;
const SUB = 4; // 4x4 supersampling for crisp anti-aliased edges

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const qx = Math.abs(x - SIZE / 2) - (SIZE / 2 - margin - radius);
    const qy = Math.abs(y - SIZE / 2) - (SIZE / 2 - margin - radius);
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;

    if (outside <= 1) {
      const aa = Math.max(0, Math.min(1, 1 - outside));
      const grad = (x + y) / (SIZE * 2);
      const bgR = Math.round(30 - grad * 17);
      const bgG = Math.round(31 - grad * 17);
      const bgB = Math.round(36 - grad * 18);
      setPixel(x, y, bgR, bgG, bgB, Math.round(255 * aa));

      if (outside >= -5 && outside <= 0) {
        setPixel(x, y, 255, 255, 255, Math.round(45 * aa));
      }
    }

    let hits = 0;
    for (let sy = 0; sy < SUB; sy++) {
      for (let sx = 0; sx < SUB; sx++) {
        if (pointInPoly(x + (sx + 0.5) / SUB, y + (sy + 0.5) / SUB)) {
          hits += 1;
        }
      }
    }
    if (hits > 0) {
      const cov = hits / (SUB * SUB);
      setPixel(x, y, 255, 10, 10, Math.round(255 * cov));
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const rawRows = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  rawRows[y * (1 + SIZE * 4)] = 0;
  pixels.copy(rawRows, y * (1 + SIZE * 4) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;
ihdr[9] = 6;
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const idat = zlib.deflateSync(rawRows, { level: 9 });
const pngBuf = Buffer.concat([
  pngSig,
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', idat),
  pngChunk('IEND', Buffer.alloc(0)),
]);

const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0;
icoEntry[1] = 0;
icoEntry[2] = 0;
icoEntry[3] = 0;
icoEntry.writeUInt16LE(1, 4);
icoEntry.writeUInt16LE(32, 6);
icoEntry.writeUInt32LE(pngBuf.length, 8);
icoEntry.writeUInt32LE(22, 12);

const icoBuf = Buffer.concat([icoHeader, icoEntry, pngBuf]);

const outDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon.png'), pngBuf);
fs.writeFileSync(path.join(outDir, 'icon.ico'), icoBuf);
console.log(`Generated ${path.join(outDir, 'icon.png')} and ${path.join(outDir, 'icon.ico')} (${icoBuf.length} bytes)`);
