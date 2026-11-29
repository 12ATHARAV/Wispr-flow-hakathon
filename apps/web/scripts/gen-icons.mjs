import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const PAPER = [0xf6, 0xf0, 0xe3];
const CARD = [0xff, 0xfd, 0xf8];
const INK = [0x1c, 0x18, 0x13];
const ACCENT = [0xe0, 0x53, 0x1f];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const rect = (x0, y0, x1, y1, color) => ({
  color,
  hit: (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1,
});

const triangle = (ax, ay, bx, by, cx, cy, color) => {
  const sign = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
  return {
    color,
    hit: (x, y) => {
      const d1 = sign(x, y, ax, ay, bx, by);
      const d2 = sign(x, y, bx, by, cx, cy);
      const d3 = sign(x, y, cx, cy, ax, ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0;
      const pos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(neg && pos);
    },
  };
};

function artwork() {
  const s = 0.028;
  return [
    rect(0.2, 0.32, 0.84, 0.78, INK),
    rect(0.16, 0.2, 0.45, 0.33, INK),
    rect(0.16 + s, 0.2 + s, 0.45 - s, 0.33, ACCENT),
    rect(0.16, 0.29, 0.81, 0.75, INK),
    rect(0.16 + s, 0.29 + s, 0.81 - s, 0.75 - s, CARD),
    rect(0.16 + s, 0.29 + s, 0.81 - s, 0.37, ACCENT),
    rect(0.25, 0.46, 0.58, 0.495, INK),
    rect(0.25, 0.555, 0.46, 0.59, INK),
    rect(0.53, 0.53, 0.9, 0.8, INK),
    triangle(0.58, 0.79, 0.58, 0.9, 0.7, 0.79, INK),
    rect(0.6, 0.62, 0.64, 0.71, PAPER),
    rect(0.69, 0.58, 0.73, 0.75, PAPER),
    rect(0.78, 0.63, 0.82, 0.7, PAPER),
  ];
}

function render(size, { scale, border }) {
  const shapes = artwork();
  const offset = (1 - scale) / 2;
  const borderWidth = border ? Math.max(2, Math.round(size * 0.035)) / size : 0;
  const samples = 4;
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const ux = (px + (sx + 0.5) / samples) / size;
          const uy = (py + (sy + 0.5) / samples) / size;
          let color = PAPER;
          if (
            border &&
            (ux < borderWidth || uy < borderWidth || ux > 1 - borderWidth || uy > 1 - borderWidth)
          ) {
            color = INK;
          } else {
            const ax = (ux - offset) / scale;
            const ay = (uy - offset) / scale;
            for (const shape of shapes) if (shape.hit(ax, ay)) color = shape.color;
          }
          r += color[0];
          g += color[1];
          b += color[2];
        }
      }
      const n = samples * samples;
      const i = (py * size + px) * 4;
      out[i] = Math.round(r / n);
      out[i + 1] = Math.round(g / n);
      out[i + 2] = Math.round(b / n);
      out[i + 3] = 255;
    }
  }
  return encodePng(size, out);
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#F6F0E3"/>
  <rect x="1.5" y="1.5" width="61" height="61" fill="none" stroke="#1C1813" stroke-width="3"/>
  <rect x="12.8" y="20.5" width="41" height="29.4" fill="#1C1813"/>
  <rect x="10.2" y="12.8" width="18.6" height="8.3" fill="#E0531F" stroke="#1C1813" stroke-width="1.8"/>
  <rect x="11.1" y="19.5" width="39.6" height="27.6" fill="#FFFDF8" stroke="#1C1813" stroke-width="1.8"/>
  <rect x="12" y="20.4" width="37.8" height="3.8" fill="#E0531F"/>
  <rect x="16" y="29.4" width="21" height="2.4" fill="#1C1813"/>
  <rect x="16" y="35.5" width="13.5" height="2.4" fill="#1C1813"/>
  <path d="M34 34h23.6v17.3H44.8l-7.7 6.4v-6.4H34z" fill="#1C1813"/>
  <rect x="38.4" y="39.7" width="2.6" height="5.8" fill="#F6F0E3"/>
  <rect x="44.2" y="37.1" width="2.6" height="10.9" fill="#F6F0E3"/>
  <rect x="49.9" y="40.3" width="2.6" height="4.5" fill="#F6F0E3"/>
</svg>
`;

mkdirSync(OUT_DIR, { recursive: true });
const outputs = [
  ["pwa-192x192.png", render(192, { scale: 1, border: true })],
  ["pwa-512x512.png", render(512, { scale: 1, border: true })],
  ["maskable-512x512.png", render(512, { scale: 0.72, border: false })],
  ["apple-touch-icon-180x180.png", render(180, { scale: 0.86, border: false })],
];
for (const [name, data] of outputs) {
  writeFileSync(join(OUT_DIR, name), data);
  console.log(`wrote ${name} (${data.length} bytes)`);
}
writeFileSync(join(OUT_DIR, "favicon.svg"), FAVICON_SVG);
console.log("wrote favicon.svg");
