/**
 * Pure Node.js generator for Creator X Studio's Windows app icon (`build/icon.png` + `build/icon.ico`).
 * Decodes `public/brand-logo.png` (RGBA PNG) and composites it cleanly centered onto the dark
 * graphite rounded studio tile, then packs a crisp 256x256 PNG + ICO with zero external dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function decodePngRgba(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatParts = [];
  let offset = 8;

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
        throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}`);
      }
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(width * height * bpp);

  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  }

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = inflated[rowStart];
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let i = 0; i < stride; i++) {
      const raw = inflated[rowStart + 1 + i];
      const left = i >= bpp ? rgba[dstRow + i - bpp] : 0;
      const up = y > 0 ? rgba[prevRow + i] : 0;
      const upLeft = y > 0 && i >= bpp ? rgba[prevRow + i - bpp] : 0;

      let recon = raw;
      if (filter === 1) recon = (raw + left) & 0xff;
      else if (filter === 2) recon = (raw + up) & 0xff;
      else if (filter === 3) recon = (raw + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) recon = (raw + paeth(left, up, upLeft)) & 0xff;

      rgba[dstRow + i] = recon;
    }
  }

  return { width, height, rgba };
}

const SIZE = 256;
const pixels = Buffer.alloc(SIZE * SIZE * 4);

function setPixel(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || a <= 0) return;
  const i = (y * SIZE + x) * 4;
  const alpha = a / 255;
  const inv = 1 - alpha;
  pixels[i] = Math.round(r * alpha + pixels[i] * inv);
  pixels[i + 1] = Math.round(g * alpha + pixels[i + 1] * inv);
  pixels[i + 2] = Math.round(b * alpha + pixels[i + 2] * inv);
  pixels[i + 3] = Math.min(255, Math.round(a + pixels[i + 3] * inv));
}

// 1. Render dark graphite rounded tile
const margin = 8;
const radius = 56;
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
  }
}

// 2. Decode public/brand-logo.png and box-downsample into inner 208x208 centered area
const logoPath = path.resolve(process.cwd(), 'public', 'brand-logo.png');
const logo = decodePngRgba(fs.readFileSync(logoPath));
const targetBox = 208;
const offsetXY = Math.round((SIZE - targetBox) / 2);

for (let dy = 0; dy < targetBox; dy++) {
  const sy0 = Math.floor((dy * logo.height) / targetBox);
  const sy1 = Math.max(sy0 + 1, Math.floor(((dy + 1) * logo.height) / targetBox));
  for (let dx = 0; dx < targetBox; dx++) {
    const sx0 = Math.floor((dx * logo.width) / targetBox);
    const sx1 = Math.max(sx0 + 1, Math.floor(((dx + 1) * logo.width) / targetBox));

    let sumA = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    for (let sy = sy0; sy < sy1; sy++) {
      for (let sx = sx0; sx < sx1; sx++) {
        const si = (sy * logo.width + sx) * 4;
        const a = logo.rgba[si + 3];
        sumR += logo.rgba[si] * a;
        sumG += logo.rgba[si + 1] * a;
        sumB += logo.rgba[si + 2] * a;
        sumA += a;
        count += 1;
      }
    }
    if (sumA > 0 && count > 0) {
      const avgA = sumA / count;
      setPixel(
        offsetXY + dx,
        offsetXY + dy,
        Math.round(sumR / sumA),
        Math.round(sumG / sumA),
        Math.round(sumB / sumA),
        Math.round(avgA)
      );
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
