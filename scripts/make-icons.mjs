// Génère les icônes PNG de la PWA sans dépendance (encodeur PNG minimal).
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const BG = [0x12, 0x12, 0x11];
const AMBER = [0xe8, 0xa3, 0x3d];
const WHITE = [0xf2, 0xef, 0xe8];

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

function png(size, scale) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / (size / 2) / scale;
      let col = BG;
      if (d < 0.62 && d > 0.52) col = WHITE; // anneau du déclencheur
      else if (d <= 0.44) col = AMBER; // disque ambre
      // lamelles stylisées : rayons sombres dans le disque
      if (d <= 0.44 && d > 0.16) {
        const a = Math.atan2(y - c, x - c);
        if (Math.abs(Math.sin(a * 3)) < 0.06) col = BG;
      }
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', png(192, 1));
writeFileSync('public/icon-512.png', png(512, 1));
writeFileSync('public/icon-maskable-512.png', png(512, 0.75));
writeFileSync('public/apple-touch-icon.png', png(180, 0.9));
writeFileSync(
  'public/icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#121211"/><circle cx="32" cy="32" r="18" fill="none" stroke="#F2EFE8" stroke-width="3"/><circle cx="32" cy="32" r="13" fill="#E8A33D"/></svg>`,
);
console.log('Icônes générées dans public/');

// Icônes Android (projet Capacitor), si le dossier existe
import { existsSync } from 'node:fs';
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const densites = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(densites)) {
    const dir = `${res}/mipmap-${d}`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/ic_launcher.png`, png(Math.round(48 * k), 0.95));
    writeFileSync(`${dir}/ic_launcher_round.png`, png(Math.round(48 * k), 0.95));
    // premier plan adaptatif 108 dp, dessin dans la zone sûre (66 dp)
    writeFileSync(`${dir}/ic_launcher_foreground.png`, png(Math.round(108 * k), 0.6));
  }
  writeFileSync(
    `${res}/values/ic_launcher_background.xml`,
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#121211</color>\n</resources>\n',
  );
  console.log('Icônes Android générées');
}
