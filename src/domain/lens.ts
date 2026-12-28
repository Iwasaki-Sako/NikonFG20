// Nikkor 50 mm f/1.8 — paramétrable pour d'autres objectifs plus tard.

export interface Ouverture {
  /** nombre f affiché */
  n: number;
  label: string;
  /** indice AV (APEX) = log2(N²), cran idéal */
  av: number;
}

export interface Objectif {
  nom: string;
  focale: number;
  ouvertures: Ouverture[];
  /** mise au point minimale en mètres (à vérifier selon la version : 0,45 à 0,6 m) */
  mapMin: number;
}

const ouv = (n: number, av: number): Ouverture => ({ n, label: `f/${n}`, av });

export const NIKKOR_50_18: Objectif = {
  nom: 'Nikkor 50 f/1.8',
  focale: 50,
  ouvertures: [
    ouv(1.8, Math.log2(1.8 * 1.8)), // ≈ 1,70 → 1,3 IL jusqu'à f/2.8
    ouv(2.8, 3),
    ouv(4, 4),
    ouv(5.6, 5),
    ouv(8, 6),
    ouv(11, 7),
    ouv(16, 8),
    ouv(22, 9),
  ],
  mapMin: 0.45, // à vérifier
};

export const OBJECTIF = NIKKOR_50_18;

/** Limite main levée : 1/focale arrondie à la vitesse FG-20 supérieure → 1/60 (tv 6). */
export function tvMainLevee(focale: number): number {
  return Math.ceil(Math.log2(focale));
}

/** Zone nette en mètres pour une mise au point à `m` mètres (cercle de confusion 0,03 mm) ; loin = Infinity au-delà de l'hyperfocale. */
export function zoneNette(n: number, m: number, focale = OBJECTIF.focale): { pres: number; loin: number } {
  const h = ((focale * focale) / (n * 0.03) + focale) / 1000;
  const f = focale / 1000;
  return { pres: (m * (h - f)) / (h + m - 2 * f), loin: m >= h ? Infinity : (m * (h - f)) / (h - m) };
}
