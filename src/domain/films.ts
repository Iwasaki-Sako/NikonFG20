import catalogue from '../data/films.json';

export type TypeFilm = 'nb' | 'couleur' | 'diapo';

export type Reciprocite = { exposant: number } | { table: [number, number][] } | null;

/** Film à sensibilité variable : l'ISO choisi règle le rendu, le développement ne change pas. */
export interface PlageIso {
  min: number;
  max: number;
  reperes: { iso: number; rendu: string }[];
}

export interface Film {
  id: string;
  nom: string;
  iso: number;
  /** réglage conseillé s'il diffère de l'ISO de la boîte, gardé alors en secours quand la lumière manque */
  isoConseille?: number;
  type: TypeFilm;
  latitude: string;
  biaisIL: number;
  reciprocite: Reciprocite;
  /** développement poussé possible, en IL */
  pushMax: number;
  /** sous-exposition (IL) acceptable en développement normal (0,4 par défaut) */
  toleranceSousExpo?: number;
  plage?: PlageIso;
  /** durée mesurée (s) au-delà de laquelle le fabricant déconseille le film */
  poseMax?: number;
  /** rendu en quelques mots */
  caractere?: string;
  conseil: string;
  /** à la place du conseil en mode A, où le biais du film n'est pas ajouté */
  conseilA?: string;
  personnalise?: boolean;
  /** équilibré pour les lampes (3200 K) : bleu en plein jour sans filtre 85B */
  tungstene?: boolean;
  /** pas de couche anti-halo : lueur rouge autour des lumières vives */
  halos?: boolean;
  /** correction maximale pour les néons, en IL (2 en diapo, 1 en négatif par défaut) */
  neonsMax?: number;
  /** correction de pose longue issue d'essais d'utilisateurs, pas du fabricant */
  reciprociteApprox?: boolean;
}

export const FILMS: Film[] = catalogue as Film[];
export const FILM_DEFAUT_ID = 'hp5';

export const LIBELLES_TYPE: Record<TypeFilm, string> = {
  nb: 'N&B',
  couleur: 'Couleur',
  diapo: 'Diapo',
};

/** Biais par défaut d'un film personnalisé selon son type. */
export function biaisParType(type: TypeFilm): number {
  return type === 'diapo' ? -1 / 3 : 1 / 3;
}

export function filmPersonnalise(nom: string, iso: number, type: TypeFilm): Film {
  return {
    id: `perso-${Date.now().toString(36)}`,
    nom,
    iso,
    type,
    latitude: type === 'diapo' ? '±1/2 IL' : '−1 / +3 IL',
    biaisIL: biaisParType(type),
    reciprocite: null,
    pushMax: type === 'nb' ? 2 : 1,
    toleranceSousExpo: 0.4,
    conseil: 'Film personnalisé : correction de réciprocité inconnue.',
    personnalise: true,
  };
}

/** Rendu attendu d'un film à sensibilité variable au repère le plus proche. */
export function renduPlage(film: Film, iso: number): string | null {
  if (!film.plage) return null;
  const d = (r: { iso: number }) => Math.abs(Math.log2(r.iso / iso));
  return film.plage.reperes.reduce((a, b) => (d(b) < d(a) ? b : a)).rendu;
}

/** Développement à demander pour un ISO réglé donné. */
export type Developpement = { type: 'normal' } | { type: 'pousse'; crans: number } | { type: 'impossible' };

export function developpement(film: Film, iso: number): Developpement {
  if (film.plage) return iso <= film.plage.max ? { type: 'normal' } : { type: 'impossible' };
  const e = Math.log2(iso / film.iso);
  if (e <= (film.toleranceSousExpo ?? 0.4) + 0.05) return { type: 'normal' };
  if (e <= film.pushMax + 0.05) return { type: 'pousse', crans: Math.max(1, Math.round(e)) };
  return { type: 'impossible' };
}

/**
 * Durée corrigée (s) d'une pose longue mesurée tm (s), ou null si la correction est inconnue.
 * Exposant : Tc = Tm^p. Table : interpolation log-log entre points [Tm, Tc].
 */
export function correctionReciprocite(film: Film, tm: number): number | null {
  if (tm <= 1) return tm;
  const r = film.reciprocite;
  if (!r) return null;
  if ('exposant' in r) return Math.pow(tm, r.exposant);
  const pts: [number, number][] = [[1, 1], ...r.table];
  const lx = Math.log(tm);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    if (tm <= x1) {
      const k = (lx - Math.log(x0)) / (Math.log(x1) - Math.log(x0));
      return Math.exp(Math.log(y0) + k * (Math.log(y1) - Math.log(y0)));
    }
  }
  // extrapolation avec la dernière pente
  const [x0, y0] = pts[pts.length - 2];
  const [x1, y1] = pts[pts.length - 1];
  const pente = (Math.log(y1) - Math.log(y0)) / (Math.log(x1) - Math.log(x0));
  return Math.exp(Math.log(y1) + pente * (lx - Math.log(x1)));
}

export const conseilFilm = (film: Film, mode: 'A' | 'M') => (mode === 'A' && film.conseilA) || film.conseil;
