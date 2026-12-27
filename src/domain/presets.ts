export type Lumiere = 'auto' | 'soleil' | 'nuages' | 'ombre' | 'interieur' | 'neons' | 'rueVive' | 'rue';

/** IL à ISO 100 pour les scènes sans EXIF (ajustables). */
export const PRESETS_IL: Record<Exclude<Lumiere, 'auto'>, number> = {
  soleil: 15,
  nuages: 12,
  ombre: 11,
  interieur: 7,
  // nuit : tables ANSI PH2.7 (néons 9 à 10, rues et vitrines 7 à 8, circulation 5)
  neons: 9,
  rueVive: 7,
  rue: 5,
};

export const LIBELLES_LUMIERE: Record<Lumiere, string> = {
  auto: 'Lue dans la photo',
  soleil: 'Plein soleil',
  nuages: 'Nuages',
  ombre: 'Ombre',
  interieur: 'Intérieur éclairé',
  neons: 'Nuit, néons',
  rueVive: 'Nuit, rue animée',
  rue: 'Nuit, rue sombre',
};

/** Sur la photo, où le bouton « Nuit » est déjà affiché. */
export const lumiereCourte = (l: Lumiere) => (l === 'auto' ? 'Lumière' : LIBELLES_LUMIERE[l].replace(/^Nuit, (.)/, (_, x: string) => x.toUpperCase()));

export interface Filtre {
  id: string;
  nom: string;
  facteur: number;
}

export const FILTRES: Filtre[] = [
  { id: 'aucun', nom: 'Aucun', facteur: 1 },
  { id: 'jaune', nom: 'Jaune ×2', facteur: 2 },
  { id: 'orange', nom: 'Orange ×4', facteur: 4 },
  { id: 'vert', nom: 'Vert ×2', facteur: 2 },
  { id: 'rouge', nom: 'Rouge ×8', facteur: 8 },
  // jour sur un film tungstène : 2/3 IL
  { id: '85b', nom: 'Ambre 85B', facteur: 1.6 },
];
