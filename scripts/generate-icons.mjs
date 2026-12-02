import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Solid sky-blue icon with white rounded square — valid PNG for PWA install. */
function makePng(size, { maskable = false } = {}) {
  const bg = maskable ? [14, 165, 233] : [2, 6, 23]; // sky-500 / slate-950
  const fg = [255, 255, 255];
  const rows = [];
  const pad = maskable ? Math.floor(size * 0.2) : Math.floor(size * 0.18);
  const radius = Math.floor(size * 0.12);

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      let [r, g, b] = bg;
      const inBox =
        x >= pad && x < size - pad && y >= pad && y < size - pad;
      if (inBox) {
        const lx = x - pad;
        const ly = y - pad;
        const w = size - pad * 2;
        const h = size - pad * 2;
        const nearCorner =
          (lx < radius && ly < radius && (lx - radius) ** 2 + (ly - radius) ** 2 > radius ** 2) ||
          (lx > w - radius && ly < radius && (lx - (w - radius)) ** 2 + (ly - radius) ** 2 > radius ** 2) ||
          (lx < radius && ly > h - radius && (lx - radius) ** 2 + (ly - (h - radius)) ** 2 > radius ** 2) ||
          (lx > w - radius &&
            ly > h - radius &&
            (lx - (w - radius)) ** 2 + (ly - (h - radius)) ** 2 > radius ** 2);
        if (!nearCorner) {
          // simple "A" bar mark
          const cx = w / 2;
          const relx = Math.abs(lx - cx);
          const top = h * 0.22;
          const bot = h * 0.78;
          const stroke = Math.max(2, size * 0.06);
          const onStem =
            ly >= top &&
            ly <= bot &&
            relx < stroke / 2 + ((ly - top) / (bot - top)) * (w * 0.28);
          const onCross =
            ly > h * 0.52 && ly < h * 0.52 + stroke && relx < w * 0.22;
          if (onStem || onCross) {
            r = fg[0];
            g = fg[1];
            b = fg[2];
          } else if (!maskable) {
            r = 14;
            g = 165;
            b = 233;
          }
        }
      }
      const i = 1 + x * 3;
      row[i] = r;
      row[i + 1] = g;
      row[i + 2] = b;
    }
    rows.push(row);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), makePng(size));
  fs.writeFileSync(path.join(outDir, `icon-${size}-maskable.png`), makePng(size, { maskable: true }));
}
fs.writeFileSync(path.join(outDir, "apple-touch-icon.png"), makePng(180));
console.log("Wrote PWA icons to public/icons");
