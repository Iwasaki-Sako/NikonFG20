// Nikon FG-20 — valeurs centralisées. Les points « à vérifier » sont signalés.

export interface Vitesse {
  /** libellé affiché sur la molette */
  label: string;
  /** indice TV (APEX) : t = 2^-tv secondes, valeur idéale du cran */
  tv: number;
}

/** Vitesses de la molette, de la plus lente à la plus rapide (1 s → 1/1000). */
export const VITESSES: Vitesse[] = [
  { label: '1', tv: 0 },
  { label: '1/2', tv: 1 },
  { label: '1/4', tv: 2 },
  { label: '1/8', tv: 3 },
  { label: '1/15', tv: 4 },
  { label: '1/30', tv: 5 },
  { label: '1/60', tv: 6 },
  { label: '1/125', tv: 7 },
  { label: '1/250', tv: 8 },
  { label: '1/500', tv: 9 },
  { label: '1/1000', tv: 10 },
];

export const TV_MIN = 0; // 1 s
export const TV_MAX = 10; // 1/1000 s

/** Vitesse mécanique sans pile. */
export const M90 = { label: 'M90', secondes: 1 / 90 };

export const ISO_MIN = 12;
export const ISO_MAX = 3200;

/** Correction d'exposition disponible sur le boîtier (pas à vérifier). */
export const CORRECTION_IL = { min: -2, max: 2, pas: 1 }; // à vérifier

/** Mesure pondérée centrale : ~60 % dans le cercle central, 40 % sur le reste. */
export const MESURE = {
  poidsCentre: 0.6,
  /** diamètre du cercle rapporté au petit côté du cadre (12 mm sur 24), boîtier horizontal ou vertical */
  diametreSurPetitCote: 0.5,
};

export function vitesseParTv(tv: number): Vitesse | undefined {
  return VITESSES.find((v) => v.tv === tv);
}
