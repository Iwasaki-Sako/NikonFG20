// Analyse de luminance pure (sans DOM) : mesure pondérée centrale et contraste.
import { MESURE } from './camera';

/** sRGB 0–255 → luminance linéaire 0–1. */
export function srgbVersLineaire(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const LUT = Array.from({ length: 256 }, (_, i) => srgbVersLineaire(i));

/** RGBA (ImageData) → luminance linéaire. */
export function luminanceDepuisRGBA(data: ArrayLike<number>, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    out[i] = 0.2126 * LUT[data[i * 4]] + 0.7152 * LUT[data[i * 4 + 1]] + 0.0722 * LUT[data[i * 4 + 2]];
  }
  return out;
}

export type NiveauContraste = 'faible' | 'moyen' | 'fort';

export interface Analyse {
  /** log2(Lc/Lg) : correction à ajouter à l'EV100 de la photo */
  correctionIL: number;
  contrasteIL: number;
  contraste: NiveauContraste;
  lc: number;
  lg: number;
  /** log2(mesure/centre) : sous-exposition du sujet au centre si l'on suit la mesure */
  sujetIL: number;
}

export function dansCercle(x: number, y: number, w: number, h: number): boolean {
  const r = (Math.min(w, h) * MESURE.diametreSurPetitCote) / 2;
  const dx = x + 0.5 - w / 2;
  const dy = y + 0.5 - h / 2;
  return dx * dx + dy * dy <= r * r;
}

function percentile(trie: Float32Array, p: number): number {
  const i = Math.min(trie.length - 1, Math.max(0, Math.round(p * (trie.length - 1))));
  return trie[i];
}

export function niveauContraste(il: number): NiveauContraste {
  return il < 3 ? 'faible' : il <= 5 ? 'moyen' : 'fort';
}

export function analyserLuminance(lum: Float32Array, w: number, h: number): Analyse {
  let sIn = 0, nIn = 0, sOut = 0, nOut = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = lum[y * w + x];
      if (dansCercle(x, y, w, h)) { sIn += v; nIn++; } else { sOut += v; nOut++; }
    }
  }
  const plancher = 1e-4;
  const mIn = nIn ? sIn / nIn : 0;
  const mOut = nOut ? sOut / nOut : mIn;
  const lc = Math.max(plancher, MESURE.poidsCentre * mIn + (1 - MESURE.poidsCentre) * mOut);
  const lg = Math.max(plancher, (sIn + sOut) / Math.max(1, nIn + nOut));
  const trie = Float32Array.from(lum).sort();
  const p5 = Math.max(plancher, percentile(trie, 0.05));
  const p95 = Math.max(plancher, percentile(trie, 0.95));
  const contrasteIL = Math.log2(p95 / p5);
  return { correctionIL: Math.log2(lc / lg), contrasteIL, contraste: niveauContraste(contrasteIL), lc, lg, sujetIL: Math.log2(lc / Math.max(plancher, mIn)) };
}

/**
 * Carte des zones : 1 = hautes lumières (> +2,5 IL / mesure), −1 = ombres bouchées (< −3,5 IL), 0 sinon.
 */
export function carteZones(lum: Float32Array, lc: number): Int8Array {
  const out = new Int8Array(lum.length);
  const haut = lc * Math.pow(2, 2.5);
  const bas = lc * Math.pow(2, -3.5);
  for (let i = 0; i < lum.length; i++) out[i] = lum[i] > haut ? 1 : lum[i] < bas ? -1 : 0;
  return out;
}
