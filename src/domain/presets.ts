export type Lumiere = 'auto' | 'soleil' | 'nuages' | 'ombre' | 'interieur';

/** IL à ISO 100 pour les scènes sans EXIF (ajustables). */
export const PRESETS_IL: Record<Exclude<Lumiere, 'auto'>, number> = {
  soleil: 15,
  nuages: 12,
  ombre: 11,
  interieur: 7,
};

export const LIBELLES_LUMIERE: Record<Lumiere, string> = {
  auto: 'Lue dans la photo',
  soleil: 'Plein soleil',
  nuages: 'Nuages',
  ombre: 'Ombre',
  interieur: 'Intérieur éclairé',
};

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
];
