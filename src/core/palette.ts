/**
 * The ground sampled from the cover (spec §4.3): the scrim's two tinted stops and the colour
 * the browser paints its own bands with (status bar, overscroll). Dark and light sample the
 * cover to different ends of the scale.
 */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h, s, l];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { if (t < 0) { t += 1; } if (t > 1) { t -= 1; }
    if (t < 1 / 6) { return p + (q - p) * 6 * t; } if (t < 1 / 2) { return q; } if (t < 2 / 3) { return p + (q - p) * (2 / 3 - t) * 6; } return p; };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

/**
 * The aurora's three colours: the cover's own, not one hue turned around the wheel. The picture's
 * coloured pixels are counted by hue (20° bins, weighted by how saturated and how mid-toned they
 * are); the strongest hue is the first colour, the next two are the strongest that stand at least
 * 35° from those already taken and fill at least a hundredth of the picture — a yellow cover with
 * a red ladder gives yellow and red. Most covers have one colour to give: the others are then its
 * neighbours on the wheel, 40° one way and 35° the other. A cover with no colour to speak of (a
 * black-and-white photograph) starts from the hue of its faint tint.
 * Every colour is brought to the same luminance, whatever its hue: at one lightness yellow is six
 * times as bright as blue, and the words over a yellow cover's aurora were hard to read.
 */
const BIN = 20, BINS = 360 / BIN, APART = 35, N_HUE = 32;
const lin = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const luminance = (rgb: [number, number, number]) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
/** the colour of a hue at a set saturation whose luminance is `y`: lightness found by halving */
function atLuminance(hue: number, sat: number, y: number): string {
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (luminance(hslToRgb(hue / 360, sat, mid)) < y) { lo = mid; } else { hi = mid; } }
  return `hsl(${hue} ${Math.round(sat * 100)}% ${Math.round((lo + hi) * 50)}%)`;
}
function auroraHues(data: Uint8ClampedArray, fallback: number): number[] {
  const w = new Array<number>(BINS).fill(0), x = new Array<number>(BINS).fill(0), y = new Array<number>(BINS).fill(0);
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (s < 0.2 || l < 0.12 || l > 0.9) { continue; }
    const k = s * (1 - Math.abs(l - 0.5) * 1.4), b = Math.min(BINS - 1, Math.floor(h * 360 / BIN)), a = h * 2 * Math.PI;
    w[b] += k; x[b] += Math.cos(a) * k; y[b] += Math.sin(a) * k;
  }
  const hueOf = (b: number) => (Math.round(Math.atan2(y[b], x[b]) * 180 / Math.PI) + 360) % 360;
  const far = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  const out: number[] = [];
  const order = w.map((_v, b) => b).sort((a, b) => w[b] - w[a]);
  for (const b of order) {
    if (out.length === 3 || w[b] / n < 0.01) { break; }   // a hundredth of the picture, counted by weight
    const h = hueOf(b);
    if (out.every(o => far(o, h) >= APART)) { out.push(h); }
  }
  const first = out.length ? out[0] : fallback;
  if (!out.length) { out.push(first); }
  // one colour, or two: the missing ones are neighbours of the first, kept clear of the second
  for (const step of [40, 325, 75, 290]) { if (out.length === 3) { break; } const h = (first + step) % 360; if (out.every(o => far(o, h) >= 30)) { out.push(h); } }
  return out;
}

let lastUrl = '';
let lastLight: boolean | null = null;

export function sampleCover(url: string, light: boolean): void {
  if (!url) { return; }
  if (url === lastUrl && light === lastLight) { return; }
  lastUrl = url; lastLight = light;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const n = 16;
      const cv = document.createElement('canvas'); cv.width = n; cv.height = n;
      const ctx = cv.getContext('2d'); if (!ctx) { return; }
      ctx.drawImage(img, 0, 0, n, n);
      const data = ctx.getImageData(0, 0, n, n).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (l < 24 || l > 230) { continue; }
        r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
      }
      // the aurora's colours from a finer picture: an accent is a few pixels of sixteen by sixteen. On paper they are multiplied in: lighter
      const aurora = (fallback: number) => {
        const fine = document.createElement('canvas'); fine.width = N_HUE; fine.height = N_HUE;
        const fctx = fine.getContext('2d'); if (!fctx) { return; }
        fctx.drawImage(img, 0, 0, N_HUE, N_HUE);
        auroraHues(fctx.getImageData(0, 0, N_HUE, N_HUE).data, fallback).forEach((hue, i) => document.documentElement.style.setProperty('--au-' + (i + 1), atLuminance(hue, light ? 0.6 : 0.8, light ? 0.42 : 0.2)));
      };
      if (!count) { aurora(210); return; }   // a cover all white or all black: nothing to tint the ground with, the aurora still has its colours
      const hsl = rgbToHsl(r / count, g / count, b / count);
      const h = Math.round(hsl[0] * 360);
      const s = Math.round(Math.min(0.16, Math.max(0.05, hsl[1])) * 100);
      const root = document.documentElement.style;
      root.setProperty('--art-h', String(h));
      aurora(h);
      root.setProperty('--art-1', `hsl(${h}, ${light ? Math.min(s, 22) : s}%, ${light ? 96 : 24}%)`);
      root.setProperty('--art-2', `hsl(${h}, ${light ? Math.min(s, 22) : s}%, ${light ? 93 : 17}%)`);
      const art2 = hslToRgb(h / 360, (light ? Math.min(s, 22) : s) / 100, light ? 0.94 : 0.17);
      const glass = light ? [250, 248, 245] : [10, 12, 15];
      const mix = art2.map((c, i) => Math.round(glass[i] * 0.9 + c * 0.1));
      const css = 'rgb(' + mix.join(',') + ')';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) { meta.setAttribute('content', css); }
      document.documentElement.style.backgroundColor = css;
      root.setProperty('--aw-band', css);
    } catch { /* cross-origin taint: the fixed scrim stays */ }
  };
  // a distinct URL for the CORS request, so Safari does not reuse the plain <img> load
  img.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'aw=palette';
}
