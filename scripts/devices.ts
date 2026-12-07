/**
 * Rozměry zařízení Apple pro spouštěcí obrazovky (apple-touch-startup-image).
 * w × h jsou CSS pixely na výšku, dpr je poměr pixelů.
 */
export interface Device {
  w: number;
  h: number;
  dpr: number;
  /** iPad: generovat i na šířku. */
  landscape?: boolean;
}

export const DEVICES: Device[] = [
  // iPhone
  { w: 440, h: 956, dpr: 3 },
  { w: 430, h: 932, dpr: 3 },
  { w: 428, h: 926, dpr: 3 },
  { w: 414, h: 896, dpr: 3 },
  { w: 414, h: 896, dpr: 2 },
  { w: 414, h: 736, dpr: 3 },
  { w: 402, h: 874, dpr: 3 },
  { w: 393, h: 852, dpr: 3 },
  { w: 390, h: 844, dpr: 3 },
  { w: 375, h: 812, dpr: 3 },
  { w: 375, h: 667, dpr: 2 },
  { w: 360, h: 780, dpr: 3 },
  { w: 320, h: 568, dpr: 2 },
  // iPad
  { w: 1032, h: 1376, dpr: 2, landscape: true },
  { w: 1024, h: 1366, dpr: 2, landscape: true },
  { w: 834, h: 1210, dpr: 2, landscape: true },
  { w: 834, h: 1194, dpr: 2, landscape: true },
  { w: 820, h: 1180, dpr: 2, landscape: true },
  { w: 810, h: 1080, dpr: 2, landscape: true },
  { w: 768, h: 1024, dpr: 2, landscape: true },
  { w: 744, h: 1133, dpr: 2, landscape: true },
];

export const SPLASH_BG = { light: '#f2f2f7', dark: '#000000' } as const;
export type SplashTheme = keyof typeof SPLASH_BG;

export interface SplashImage {
  file: string;
  /** Rozměry obrázku v pixelech. */
  width: number;
  height: number;
  media: string;
  theme: SplashTheme;
}

/** Seznam všech spouštěcích obrázků včetně media query pro <link>. */
export function splashImages(): SplashImage[] {
  const out: SplashImage[] = [];
  for (const d of DEVICES) {
    const orients: ('portrait' | 'landscape')[] = d.landscape ? ['portrait', 'landscape'] : ['portrait'];
    for (const o of orients) {
      for (const theme of ['light', 'dark'] as SplashTheme[]) {
        const pw = d.w * d.dpr;
        const ph = d.h * d.dpr;
        const [width, height] = o === 'portrait' ? [pw, ph] : [ph, pw];
        out.push({
          file: `splash/${theme}-${width}x${height}.png`,
          width,
          height,
          theme,
          media:
            `(device-width: ${d.w}px) and (device-height: ${d.h}px) and ` +
            `(-webkit-device-pixel-ratio: ${d.dpr}) and (orientation: ${o}) and ` +
            `(prefers-color-scheme: ${theme})`,
        });
      }
    }
  }
  // Stejné rozlišení může mít víc zařízení – soubor stačí jeden, odkazy zůstávají všechny.
  return out;
}
