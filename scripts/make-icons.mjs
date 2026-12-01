import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const DESIGN = 512;

function render(size, { maskable = false } = {}) {
  const S = 4;
  const W = size * S;
  const px = Buffer.alloc(W * W * 4);
  const scale = W / DESIGN;
  const inset = maskable ? 46 : 0;

  const blend = (x, y, r, g, b, a = 1) => {
    const i = (y * W + x) * 4;
    px[i] = Math.round(px[i] * (1 - a) + r * a);
    px[i + 1] = Math.round(px[i + 1] * (1 - a) + g * a);
    px[i + 2] = Math.round(px[i + 2] * (1 - a) + b * a);
    px[i + 3] = 255;
  };

  const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + r), x1 - r);
    const cy = Math.min(Math.max(y, y0 + r), y1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };

  const roundRect = (x0, y0, x1, y1, r, color) => {
    for (let y = Math.floor(y0 * scale); y < Math.ceil(y1 * scale); y++) {
      for (let x = Math.floor(x0 * scale); x < Math.ceil(x1 * scale); x++) {
        if (inRoundRect(x, y, x0 * scale, y0 * scale, x1 * scale, y1 * scale, r * scale)) {
          blend(x, y, color[0], color[1], color[2], color[3] ?? 1);
        }
      }
    }
  };

  const disc = (cx, cy, radius, color, soft = false) => {
    const rp = radius * scale;
    const cxp = cx * scale;
    const cyp = cy * scale;
    for (let y = Math.floor(cyp - rp); y < Math.ceil(cyp + rp); y++) {
      for (let x = Math.floor(cxp - rp); x < Math.ceil(cxp + rp); x++) {
        const d = Math.hypot(x - cxp, y - cyp);
        if (d <= rp) {
          const a = soft ? color[3] * (1 - d / rp) ** 2 : color[3] ?? 1;
          blend(x, y, color[0], color[1], color[2], a);
        }
      }
    }
  };

  const line = (x0, y0, x1, y1, width, color) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * scale * 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width / 2, color);
    }
  };

  // Background
  const bg = [11, 27, 58];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) blend(x, y, bg[0], bg[1], bg[2], 1);
  if (!maskable) {
    // subtle vignette ridge
    disc(256, 300, 250, [18, 40, 79, 0.55], true);
  }

  // Glow
  disc(256, 300, 190 + inset, [224, 138, 30, 0.35], true);
  disc(256, 300, 120, [245, 185, 66, 0.4], true);

  // Lantern geometry (512 design space), shrunk for maskable
  const s = maskable ? 0.82 : 1;
  const ox = 256;
  const oy = 256;
  const T = (v) => oy + (v - 256) * s;
  const X = (v) => ox + (v - 256) * s;

  // Handle
  for (let a = 0; a <= 180; a += 1) {
    const rad = (Math.PI * (180 + a)) / 180;
    const hx = X(256 + Math.cos(rad) * 46);
    const hy = T(178 + Math.sin(rad) * 46);
    disc(hx, hy, 5 * s, [201, 162, 39, 1]);
  }
  // Top ring + cap
  disc(X(256), T(176), 9 * s, [201, 162, 39, 1]);
  roundRect(X(176), T(192), X(336), T(222), 10 * s, [201, 162, 39, 1]);
  roundRect(X(188), T(220), X(324), T(232), 5 * s, [168, 135, 28, 1]);

  // Body
  roundRect(X(190), T(232), X(322), T(392), 26 * s, [224, 138, 30, 1]);
  // Glass
  roundRect(X(204), T(246), X(308), T(378), 16 * s, [255, 243, 208, 1]);
  // Inner warm gradient approximation
  for (let y = Math.floor(T(246) * scale); y < Math.ceil(T(378) * scale); y++) {
    for (let x = Math.floor(X(204) * scale); x < Math.ceil(X(308) * scale); x++) {
      if (inRoundRect(x, y, X(204) * scale, T(246) * scale, X(308) * scale, T(378) * scale, 16 * s * scale)) {
        const t = (y - T(246) * scale) / ((T(378) - T(246)) * scale);
        blend(x, y, 255, Math.round(247 - t * 30), Math.round(232 - t * 60), 0.55);
      }
    }
  }
  // Flame
  disc(X(256), T(318), 20 * s, [255, 214, 130, 0.95], true);
  disc(X(256), T(316), 10 * s, [255, 250, 236, 0.95]);

  // Mullions
  line(X(256), T(246), X(256), T(378), 4 * s, [201, 162, 39, 0.85]);
  line(X(204), T(312), X(308), T(312), 4 * s, [201, 162, 39, 0.5]);

  // Base
  roundRect(X(196), T(388), X(316), T(404), 8 * s, [201, 162, 39, 1]);
  roundRect(X(210), T(404), X(302), T(414), 5 * s, [168, 135, 28, 1]);

  // Gold ticks
  roundRect(28, 28, 76, 34, 4, [201, 162, 39, 0.7]);
  roundRect(436, 28, 484, 34, 4, [201, 162, 39, 0.7]);
  roundRect(28, 478, 76, 484, 4, [201, 162, 39, 0.7]);
  roundRect(436, 478, 484, 484, 4, [201, 162, 39, 0.7]);

  // Downsample
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < S; dy++) {
        for (let dx = 0; dx < S; dx++) {
          const i = ((y * S + dy) * W + (x * S + dx)) * 4;
          r += px[i];
          g += px[i + 1];
          b += px[i + 2];
        }
      }
      const n = S * S;
      const o = (y * size + x) * 4;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
      out[o + 3] = 255;
    }
  }
  return encodePng(size, size, out);
}

const root = resolve(process.cwd(), 'public/icons');
mkdirSync(root, { recursive: true });
const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
];
for (const t of targets) {
  const png = render(t.size, { maskable: t.maskable });
  writeFileSync(resolve(root, t.file), png);
  console.log('wrote', t.file, png.length, 'bytes');
}
void dirname;
