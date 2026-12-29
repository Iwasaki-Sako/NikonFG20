// Objectifs montés sur le FG-20. Pour en ajouter un : une entrée dans OBJECTIFS suffit.

export interface Ouverture {
  /** nombre f affiché */
  n: number;
  label: string;
  /** indice AV (APEX) = log2(N²), cran idéal */
  av: number;
}

export type ObjectifId = '50' | '28';

export interface Objectif {
  id: ObjectifId;
  /** nom du bouton */
  nom: string;
  focale: number;
  ouvertures: Ouverture[];
  /** mise au point minimale en mètres (à vérifier selon la version : 0,45 à 0,6 m) */
  mapMin: number;
}

const ouv = (n: number, av: number): Ouverture => ({ n, label: `f/${n}`, av });

/** AF Nikkor 50 mm f/1.8 */
export const NIKKOR_50_18: Objectif = {
  id: '50',
  nom: '50 mm f/1.8',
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

/** Nikkor 28 mm f/2.8 Ai-S : mêmes crans que le 50, sans f/1.8 */
export const NIKKOR_28_28: Objectif = {
  id: '28',
  nom: '28 mm f/2.8',
  focale: 28,
  ouvertures: NIKKOR_50_18.ouvertures.filter((o) => o.n >= 2.8),
  mapMin: 0.2, // à vérifier
};

export const OBJECTIFS: Objectif[] = [NIKKOR_50_18, NIKKOR_28_28];
/** Objectif supposé quand rien n'est précisé. */
export const OBJECTIF = NIKKOR_50_18;
export const objectifPar = (id?: string): Objectif => OBJECTIFS.find((o) => o.id === id) ?? OBJECTIF;
/** Du plus ouvert au plus fermé. */
export const ouverturesDe = (o: Objectif): Ouverture[] => [...o.ouvertures].sort((a, b) => a.av - b.av);
export const plusOuverte = (o: Objectif): Ouverture => ouverturesDe(o)[0];

/** Limite main levée : 1/focale arrondie à la vitesse FG-20 supérieure → 1/60 au 50 mm (tv 6), 1/30 au 28 mm (tv 5). */
export function tvMainLevee(focale: number): number {
  return Math.ceil(Math.log2(focale));
}

/** Zone nette en mètres pour une mise au point à `m` mètres (cercle de confusion 0,03 mm) ; loin = Infinity au-delà de l'hyperfocale. */
export function zoneNette(n: number, m: number, focale = OBJECTIF.focale): { pres: number; loin: number } {
  const h = ((focale * focale) / (n * 0.03) + focale) / 1000;
  const f = focale / 1000;
  return { pres: (m * (h - f)) / (h + m - 2 * f), loin: m >= h ? Infinity : (m * (h - f)) / (h - m) };
}
