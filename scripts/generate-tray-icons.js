'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deflateSync } = require('node:zlib');

function chunk(type, data) {
  const name = Buffer.from(type);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([name, data])) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length);
  name.copy(header, 4);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, data, checksum]);
}

function strokeContains(px, py, { x, y, dx, dy, radius }) {
  const fraction = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - x - dx * fraction, py - y - dy * fraction) <= radius;
}

function snowflake(scale) {
  const strokes = [];
  for (let arm = 0; arm < 6; arm++) {
    const angle = arm * Math.PI / 3 - Math.PI / 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    strokes.push({ x: 9, y: 9, dx: x * 7.55, dy: y * 7.55, radius: 0.82 });
    for (const side of [-1, 1]) {
      strokes.push({
        x: 9 + x * 4.05, y: 9 + y * 4.05,
        dx: x * 1.85 - y * 2.05 * side, dy: y * 1.85 + x * 2.05 * side, radius: 0.71,
      });
    }
  }

  const size = 18 * scale;
  const stride = 1 + size * 4; // Unfiltered RGBA scanlines, with black RGB channels.
  const scanlines = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let coverage = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const px = (x + (sx + 0.5) / 4) / scale;
          const py = (y + (sy + 0.5) / 4) / scale;
          if (strokes.some((stroke) => strokeContains(px, py, stroke))) coverage++;
        }
      }
      scanlines[y * stride + 4 + x * 4] = Math.round(255 * coverage / 16);
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const assets = path.resolve(__dirname, '..', 'assets');
fs.mkdirSync(assets, { recursive: true });
fs.writeFileSync(path.join(assets, 'iconTemplate.png'), snowflake(1));
fs.writeFileSync(path.join(assets, 'iconTemplate@2x.png'), snowflake(2));
