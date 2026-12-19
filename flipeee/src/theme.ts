import type { AppSettings } from "./types";

type Scheme = Record<string, string>;

// フォールバック（Teal）ライトスキーム
const LIGHT: Scheme = {
  primary: "#00696E",
  "on-primary": "#FFFFFF",
  "primary-container": "#9CF1F6",
  "on-primary-container": "#002022",
  secondary: "#4D6263",
  "on-secondary": "#FFFFFF",
  "secondary-container": "#CCE8E9",
  "on-secondary-container": "#051F20",
  tertiary: "#3F5F8E",
  "on-tertiary": "#FFFFFF",
  "tertiary-container": "#D2E4FF",
  "on-tertiary-container": "#001C3B",
  surface: "#F4FBFB",
  "surface-container-low": "#EEF5F5",
  "surface-container": "#E8EFEF",
  "surface-container-high": "#E2EAEA",
  "surface-container-highest": "#DDE4E4",
  "on-surface": "#161D1D",
  "on-surface-variant": "#3F4948",
  outline: "#6F7979",
  "outline-variant": "#BEC8C8",
  "inverse-surface": "#2B3232",
  "inverse-on-surface": "#ECF2F2",
  "inverse-primary": "#80D5DA",
  error: "#B3261E",
  "on-error": "#FFFFFF",
  "error-container": "#F9DEDC",
  "on-error-container": "#410E0B",
};

// フォールバック（Teal）ダークスキーム
const DARK: Scheme = {
  primary: "#83D4D8",
  "on-primary": "#063639",
  "primary-container": "#0B4F52",
  "on-primary-container": "#9FF0F5",
  secondary: "#B3CBCC",
  "on-secondary": "#1E3334",
  "secondary-container": "#354A4C",
  "on-secondary-container": "#CFE7E8",
  tertiary: "#A8C7F0",
  "on-tertiary": "#08294C",
  "tertiary-container": "#38485A",
  "on-tertiary-container": "#D3E4FA",
  surface: "#0D1515",
  "surface-container-low": "#161D1D",
  "surface-container": "#1A2121",
  "surface-container-high": "#252B2B",
  "surface-container-highest": "#2F3636",
  "on-surface": "#DCE4E4",
  "on-surface-variant": "#B7CACB",
  outline: "#819495",
  "outline-variant": "#394A4B",
  "inverse-surface": "#DCE4E4",
  "inverse-on-surface": "#2B3232",
  "inverse-primary": "#00696E",
  error: "#F2B8B5",
  "on-error": "#601410",
  "error-container": "#8C1D18",
  "on-error-container": "#F9DEDC",
};

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0, g = 0, b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

function readableOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 150 ? "#0B1515" : "#FFFFFF";
}

// シードカラーから簡易的なM3スキームを生成する
function makeScheme(seed: string, dark: boolean): Scheme {
  const [r, g, b] = hexToRgb(seed);
  const [h, s] = rgbToHsl(r, g, b);
  const hue = h;
  const sat = Math.max(28, Math.min(82, s));
  const primary = dark ? hslToHex(hue, sat, 74) : hslToHex(hue, sat, 34);
  const secondary = dark ? hslToHex(hue, 18, 80) : hslToHex(hue, 18, 40);
  const tertiaryHue = hue + 55;
  const tertiary = dark ? hslToHex(tertiaryHue, 30, 80) : hslToHex(tertiaryHue, 30, 40);
  const surface = dark ? hslToHex(hue, 12, 7) : hslToHex(hue, 22, 98);
  return {
    primary,
    "on-primary": readableOn(primary),
    "primary-container": dark ? hslToHex(hue, sat, 24) : hslToHex(hue, sat, 88),
    "on-primary-container": dark ? hslToHex(hue, sat, 90) : hslToHex(hue, sat, 12),
    secondary,
    "on-secondary": readableOn(secondary),
    "secondary-container": dark ? hslToHex(hue, 20, 28) : hslToHex(hue, 24, 88),
    "on-secondary-container": dark ? hslToHex(hue, 20, 90) : hslToHex(hue, 20, 12),
    tertiary,
    "on-tertiary": readableOn(tertiary),
    "tertiary-container": dark ? hslToHex(tertiaryHue, 24, 28) : hslToHex(tertiaryHue, 60, 88),
    "on-tertiary-container": dark ? hslToHex(tertiaryHue, 30, 90) : hslToHex(tertiaryHue, 30, 12),
    surface,
    "surface-container-low": dark ? hslToHex(hue, 12, 11) : hslToHex(hue, 22, 96),
    "surface-container": dark ? hslToHex(hue, 12, 13) : hslToHex(hue, 22, 94),
    "surface-container-high": dark ? hslToHex(hue, 12, 17) : hslToHex(hue, 20, 92),
    "surface-container-highest": dark ? hslToHex(hue, 12, 21) : hslToHex(hue, 18, 90),
    "on-surface": dark ? hslToHex(hue, 12, 90) : hslToHex(hue, 14, 12),
    "on-surface-variant": dark ? hslToHex(hue, 10, 76) : hslToHex(hue, 8, 30),
    outline: dark ? hslToHex(hue, 8, 58) : hslToHex(hue, 8, 47),
    "outline-variant": dark ? hslToHex(hue, 10, 30) : hslToHex(hue, 10, 78),
    "inverse-surface": dark ? hslToHex(hue, 12, 90) : hslToHex(hue, 10, 18),
    "inverse-on-surface": dark ? hslToHex(hue, 12, 18) : hslToHex(hue, 20, 95),
    "inverse-primary": dark ? hslToHex(hue, sat, 34) : hslToHex(hue, sat, 75),
    error: dark ? "#F2B8B5" : "#B3261E",
    "on-error": dark ? "#601410" : "#FFFFFF",
    "error-container": dark ? "#8C1D18" : "#F9DEDC",
    "on-error-container": dark ? "#F9DEDC" : "#410E0B",
  };
}

function systemSeed(): string | null {
  try {
    const injected = (window as unknown as { __FLIPEEE_ACCENT__?: string }).__FLIPEEE_ACCENT__;
    if (injected && /^#?[0-9a-f]{6}$/i.test(injected)) return injected.startsWith("#") ? injected : "#" + injected;
    const css = getComputedStyle(document.documentElement).getPropertyValue("--system-accent-color").trim();
    if (/^#?[0-9a-f]{6}$/i.test(css)) return css.startsWith("#") ? css : "#" + css;
  } catch {
    // 取得できなければフォールバック
  }
  return null;
}

export function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveDark(mode: AppSettings["themeMode"]): boolean {
  return mode === "dark" || (mode === "auto" && prefersDark());
}

export function applyTheme(mode: AppSettings["themeMode"]): boolean {
  const dark = resolveDark(mode);
  const seed = systemSeed();
  const scheme = seed ? makeScheme(seed, dark) : (dark ? DARK : LIGHT);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  for (const [key, value] of Object.entries(scheme)) {
    root.style.setProperty(`--${key}`, value);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", scheme.surface);
  return dark;
}

export function watchSystemTheme(cb: () => void) {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", cb);
}
