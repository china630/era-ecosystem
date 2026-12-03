/** Minimal 256x256 blue circle with white E → build/appicon.png (PNG). */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "build");
const size = 256;
const raw = Buffer.alloc(size * size * 4);
const cx = size / 2;
const cy = size / 2;
const r = size * 0.42;
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const dx = x - cx + 0.5;
    const dy = y - cy + 0.5;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= r) {
      raw[i] = 0x29;
      raw[i + 1] = 0x80;
      raw[i + 2] = 0xb9;
      raw[i + 3] = 255;
      // crude E: vertical bar + three arms
      const nx = (x - cx) / r;
      const ny = (y - cy) / r;
      const inE =
        (nx > -0.35 && nx < -0.18 && ny > -0.45 && ny < 0.45) ||
        (nx > -0.35 && nx < 0.35 && ny > -0.45 && ny < -0.32) ||
        (nx > -0.35 && nx < 0.2 && ny > -0.08 && ny < 0.08) ||
        (nx > -0.35 && nx < 0.35 && ny > 0.32 && ny < 0.45);
      if (inE) {
        raw[i] = raw[i + 1] = raw[i + 2] = 255;
      }
    } else {
      raw[i + 3] = 0;
    }
  }
}
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const stride = size * 4 + 1;
const filtered = Buffer.alloc(stride * size);
for (let y = 0; y < size; y++) {
  filtered[y * stride] = 0;
  raw.copy(filtered, y * stride + 1, y * size * 4, (y + 1) * size * 4);
}
const png = Buffer.concat([
  signature,
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(filtered)),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "appicon.png"), png);
console.log("wrote build/appicon.png", png.length);
