import type { Settings } from '../types';

/** Colours used when a business has not chosen any. */
export const DEFAULT_DARK = '#0e3b2e';
export const DEFAULT_ACCENT = '#2ecc71';

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0) as RGB;
}
export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}
export function luminance(hex: string): number {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** Makes sure white text stays readable on the dark colour. */
export function safeDark(hex: string): string {
  let c = isHex(hex) ? hex : DEFAULT_DARK;
  for (let i = 0; i < 12 && contrast(c, '#ffffff') < 7; i++) c = mix(c, '#000000', 0.15);
  return c;
}

export interface Palette {
  dark: string;
  accent: string;
}

export function paletteOf(s: Pick<Settings, 'brandDark' | 'brandAccent'>): Palette {
  return { dark: safeDark(s.brandDark ?? DEFAULT_DARK), accent: isHex(s.brandAccent) ? s.brandAccent : DEFAULT_ACCENT };
}

const rgbStr = (hex: string) => hexToRgb(hex).join(',');

/** All the colour variables the styles use, worked out from two brand colours. */
export function themeVars({ dark, accent }: Palette): Record<string, string> {
  const onLeaf = luminance(accent) > 0.3 ? mix(dark, '#000000', 0.45) : '#ffffff';
  return {
    '--forest': dark,
    '--forest-2': mix(dark, accent, 0.3),
    '--forest-3': mix(dark, '#000000', 0.22),
    '--forest-rgb': rgbStr(dark),
    '--leaf': accent,
    '--leaf-2': mix(accent, '#ffffff', 0.28),
    '--leaf-rgb': rgbStr(accent),
    '--on-leaf': onLeaf,
    '--mint': mix(accent, '#ffffff', 0.9),
    '--mint-2': mix(accent, '#ffffff', 0.8),
    '--soft': mix(accent, '#ffffff', 0.78),
    '--leaf-ink': luminance(accent) > 0.45 ? mix(accent, '#000000', 0.55) : accent
  };
}

export function applyTheme(s: Pick<Settings, 'brandDark' | 'brandAccent'>) {
  const p = paletteOf(s);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(p))) root.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.dark);
}

// ---------------------------------------------------------------------------------------------
// Brand remembered on this device, so the sign-in page looks like the business that uses it.
// ---------------------------------------------------------------------------------------------
export type Brand = Pick<Settings, 'companyName' | 'logo' | 'logoOnDark' | 'logoRatio' | 'brandDark' | 'brandAccent'>;
const BRAND_KEY = 'od-brand';

export function rememberBrand(s: Brand) {
  const b: Brand = { companyName: s.companyName, logo: s.logo, logoOnDark: s.logoOnDark, logoRatio: s.logoRatio, brandDark: s.brandDark, brandAccent: s.brandAccent };
  try {
    localStorage.setItem(BRAND_KEY, JSON.stringify(b));
  } catch {
    /* storage full: the sign-in page just stays plain */
  }
}
export function rememberedBrand(): Brand | null {
  try {
    return JSON.parse(localStorage.getItem(BRAND_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function forgetBrand() {
  localStorage.removeItem(BRAND_KEY);
}

// ---------------------------------------------------------------------------------------------
// Logo upload: shrink, measure, and pick brand colours from it.
// ---------------------------------------------------------------------------------------------
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export interface LogoInfo {
  logo: string;
  logoRatio: number;
  logoOnDark: boolean;
  dark: string;
  accent: string;
}

export async function readLogo(file: File): Promise<LogoInfo> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await loadImage(src);
  const w0 = img.naturalWidth || 600;
  const h0 = img.naturalHeight || 200;
  const scale = Math.min(1, 640 / w0, 320 / h0);
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const logo = canvas.toDataURL('image/png');
  const { data } = ctx.getImageData(0, 0, w, h);

  // Look at the visible pixels only.
  let lumSum = 0;
  let alphaSum = 0;
  const buckets = new Map<number, { w: number; r: number; g: number; b: number }>();
  let darkest: RGB = [255, 255, 255];
  const step = Math.max(1, Math.floor((w * h) / 20000)) * 4;
  for (let i = 0; i < data.length; i += step) {
    const a = data[i + 3] / 255;
    if (a < 0.5) continue;
    const rgb: RGB = [data[i], data[i + 1], data[i + 2]];
    const hex = rgbToHex(rgb);
    lumSum += luminance(hex) * a;
    alphaSum += a;
    if (luminance(hex) < luminance(rgbToHex(darkest))) darkest = rgb;
    const [hue, sat, l] = rgbToHsl(rgb);
    if (sat < 0.25 || l < 0.08 || l > 0.94) continue;
    const key = Math.round(hue / 24) % 15;
    const cur = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
    const wt = sat * a;
    buckets.set(key, { w: cur.w + wt, r: cur.r + rgb[0] * wt, g: cur.g + rgb[1] * wt, b: cur.b + rgb[2] * wt });
  }
  const avgLum = alphaSum ? lumSum / alphaSum : 0.5;
  const top = [...buckets.values()].sort((a, b) => b.w - a.w)[0];

  let accent = DEFAULT_ACCENT;
  let dark = '#1f2a37';
  if (top && top.w > 0) {
    accent = rgbToHex([top.r / top.w, top.g / top.w, top.b / top.w]);
    const [hue, sat] = rgbToHsl(hexToRgb(accent));
    dark = hslToHex(hue, Math.min(0.65, Math.max(0.35, sat)), 0.16);
    // A logo that is mostly one dark colour: use that colour itself as the main colour.
    const d = rgbToHex(darkest);
    if (luminance(d) < 0.08 && rgbToHsl(darkest)[1] > 0.3) dark = d;
  } else if (luminance(rgbToHex(darkest)) < 0.1) {
    dark = rgbToHex(darkest);
    accent = '#3b82f6';
  }
  return { logo, logoRatio: w / h, logoOnDark: avgLum > 0.6, dark: safeDark(dark), accent };
}

export async function logoSize(src: string): Promise<number> {
  try {
    const img = await loadImage(src);
    return (img.naturalWidth || 1) / (img.naturalHeight || 1);
  } catch {
    return 3;
  }
}

export const PRESETS: Palette[] = [
  { dark: '#0e3b2e', accent: '#2ecc71' },
  { dark: '#0f2a4a', accent: '#3b82f6' },
  { dark: '#3b0d2e', accent: '#ec4899' },
  { dark: '#3a1d06', accent: '#f59e0b' },
  { dark: '#2a1458', accent: '#8b5cf6' },
  { dark: '#3d0b0b', accent: '#ef4444' },
  { dark: '#0b3640', accent: '#14b8a6' },
  { dark: '#111827', accent: '#facc15' }
];
