/**
 * Vygeneruje ikony a spouštěcí obrazovky do public/.
 * Spuštění: npm run gen:icons  (stačí jednou, výsledek je v gitu)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SPLASH_BG, splashImages } from './devices';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

/** Číslice jako tahy (nezávislé na fontech). Souřadnice relativně ke středu buňky. */
function digitPath(d: number, cx: number, cy: number): string {
  const p = (x: number, y: number) => `${cx + x} ${cy + y}`;
  switch (d) {
    case 1:
      return `M${p(-28, -38)} L${p(6, -62)} L${p(6, 62)}`;
    case 7:
      return `M${p(-42, -60)} L${p(42, -60)} L${p(-8, 62)}`;
    case 4:
      return `M${p(22, 62)} L${p(22, -62)} L${p(-46, 26)} L${p(48, 26)}`;
    case 9:
      return (
        `M${p(40, -22)} A40 40 0 1 0 ${p(40, -21)} ` +
        `M${p(40, -24)} L${p(40, 18)} Q${p(40, 62)} ${p(0, 62)} L${p(-30, 62)}`
      );
    default:
      return '';
  }
}

/**
 * Ikona 1024 × 1024. scale zmenší desku (pro maskable ikonu, kde se okraje ořezávají).
 * rounded = zaoblené pozadí (favicon); iOS si rohy zaobluje samo.
 */
function iconSvg({ scale = 1, rounded = false } = {}): string {
  const S = 1024;
  const size = 640 * scale;
  const x0 = (S - size) / 2;
  const cell = size / 3;
  const sw = 34 * scale;
  const glyph = (d: number, col: number, row: number, color: string) =>
    `<path d="${digitPath(d, 0, 0)}" transform="translate(${x0 + cell * (col + 0.5)} ${x0 + cell * (row + 0.5)}) scale(${scale})" ` +
    `fill="none" stroke="${color}" stroke-width="${34}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const thin = [1, 2]
    .map(
      (k) =>
        `<line x1="${x0 + cell * k}" y1="${x0}" x2="${x0 + cell * k}" y2="${x0 + size}"/>` +
        `<line x1="${x0}" y1="${x0 + cell * k}" x2="${x0 + size}" y2="${x0 + cell * k}"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2f8cff"/>
      <stop offset="1" stop-color="#5e5ce6"/>
    </linearGradient>
    <clipPath id="board"><rect x="${x0}" y="${x0}" width="${size}" height="${size}" rx="${56 * scale}"/></clipPath>
  </defs>
  <rect width="${S}" height="${S}" rx="${rounded ? 228 : 0}" fill="url(#bg)"/>
  <rect x="${x0}" y="${x0}" width="${size}" height="${size}" rx="${56 * scale}" fill="#ffffff"/>
  <g clip-path="url(#board)">
    <rect x="${x0 + cell}" y="${x0 + cell}" width="${cell}" height="${cell}" fill="#dce9ff"/>
    <g stroke="#1c1c1e" stroke-opacity="0.85" stroke-width="${sw * 0.5}">${thin}</g>
  </g>
  ${glyph(1, 0, 0, '#1c1c1e')}
  ${glyph(7, 2, 0, '#1c1c1e')}
  ${glyph(9, 1, 1, '#0a6cff')}
  ${glyph(4, 0, 2, '#0a6cff')}
</svg>`;
}

async function png(svg: string, size: number, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
}

async function main() {
  const plain = iconSvg();
  mkdirSync(pub, { recursive: true });
  writeFileSync(join(pub, 'favicon.svg'), iconSvg({ rounded: true }));
  await png(plain, 180, join(pub, 'apple-touch-icon.png'));
  await png(plain, 192, join(pub, 'icons/icon-192.png'));
  await png(plain, 512, join(pub, 'icons/icon-512.png'));
  await png(iconSvg({ scale: 0.78 }), 512, join(pub, 'icons/maskable-512.png'));

  // Spouštěcí obrazovky: ikona uprostřed na barvě pozadí aplikace.
  const done = new Set<string>();
  for (const img of splashImages()) {
    if (done.has(img.file)) continue;
    done.add(img.file);
    const iconSize = Math.round(Math.min(img.width, img.height) * 0.26);
    const icon = await sharp(Buffer.from(iconSvg({ rounded: true })))
      .resize(iconSize, iconSize)
      .png()
      .toBuffer();
    const out = join(pub, img.file);
    mkdirSync(dirname(out), { recursive: true });
    await sharp({
      create: { width: img.width, height: img.height, channels: 3, background: SPLASH_BG[img.theme] },
    })
      .composite([{ input: icon, gravity: 'center' }])
      .png({ compressionLevel: 9, palette: true })
      .toFile(out);
  }
  console.log(`Ikony hotové, spouštěcích obrazovek: ${done.size}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
