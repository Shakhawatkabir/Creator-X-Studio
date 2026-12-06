/**
 * Pure Node.js generator for Creator X Studio's Windows app icon (`build/icon.png` + `build/icon.ico`).
 * Matches the unified Creator X Studio logo (dark graphite rounded tile + white/crimson X + center dot).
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

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

const margin = 8;
const radius = 56;
const strokeHalf = 13.5;

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const qx = Math.abs(x - SIZE / 2) - (SIZE / 2 - margin - radius);
    const qy = Math.abs(y - SIZE / 2) - (SIZE / 2 - margin - radius);
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;

    if (outside <= 1) {
      const aa = Math.max(0, Math.min(1, 1 - outside));
      const grad = (x + y) / (SIZE * 2);
      const bgR = Math.round(30 - grad * 16);
      const bgG = Math.round(31 - grad * 16);
      const bgB = Math.round(36 - grad * 18);
      setPixel(x, y, bgR, bgG, bgB, Math.round(255 * aa));

      if (outside >= -5 && outside <= 0) {
        setPixel(x, y, 255, 255, 255, Math.round(45 * aa));
      }
    }

    const dL1 = distToSegment(x, y, 76, 72, 128, 128);
    const dL2 = distToSegment(x, y, 128, 128, 76, 184);
    const dL = Math.min(dL1, dL2);
    if (dL <= strokeHalf + 1.2) {
      const aa = Math.max(0, Math.min(1, strokeHalf + 1 - dL));
      setPixel(x, y, 255, 255, 255, Math.round(255 * aa));
    }

    const dR1 = distToSegment(x, y, 180, 72, 128, 128);
    const dR2 = distToSegment(x, y, 128, 128, 180, 184);
    const dR = Math.min(dR1, dR2);
    if (dR <= strokeHalf + 1.2) {
      const aa = Math.max(0, Math.min(1, strokeHalf + 1 - dR));
      const g = (y - 72) / 112;
      const r = Math.round(255 - g * 35);
      const gr = Math.round(95 - g * 57);
      const b = Math.round(109 - g * 71);
      setPixel(x, y, r, gr, b, Math.round(255 * aa));
    }

    const dc = Math.hypot(x - 128, y - 128);
    if (dc <= 15) {
      const aa = Math.max(0, Math.min(1, 15 - dc));
      setPixel(x, y, 255, 255, 255, Math.round(255 * aa));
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
