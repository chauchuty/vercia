#!/usr/bin/env node
/**
 * Gera os ícones PNG do PWA sem dependências externas.
 * Desenha um quadrado azul arredondado com um "V" branco (marca do Vercia).
 * Uso: node scripts/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // profundidade
  header[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filtro "none"
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function roundedCoverage(x, y, size, radius) {
  const half = size / 2;
  const dx = Math.max(Math.abs(x - half) - (half - radius), 0);
  const dy = Math.max(Math.abs(y - half) - (half - radius), 0);
  const distance = Math.hypot(dx, dy);
  return Math.max(0, Math.min(1, radius - distance + 0.5));
}

function drawIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const radius = size * 0.2;
  const stroke = size * 0.055;
  const top = size * 0.3;
  const bottom = size * 0.72;
  const left = size * 0.29;
  const right = size * 0.71;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const background = roundedCoverage(x + 0.5, y + 0.5, size, radius);
      const letter = Math.min(
        distanceToSegment(x, y, left, top, size / 2, bottom),
        distanceToSegment(x, y, size / 2, bottom, right, top),
      );
      const ink = Math.max(0, Math.min(1, stroke - letter + 0.5));
      const alpha = Math.round(background * 255);
      const r = Math.round(23 * (1 - ink) + 255 * ink);
      const g = Math.round(104 * (1 - ink) + 255 * ink);
      const b = Math.round(197 * (1 - ink) + 255 * ink);
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = alpha;
    }
  }
  return encodePng(size, pixels);
}

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  const file = `public/icons/icon-${size}.png`;
  writeFileSync(file, drawIcon(size));
  console.log(`gerado ${file}`);
}
