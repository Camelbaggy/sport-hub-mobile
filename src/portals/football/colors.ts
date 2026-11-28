import type {
  ResolvedMatchColors,
  StyledTeamColor,
  TeamColorInput,
  TeamColorSource,
} from './types';

export const SEUIL_DE = 25.0;
export const SEUIL_TEXTE = 4.5;
export const LUM_BLANC = 0.85;
export const LUM_NOIR = 0.04;
export const NEUTRE_DOM = '#38bdf8';
export const NEUTRE_EXT = '#f43f5e';
export const FONDS_PAGE: readonly string[] = ['#151c28', '#0b0f17', '#202b3d'];
export const BORDS: readonly string[] = ['#e2e8f0', '#7c8799', '#1e293b'];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(hex: unknown): string | null {
  if (typeof hex !== 'string' || !HEX_RE.test(hex)) {
    return null;
  }
  return hex.toLowerCase();
}

export function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function clampByte(x: number): number {
  return Math.max(0, Math.min(255, Math.trunc(x + 0.5)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number): string => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function linearizeChannel(v: number): number {
  const s = v / 255.0;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = la >= lb ? la : lb;
  const lo = la >= lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lr = linearizeChannel(r);
  const lg = linearizeChannel(g);
  const lb = linearizeChannel(b);
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb;
  const z = (0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb) / 1.08883;

  const f = (t: number): number =>
    t > 216.0 / 24389.0 ? Math.pow(t, 1.0 / 3.0) : ((24389.0 / 27.0) * t + 16.0) / 116.0;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)];
}

export function deltaE76(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const [l1, a1, bb1] = rgbToLab(r1, g1, b1);
  const [l2, a2, bb2] = rgbToLab(r2, g2, b2);
  const dl = l1 - l2;
  const da = a1 - a2;
  const db = bb1 - bb2;
  return Math.sqrt(dl * dl + da * da + db * db);
}

export function blendHex(fromHex: string, toHex: string, t: number): string {
  const [r0, g0, b0] = hexToRgb(fromHex);
  const [r1, g1, b1] = hexToRgb(toHex);
  return rgbToHex(r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t);
}

export function pickTextColor(fond: string): '#ffffff' | '#000000' {
  return contrastRatio('#ffffff', fond) >= contrastRatio('#000000', fond)
    ? '#ffffff'
    : '#000000';
}

function isDarkPage(fondsPage: readonly string[]): boolean {
  if (fondsPage.length === 0) {
    return true;
  }
  let sum = 0;
  for (const f of fondsPage) {
    sum += relativeLuminance(f);
  }
  return sum / fondsPage.length < 0.5;
}

export function pickBorderColor(
  fond: string,
  fondsPage: readonly string[] = FONDS_PAGE,
): string | null {
  const lum = relativeLuminance(fond);
  if (!(lum > LUM_BLANC || lum < LUM_NOIR)) {
    return null;
  }
  const pages = fondsPage.length > 0 ? fondsPage : FONDS_PAGE;
  let best = BORDS[0];
  let score = -1.0;
  for (const b of BORDS) {
    let minPage = Infinity;
    for (const p of pages) {
      const c = contrastRatio(b, p);
      if (c < minPage) {
        minPage = c;
      }
    }
    const s = Math.min(contrastRatio(b, fond), minPage);
    if (s > score + 1e-9) {
      best = b;
      score = s;
    }
  }
  return best;
}

export function pickInkColor(
  fond: string,
  fondsPage: readonly string[] = FONDS_PAGE,
): string {
  const pages = fondsPage.length > 0 ? fondsPage : FONDS_PAGE;
  const target = isDarkPage(pages) ? '#ffffff' : '#000000';
  for (let k = 0; k <= 20; k += 1) {
    const t = k / 20.0;
    const c = blendHex(fond, target, t);
    let minContrast = Infinity;
    for (const p of pages) {
      const ct = contrastRatio(c, p);
      if (ct < minContrast) {
        minContrast = ct;
      }
    }
    if (minContrast >= SEUIL_TEXTE) {
      return c;
    }
  }
  return target;
}

export function styleTeamColor(
  fond: string,
  source: TeamColorSource,
  fondsPage: readonly string[] = FONDS_PAGE,
): StyledTeamColor {
  const pages = fondsPage.length > 0 ? fondsPage : FONDS_PAGE;
  const normalized = normalizeHex(fond) ?? NEUTRE_DOM;
  return {
    fond: normalized,
    texte: pickTextColor(normalized),
    bord: pickBorderColor(normalized, pages),
    encre: pickInkColor(normalized, pages),
    source,
  };
}

function chooseInitialColor(
  team: TeamColorInput | null | undefined,
  neutral: string,
): [string, TeamColorSource] {
  const maillot = normalizeHex(team?.maillot);
  if (maillot) {
    return [maillot, 'maillot'];
  }
  const principale = normalizeHex(team?.principale);
  if (principale) {
    return [principale, 'club'];
  }
  return [neutral, 'neutre'];
}

export function resolveMatchColors(
  dom: TeamColorInput | null | undefined,
  ext: TeamColorInput | null | undefined,
  fondsPage: readonly string[] = FONDS_PAGE,
  seuil: number = SEUIL_DE,
): ResolvedMatchColors {
  const pages = fondsPage.length > 0 ? fondsPage : FONDS_PAGE;
  const [h, hs] = chooseInitialColor(dom, NEUTRE_DOM);
  let [a, as] = chooseInitialColor(ext, NEUTRE_EXT);

  const conflit = deltaE76(h, a) < seuil;
  if (conflit) {
    const candidates: Array<[string, TeamColorSource]> = [];
    const secondaire = normalizeHex(ext?.secondaire);
    if (secondaire) {
      candidates.push([secondaire, 'secondaire']);
    }
    candidates.push([NEUTRE_EXT, 'neutre'], [NEUTRE_DOM, 'neutre']);
    for (const [hex, src] of candidates) {
      if (deltaE76(h, hex) >= seuil) {
        a = hex;
        as = src;
        break;
      }
    }
  }

  return {
    dom: styleTeamColor(h, hs, pages),
    ext: styleTeamColor(a, as, pages),
    conflit,
  };
}
