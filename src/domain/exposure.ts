// Moteur d'exposition — fonctions pures, sans DOM.
import { ISO_MAX, TV_MAX, TV_MIN, VITESSES, vitesseParTv, type Vitesse } from './camera';
import { cibleFile, deFile } from './file';
import { aLaLampe, correctionNeons, deLightpainting, deNuit } from './nuit';
import { OBJECTIF, ouverturesDe, plusOuverte, tvMainLevee, type Objectif, type Ouverture } from './lens';
import { gesteCompensation, type Compensation, type Geste, type Mode } from './compensation';
import { conseilFilm, correctionReciprocite, developpement, type Film } from './films';

const EPS = 1e-6;
const TIERS = 1 / 3;

// ---------------------------------------------------------------------------
// 6.1 Lumière de la scène
// ---------------------------------------------------------------------------

export interface ExifExpo {
  fNumber?: number;
  exposureTime?: number;
  iso?: number;
  brightnessValue?: number;
}

export interface MesureExif {
  ev100: number;
  fiable: boolean;
  /** écart en IL avec BrightnessValue + 5, si disponible */
  ecartBv?: number;
}

/** EV100 = log2(N²/t) − log2(ISO/100). Null si l'EXIF est incomplet. */
export function evDepuisExif(e: ExifExpo): MesureExif | null {
  const { fNumber: n, exposureTime: t, iso } = e;
  if (!n || !t || !iso || n <= 0 || t <= 0 || iso <= 0) return null;
  const ev100 = Math.log2((n * n) / t) - Math.log2(iso / 100);
  if (typeof e.brightnessValue === 'number' && Number.isFinite(e.brightnessValue)) {
    const ecartBv = ev100 - (e.brightnessValue + 5);
    return { ev100, fiable: Math.abs(ecartBv) <= 1.5, ecartBv };
  }
  return { ev100, fiable: true };
}

// ---------------------------------------------------------------------------
// Intentions
// ---------------------------------------------------------------------------

export type Intention =
  | 'fondFlou'
  | 'toutNet'
  | 'figer'
  | 'file'
  | 'filePassant'
  | 'fileRapide'
  | 'silhouette'
  | 'ombres'
  | 'ciel'
  | 'grain'
  | 'neons'
  | 'mouvement'
  | 'trainees'
  | 'portrait'
  | 'neonGros'
  | 'ruelle'
  | 'vitrine'
  | 'reflets'
  | 'lightpainting'
  | 'lpPhares'
  | 'lpEcriture'
  | 'lpCercle'
  | 'lpDecor'
  | 'lpManege'
  | 'lpDanse';

export const LIBELLES_INTENTION: Record<Intention, string> = {
  fondFlou: 'Fond flou',
  toutNet: 'Tout net',
  figer: 'Figer le mouvement',
  file: 'Filé',
  filePassant: 'Filé, passant',
  fileRapide: 'Filé, sujet rapide',
  silhouette: 'Silhouette en contre-jour',
  ombres: 'Détail dans les ombres',
  ciel: 'Ciel préservé',
  grain: 'Grain marqué',
  neons: 'Néons',
  mouvement: 'Enseigne et passant flou',
  trainees: 'Traînées de phares',
  portrait: 'Portrait à la lueur',
  neonGros: 'Néon en gros plan',
  ruelle: 'Ruelle éclairée',
  vitrine: 'Silhouette en vitrine',
  reflets: 'Reflets',
  lightpainting: 'Lightpainting',
  lpPhares: 'Lightpainting, phares',
  lpEcriture: 'Lightpainting, écriture',
  lpCercle: 'Lightpainting, cercles',
  lpDecor: 'Lightpainting, décor éclairé',
  lpManege: 'Lightpainting, manège',
  lpDanse: 'Lightpainting, lumières qui dansent',
};

export const ORDRE_INTENTIONS: Intention[] = [
  'fondFlou',
  'toutNet',
  'figer',
  'file',
  'filePassant',
  'fileRapide',
  'silhouette',
  'ombres',
  'ciel',
  'grain',
  'neons',
  'mouvement',
  'trainees',
  'portrait',
  'neonGros',
  'ruelle',
  'vitrine',
  'reflets',
  'lightpainting',
  'lpPhares',
  'lpEcriture',
  'lpCercle',
  'lpDecor',
  'lpManege',
  'lpDanse',
];

const VITESSE_FILE: Record<number, number> = { 4: 15, 5: 30, 6: 60 };

type Strategie = 'fondFlou' | 'toutNet' | 'figer' | 'file' | 'neons' | 'mouvement' | 'trainees' | 'portrait' | 'neonGros' | 'ruelle' | 'lightpainting' | 'pose' | 'danse' | 'aucune';
const PRIORITE: Strategie[] = ['lightpainting', 'trainees', 'mouvement', 'neonGros', 'ruelle', 'neons', 'portrait', 'figer', 'file', 'fondFlou', 'toutNet'];

export function strategiePrincipale(intentions: Intention[]): Strategie {
  if (intentions.some(aLaLampe)) return 'lightpainting';
  if (intentions.includes('lpPhares')) return 'trainees';
  if (intentions.includes('lpManege')) return 'pose';
  if (intentions.includes('lpDanse')) return 'danse';
  // une vitrine et un reflet s'exposent comme une enseigne vue de loin
  if (intentions.includes('vitrine') || intentions.includes('reflets')) return 'neons';
  if (intentions.some(deFile)) return 'file';
  for (const s of PRIORITE) if (intentions.includes(s as Intention)) return s;
  return 'aucune';
}

// ---------------------------------------------------------------------------
// 6.2 Exposition pour le film
// ---------------------------------------------------------------------------

export function isoEffectif(isoFilm: number, push: number): number {
  return Math.round(isoFilm * Math.pow(2, push));
}

export interface Biais {
  total: number;
  film: number;
  ombres: number;
  silhouette: number;
  /** choisie à l'écran (contre-jour, neige) ; sans effet sur une silhouette */
  compensation: number;
  /** retenue pour garder la couleur des enseignes */
  neons: number;
}

export function calculerBiais(film: Film, intentions: Intention[], appliquerBiaisFilm = true, compensation = 0, evScene = Infinity): Biais {
  // le trait dépend de la lampe : la lumière du lieu ne se corrige pas
  if (intentions.some(aLaLampe)) return { total: 0, film: 0, ombres: 0, silhouette: 0, compensation: 0, neons: 0 };
  const b = {
    film: appliquerBiaisFilm ? film.biaisIL : 0,
    // une diapo surexposée perd ses hautes lumières : on ouvre moins
    ombres: intentions.includes('ombres') ? (film.type === 'diapo' ? 1 / 3 : 2 / 3) : 0,
    silhouette: intentions.includes('silhouette') ? -2 : 0,
    compensation: intentions.includes('silhouette') ? 0 : compensation,
    neons: intentions.some((i) => i === 'neons' || i === 'vitrine' || i === 'reflets') ? correctionNeons(evScene, film.neonsMax ?? (film.type === 'diapo' ? 2 : 1)) : 0,
  };
  return { ...b, total: b.film + b.ombres + b.silhouette + b.compensation + b.neons };
}

/** EV_cible = EV_scene + log2(ISO_eff/100) − biais − log2(filtre). */
export function evCible(evScene: number, isoEff: number, biais: number, facteurFiltre = 1): number {
  return evScene + Math.log2(isoEff / 100) - biais - Math.log2(facteurFiltre);
}

// ---------------------------------------------------------------------------
// 6.3 Couples ouverture / vitesse
// ---------------------------------------------------------------------------

/** Arrondi au cran entier le plus proche ; égalité : négatif → surexposition (cran lent), diapo → sous-exposition. */
export function arrondirCran(x: number, diapo: boolean): number {
  const f = Math.floor(x);
  const frac = x - f;
  if (Math.abs(frac - 0.5) < EPS) return diapo ? f + 1 : f;
  return Math.round(x);
}

/** Nombre de crans de ND (puissance de 2) pour ramener tvIdeal à tvCible. */
export function ndPour(tvIdeal: number, tvCible = TV_MAX): number {
  const d = tvIdeal - tvCible;
  if (d <= TIERS + EPS) return 1;
  let n = Math.round(d);
  if (d - n > TIERS + EPS) n += 1;
  return Math.pow(2, n);
}

export interface PoseLongue {
  mesuree: number;
  corrigee: number | null;
}

export interface Couple {
  ouverture: Ouverture;
  tvIdeal: number;
  /** cran choisi (non borné) */
  tv: number;
  /** vitesse de la molette, null si pose B */
  vitesse: Vitesse | null;
  etat: 'ok' | 'tropRapide' | 'poseB';
  /** facteur ND nécessaire si trop rapide */
  nd?: number;
  pose?: PoseLongue;
  /** écart d'exposition résiduel en IL (positif = surexposé) */
  ecartIL: number;
}

/** `enB` : mode B, toute durée d'environ une seconde ou plus se compte à la main. */
export function couplePourOuverture(o: Ouverture, ev: number, film: Film, enB = false): Couple {
  const tvIdeal = ev - o.av;
  const tv = arrondirCran(tvIdeal, film.type === 'diapo');
  if (tv > TV_MAX) {
    return {
      ouverture: o,
      tvIdeal,
      tv,
      vitesse: vitesseParTv(TV_MAX)!,
      etat: 'tropRapide',
      nd: ndPour(tvIdeal),
      ecartIL: tvIdeal - TV_MAX,
    };
  }
  if (tv < TV_MIN || (enB && tvIdeal <= TIERS)) {
    const mesuree = Math.pow(2, -tvIdeal);
    return {
      ouverture: o,
      tvIdeal,
      tv,
      vitesse: null,
      etat: 'poseB',
      pose: { mesuree, corrigee: correctionReciprocite(film, mesuree) },
      ecartIL: 0,
    };
  }
  return { ouverture: o, tvIdeal, tv, vitesse: vitesseParTv(tv)!, etat: 'ok', ecartIL: tvIdeal - tv };
}

/** Pour une vitesse imposée, ouverture la plus proche (en AV). */
export function couplePourVitesse(tv: number, ev: number, film: Film, obj = OBJECTIF): Couple & { ecartOuvertureIL: number } {
  const avIdeal = ev - tv;
  const diapo = film.type === 'diapo';
  let best = obj.ouvertures[0];
  let bestD = Infinity;
  for (const o of obj.ouvertures) {
    const d = Math.abs(o.av - avIdeal);
    if (d < bestD - EPS) {
      best = o;
      bestD = d;
    } else if (Math.abs(d - bestD) < EPS) {
      // égalité : négatif → ouverture plus grande (surexposition), diapo → plus petite
      if (diapo ? o.av > best.av : o.av < best.av) best = o;
    }
  }
  const vitesse = vitesseParTv(tv) ?? VITESSES[VITESSES.length - 1];
  return {
    ouverture: best,
    tvIdeal: ev - best.av,
    tv,
    vitesse,
    etat: 'ok',
    // écart positif = surexposé (ouverture plus grande que nécessaire)
    ecartIL: avIdeal - best.av,
    ecartOuvertureIL: avIdeal - best.av,
  };
}

/** Durées de dessin utiles, en secondes ; un cercle ou un décor à balayer prend plus de temps. */
const DESSIN = { min: 5, max: 10, maxLent: 15 };

/**
 * Lightpainting : l'ouverture règle l'éclat du trait (f/5.6 à ISO 100, f/11 à ISO 400, f/16 à ISO 800),
 * la durée laisse le temps de dessiner sans trop éclaircir le décor.
 */
export function coupleLightpainting(ev: number, isoEff: number, n?: number, effet?: Intention, obj = OBJECTIF): Couple {
  const max = effet === 'lpCercle' || effet === 'lpDecor' ? DESSIN.maxLent : DESSIN.max;
  // un mur éclairé renvoie bien moins de lumière qu'une lampe vue de face : un cran de plus
  const plusOuvert = effet === 'lpDecor' ? 1 : 0;
  const tous = ouverturesDe(obj);
  // durée qui garde le décor un cran sous la normale
  const duree = (o: Ouverture) => Math.pow(2, o.av - ev) / 2;
  const av = Math.min(8, Math.max(4, 5 + Math.log2(isoEff / 100))) - plusOuvert;
  let o = tous.reduce((a, b) => (Math.abs(b.av - av) < Math.abs(a.av - av) - EPS ? b : a));
  if (n) o = parN(obj, n);
  else if (duree(o) < DESSIN.min * 0.75) o = tous.find((x) => x.av > o.av && duree(x) >= DESSIN.min * 0.75) ?? tous[tous.length - 1];
  const s = Math.round(Math.min(max, Math.max(DESSIN.min, duree(o))));
  const tvIdeal = -Math.log2(s);
  // écart du décor par rapport à une exposition normale
  return { ouverture: o, tvIdeal, tv: Math.round(tvIdeal), vitesse: null, etat: 'poseB', pose: { mesuree: s, corrigee: s }, ecartIL: Math.log2(s) + ev - o.av };
}

/** L'ouverture demandée ; si l'objectif ne l'a pas, sa plus grande. */
const parN = (obj: Objectif, n: number) => obj.ouvertures.find((o) => Math.abs(o.n - n) < EPS) ?? plusOuverte(obj);

export function equivalences(ev: number, film: Film, obj = OBJECTIF): Couple[] {
  return ouverturesDe(obj)
    .map((o) => couplePourOuverture(o, ev, film))
    .filter((c) => c.etat === 'ok');
}

interface Choix {
  ouverture: Ouverture;
  note?: string;
}

function choisir(strat: Strategie, ev: number, film: Film, mainLevee: boolean, paysageLointain: boolean, obj: Objectif, cible = cibleFile()): Choix {
  const tous = ouverturesDe(obj);
  const c = (o: Ouverture) => couplePourOuverture(o, ev, film);
  const tvMin = mainLevee ? tvMainLevee(obj.focale) : TV_MIN;

  // la plus grande ouverture avec t ≥ 1/1000 (vitesse maximale)
  const plusOuverteDansPlage = (): Ouverture => tous.find((o) => c(o).tv <= TV_MAX) ?? tous[tous.length - 1];

  // sur trépied : l'ouverture la plus nette, f/8 jusqu'à 1/4 s puis f/5.6, et seulement ensuite plus ouvert pour rester sous 1 s
  const surTrepied = (): Ouverture => {
    const f8 = parN(obj, 8);
    if (c(f8).tv > TV_MAX) return plusOuverteDansPlage();
    if (c(f8).tv >= 2) return f8;
    return [5.6, 4, 2.8].map((n) => parN(obj, n)).find((o) => c(o).etat === 'ok' && c(o).tvIdeal > -0.5) ?? parN(obj, 5.6);
  };

  switch (strat) {
    case 'fondFlou':
    case 'figer':
      return { ouverture: plusOuverteDansPlage() };

    case 'toutNet': {
      const pref = paysageLointain ? [8, 11, 16] : [8, 11];
      for (const n of pref) {
        const k = c(parN(obj, n));
        if (k.etat === 'ok' && k.tv >= tvMin) return { ouverture: k.ouverture };
      }
      if (c(parN(obj, pref[pref.length - 1])).tv > TV_MAX) {
        // trop de lumière : fermer davantage
        const o = tous.find((x) => x.av > parN(obj, 11).av && c(x).tv <= TV_MAX);
        return { ouverture: o ?? tous[tous.length - 1] };
      }
      // pas assez de lumière : ouvrir jusqu'à tenir la vitesse
      const plusLarges = tous.filter((x) => x.av < parN(obj, 8).av).reverse();
      const o = plusLarges.find((x) => c(x).tv >= tvMin && c(x).tv <= TV_MAX);
      return { ouverture: o ?? tous[0], note: o ? 'profondeur de champ réduite faute de lumière' : undefined };
    }

    case 'file': {
      const score = (o: Ouverture) => (c(o).tv === cible ? 0 : 1 + Math.abs(c(o).tvIdeal - cible));
      const best = tous.reduce((a, b) => (score(b) < score(a) - EPS || (Math.abs(score(b) - score(a)) < EPS && b.av > a.av) ? b : a));
      return { ouverture: best };
    }

    case 'neons': {
      // 1/60 plutôt que plus rapide : certaines enseignes clignotent
      const max = parN(obj, mainLevee ? 5.6 : 8).av;
      const o = tous.filter((x) => x.av <= max && c(x).tv >= (mainLevee ? tvMin : 2)).pop();
      if (o && c(o).tv <= TV_MAX) return { ouverture: o };
      return { ouverture: o ? plusOuverteDansPlage() : mainLevee ? tous[0] : parN(obj, 5.6) };
    }

    case 'neonGros': {
      // f/4 puis f/2.8, au 1/250 ou au 1/500 si possible
      const f4 = c(parN(obj, 4)).tv;
      if (f4 > 9) return { ouverture: tous.find((o) => c(o).tv <= 9) ?? tous[tous.length - 1] };
      if (f4 >= 8) return { ouverture: parN(obj, 4) };
      return { ouverture: c(parN(obj, 2.8)).tv >= 6 ? parN(obj, 2.8) : tous[0] };
    }

    case 'ruelle': {
      if (!mainLevee) return { ouverture: surTrepied() };
      // f/1.8 ou f/2.8, au 1/60 ou au 1/125
      if (c(parN(obj, 2.8)).tv > 7) return { ouverture: tous.find((o) => c(o).tv <= 7) ?? tous[tous.length - 1] };
      return { ouverture: c(parN(obj, 2.8)).tv >= tvMin ? parN(obj, 2.8) : tous[0] };
    }

    case 'pose': {
      // mode B : viser 4 s, assez long pour se compter sans erreur
      const ecart = (o: Ouverture) => Math.abs(c(o).tvIdeal + 2);
      return { ouverture: tous.reduce((a, b) => (ecart(b) < ecart(a) - EPS ? b : a)) };
    }

    case 'portrait': {
      // f/2.8 plutôt que f/1.8 : la zone nette est déjà mince à un mètre
      const o = parN(obj, 2.8);
      if (c(o).tv > TV_MAX) return { ouverture: plusOuverteDansPlage() };
      return { ouverture: c(o).tv >= (mainLevee ? tvMin : 5) ? o : tous[0] };
    }

    case 'mouvement': {
      // trépied : f/8 ou f/11, de 1/4 à 1 s
      const k = mainLevee ? undefined : [parN(obj, 11), parN(obj, 8)].find((o) => c(o).tvIdeal > -0.5 && c(o).tvIdeal <= 2.5);
      if (k) return { ouverture: k };
      const cible = mainLevee ? 4 : 2;
      return { ouverture: tous.reduce((a, b) => (Math.abs(c(b).tvIdeal - cible) < Math.abs(c(a).tvIdeal - cible) - EPS ? b : a)) };
    }

    case 'trainees': {
      // viser 8 s réelles, sans dépasser ce que le film supporte
      const note = (o: Ouverture) => {
        const mesuree = Math.pow(2, -c(o).tvIdeal);
        const reelle = correctionReciprocite(film, mesuree) ?? mesuree;
        return Math.abs(Math.log2(reelle / 8)) + (film.poseMax && mesuree > film.poseMax ? 20 : 0);
      };
      return { ouverture: tous.reduce((a, b) => (note(b) < note(a) - EPS ? b : a)) };
    }

    case 'danse': {
      // l'appareil bouge pendant 1/2 s ou 1 s : viser entre les deux
      const ecart = (o: Ouverture) => Math.abs(c(o).tvIdeal - 0.7);
      return { ouverture: tous.reduce((a, b) => (ecart(b) < ecart(a) - EPS ? b : a)) };
    }

    case 'lightpainting': // calculé à part
    case 'aucune': {
      for (const n of [8, 5.6]) {
        const k = c(parN(obj, n));
        if (k.etat === 'ok' && k.tv >= 7) return { ouverture: k.ouverture };
      }
      if (c(parN(obj, 8)).tv > TV_MAX) {
        const o = tous.find((x) => x.av > parN(obj, 8).av && c(x).tv <= TV_MAX);
        return { ouverture: o ?? tous[tous.length - 1] };
      }
      if (!mainLevee) return { ouverture: surTrepied() };
      const plusLarges = tous.filter((x) => x.av < parN(obj, 5.6).av).reverse();
      const o = plusLarges.find((x) => c(x).tv >= 7);
      return { ouverture: o ?? tous[0] };
    }
  }
}

// ---------------------------------------------------------------------------
// Calcul complet
// ---------------------------------------------------------------------------

export type Impose = { type: 'ouverture'; n: number } | { type: 'vitesse'; tv: number } | null;

export interface Entree {
  evScene: number;
  film: Film;
  /** écart en IL entre l'ISO réglé et celui du film : log2(ISO réglé / ISO film) */
  push: number;
  intentions: Intention[];
  mainLevee: boolean;
  /** 50 mm par défaut */
  objectif?: Objectif;
  facteurFiltre?: number;
  /** false pour tester le couple « avant biais » */
  appliquerBiaisFilm?: boolean;
  paysageLointain?: boolean;
  impose?: Impose;
  contraste?: 'faible' | 'moyen' | 'fort';
  /** A : on règle l'ouverture, le boîtier choisit la vitesse sans crans. M par défaut. */
  mode?: Mode;
  compensation?: Compensation;
}

export type NiveauAvert = 'info' | 'warn';
export interface Avertissement {
  code: string;
  niveau: NiveauAvert;
  message: string;
}

export interface HorsPlage {
  ouverture: Ouverture;
  nd: number;
}

export interface Resultat {
  isoEff: number;
  biais: Biais;
  evCible: number;
  strategie: Strategie;
  recommande: Couple;
  /** couple effectivement affiché (imposé ou recommandé) */
  couple: Couple;
  impose: Impose;
  mode: Mode;
  objectif: Objectif;
  /** correction faite sur le boîtier en mode A ; en manuel, celle choisie à l'écran, déjà comprise dans le couple */
  compensation: number;
  geste: Geste;
  equivalences: Couple[];
  horsPlage: HorsPlage[];
  avertissements: Avertissement[];
  explication: string;
  conseils: string[];
}

export function formatVitesse(c: Couple): string {
  if (c.etat === 'poseB' && c.pose) return `B ${formatPose(c.pose.corrigee ?? c.pose.mesuree)}`;
  return c.vitesse ? c.vitesse.label : '—';
}

/** Une pose se compte à la main : secondes entières, et 1,5 s pour rester à 1/3 IL près. */
export const poseComptable = (s: number): number => (s < 2 ? Math.max(1, Math.round(s * 2) / 2) : Math.round(s));

export const formatPose = (s: number): string => formatDuree(poseComptable(s));

export function formatDuree(s: number): string {
  if (s < 60) return `${s < 10 ? s.toFixed(1).replace('.0', '').replace('.', ',') : Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return r ? `${m} min ${r} s` : `${m} min`;
}

export function formatIL(x: number): string {
  const tiers = Math.round(x * 3);
  const signe = tiers > 0 ? '+' : tiers < 0 ? '−' : '';
  const a = Math.abs(tiers);
  const entier = Math.floor(a / 3);
  const reste = a % 3;
  const frac = reste ? `${reste}/3` : '';
  if (!entier && !frac) return '0';
  return `${signe}${entier ? entier : ''}${entier && frac ? ' ' : ''}${frac}`;
}

/** Le film est réglé plus bas que l'ISO de sa boîte, comme conseillé : il reste une marge sans changer le développement. */
export const enReserve = (film: Film, isoEff: number): boolean => !!film.isoConseille && isoEff < film.iso;

/** Vitesse la plus lente tenable en se calant contre un mur : 1/30. */
export const TV_CALE = 5;

/** ISO supérieur que le film accepte vraiment (un cran au plus), ou null. */
export function isoSuperieur(film: Film, isoEff: number): { iso: number; pousse: number } | null {
  // film à plage : on vise au plus son maximum ; film réglé sous l'ISO de sa boîte : on y revient d'abord
  const iso = film.plage ? Math.min(isoEff * 2, film.plage.max) : enReserve(film, isoEff) ? film.iso : isoEff * 2;
  if (iso <= isoEff || iso > ISO_MAX) return null;
  const dev = developpement(film, iso);
  if (dev.type === 'impossible') return null;
  return { iso, pousse: dev.type === 'pousse' ? dev.crans : 0 };
}

/** L'ISO supérieur donne-t-il vraiment la vitesse de main levée à pleine ouverture ? L'ISO de secours peut se contenter du 1/30 calé. */
export function isoSuffit(film: Film, isoEff: number, ev: number, obj = OBJECTIF): boolean {
  const s = isoSuperieur(film, isoEff);
  return !!s && couplePourOuverture(plusOuverte(obj), ev + Math.log2(s.iso / isoEff), film).tv >= Math.min(tvMainLevee(obj.focale), enReserve(film, isoEff) ? TV_CALE : Infinity);
}

function pisteIso(film: Film, isoEff: number): string | null {
  const s = isoSuperieur(film, isoEff);
  if (!s) return null;
  return s.pousse
    ? `réglez ISO ${s.iso} avec un développement poussé (push +${s.pousse}) pour toute la pellicule`
    : `réglez ISO ${s.iso}, développement normal`;
}

/** Un tube allumé reste vers 9 ou 10 IL, même si la rue photographiée autour est sombre. */
const IL_TUBE = 9;

export function calculer(e: Entree): Resultat {
  const { film, intentions, mainLevee, objectif: obj = OBJECTIF } = e;
  const evScene = strategiePrincipale(intentions) === 'neonGros' ? Math.max(e.evScene, IL_TUBE) : e.evScene;
  const isoEff = isoEffectif(film.iso, e.push);
  const auto = e.mode === 'A';
  const enB = e.mode === 'B';
  const nuit = intentions.some(deNuit);
  // en A, le boîtier suit sa mesure : pas de biais de film, et des corrections par crans entiers (bague ISO ou bouton)
  const biais = calculerBiais(film, intentions, !auto && (e.appliquerBiaisFilm ?? true), e.compensation ?? 0, evScene);
  if (auto) biais.total = Math.round(biais.total) || 0;
  const ev = evCible(evScene, isoEff, biais.total, e.facteurFiltre ?? 1);
  const voulue = strategiePrincipale(intentions);
  // en B, seules les traînées et le lightpainting ont leur propre recette
  const strategie: Strategie = enB && voulue !== 'trainees' && voulue !== 'lightpainting' ? 'pose' : voulue;
  const peint = strategie === 'lightpainting';
  const effet = intentions.find(deLightpainting);
  const enPose = (o: Ouverture) => couplePourOuverture(o, ev, film, enB);
  let choix = choisir(strategie, ev, film, mainLevee, e.paysageLointain ?? false, obj, cibleFile(intentions.find(deFile)));
  if (auto && biais.compensation && (strategie === 'aucune' || strategie === 'toutNet')) {
    // comme sur le boîtier : compenser change la vitesse, pas l'ouverture, tant que la main levée le permet
    const avant = choisir(strategie, ev + biais.compensation, film, mainLevee, e.paysageLointain ?? false, obj);
    const k = couplePourOuverture(avant.ouverture, ev, film);
    if (k.etat === 'ok' && (!mainLevee || k.tv >= tvMainLevee(obj.focale))) choix = avant;
  }
  const recommande = peint ? coupleLightpainting(ev, isoEff, undefined, effet, obj) : enPose(choix.ouverture);
  const impose = e.impose ?? null;

  let couple: Couple = recommande;
  let ecartOuverture = 0;
  if (impose?.type === 'ouverture') couple = peint ? coupleLightpainting(ev, isoEff, impose.n, effet, obj) : enPose(parN(obj, impose.n));
  else if (impose?.type === 'vitesse') {
    const k = couplePourVitesse(impose.tv, ev, film, obj);
    ecartOuverture = k.ecartOuvertureIL;
    couple = k;
  }

  // vitesse continue en A : pas d'écart dû aux crans
  if (auto && couple.etat === 'ok') couple = { ...couple, ecartIL: 0 };

  const eq = peint || enB ? [] : equivalences(ev, film, obj);
  const horsPlage: HorsPlage[] = ouverturesDe(obj)
    .map((o) => couplePourOuverture(o, ev, film))
    .filter((k) => k.etat === 'tropRapide')
    .map((k) => ({ ouverture: k.ouverture, nd: k.nd! }));

  const av: Avertissement[] = [];
  const tvMain = tvMainLevee(obj.focale);

  if (couple.etat === 'tropRapide') {
    const compatible = ouverturesDe(obj).find((o) => couplePourOuverture(o, ev, film).tv <= TV_MAX);
    av.push({
      code: 'horsPlage',
      niveau: 'warn',
      message:
        `${couple.ouverture.label} demanderait une vitesse plus rapide que 1/1000. ` +
        (compatible ? `Fermez à ${compatible.label} ou ` : '') +
        `vissez un filtre ND${couple.nd} pour garder ${couple.ouverture.label} à 1/1000.`,
    });
  }
  if (peint && couple.ecartIL > 0.5) {
    av.push({
      code: 'peintTropClair',
      niveau: 'warn',
      message: `Trop de lumière ici : en ${formatVitesse(couple).slice(2)}, le décor sera surexposé et votre trait se verra mal. Cherchez un endroit plus sombre, ou vissez un filtre ND${Math.pow(2, Math.ceil(couple.ecartIL + 1))}.`,
    });
  }
  if (!peint && couple.etat === 'poseB' && couple.pose) {
    const { mesuree, corrigee } = couple.pose;
    av.push({
      code: 'poseB',
      niveau: enB ? 'info' : 'warn',
      message:
        corrigee === null
          ? `Pose longue de ${formatDuree(mesuree)} en mode B : correction de réciprocité inconnue pour ce film, bracketez (×2, ×4).`
          : `Pose B : ${formatDuree(mesuree)} mesurées → ${formatPose(corrigee)} après correction de réciprocité. Trépied et déclencheur souple indispensables.`,
    });
  }
  if (!peint && couple.etat === 'poseB' && couple.pose && film.poseMax && couple.pose.mesuree > film.poseMax) {
    av.push({
      code: 'poseMax',
      niveau: 'warn',
      message: `Le fabricant déconseille ce film au-delà de ${film.poseMax} s mesurées : dérive de couleur impossible à prévoir. Ouvrez davantage.`,
    });
  }
  // Tri-X : la fiche Kodak demande déjà ×2 à 1 s
  const r = film.reciprocite;
  if (couple.etat === 'ok' && couple.tv === 0 && r && 'table' in r && r.table[0][0] === 1 && r.table[0][1] > 1) {
    av.push({ code: 'uneSeconde', niveau: 'warn', message: `À 1 s, ce film demande déjà le double : posez 2 s en mode B, ou ouvrez d’un cran.` });
  }
  if (film.type === 'diapo' && e.contraste === 'fort') {
    av.push({
      code: 'diapoContraste',
      niveau: 'warn',
      message: 'Scène trop contrastée pour une diapo : ombres noires ou hautes lumières brûlées. Mesurez sur la partie claire importante et doublez la vue à ±1/2 IL.',
    });
  }
  // la vitesse lente est voulue, jusqu'à 1/15
  const lentVoulu = !impose && strategie === 'mouvement';
  const suivi = strategie === 'file';
  const danse = strategie === 'danse';
  if (danse && couple.tv > 2) {
    av.push({ code: 'danseTropClair', niveau: 'warn', message: `Trop de lumière pour que les lumières dansent : visez 1/4 s ou plus lent, avec un filtre ND${ndPour(ev - 9, 1)} à f/22.` });
  }
  if (mainLevee && !enB && !peint && !danse && !suivi && couple.etat !== 'tropRapide' && couple.tv < (lentVoulu ? 4 : tvMain)) {
    const plusLarge = ouverturesDe(obj).find((o) => couplePourOuverture(o, ev, film).tv >= tvMain);
    const pistes = [
      plusLarge && plusLarge.av < couple.ouverture.av ? `ouvrez à ${plusLarge.label}` : null,
      couple.tv < tvMain && couple.tv >= TV_CALE ? 'calez-vous contre un mur ou un poteau et déclenchez en fin d’expiration' : null,
      isoSuffit(film, isoEff, ev, obj) ? pisteIso(film, isoEff) : null,
      'utilisez un trépied',
    ].filter(Boolean);
    av.push({
      code: 'bouge',
      niveau: 'warn',
      message: `${formatVitesse(couple)} à main levée : risque de flou de bougé (limite 1/${tvMain === 6 ? 60 : 30} avec le ${obj.focale} mm). Solutions : ${pistes.join(', ')}.`,
    });
  }
  if (impose?.type === 'vitesse' && Math.abs(ecartOuverture) > 0.5) {
    av.push({
      code: 'ouvertureLimite',
      niveau: 'warn',
      message:
        ecartOuverture < 0
          ? `Même à ${couple.ouverture.label}, la photo sera sous-exposée de ${formatIL(-ecartOuverture).replace('+', '')} IL. Choisissez une vitesse plus lente.`
          : `Même à ${couple.ouverture.label}, la photo sera surexposée de ${formatIL(ecartOuverture)} IL. Choisissez une vitesse plus rapide ou un filtre ND.`,
    });
  } else if (couple.etat === 'ok' && Math.abs(couple.ecartIL) > TIERS + 0.01) {
    av.push({
      code: 'ecart',
      niveau: 'info',
      message: `Arrondi aux crans du boîtier : exposition ${formatIL(couple.ecartIL)} IL par rapport au calcul.`,
    });
  }
  if (strategie === 'figer' && couple.tv < 9) {
    av.push({
      code: 'figer',
      niveau: 'warn',
      message: `Pas assez de lumière pour 1/500 : le mouvement rapide risque d’être flou. ${pisteIso(film, isoEff) ? `Solution : ${pisteIso(film, isoEff)}.` : 'Ce film ne permet pas de monter l’ISO : acceptez un léger flou.'}`,
    });
  }
  if (suivi) {
    const cible = cibleFile(intentions.find(deFile));
    const v = formatVitesse(couple);
    if (couple.tv > cible + 1) {
      const ferme = couple.ouverture.av < 9;
      av.push({
        code: ferme ? 'fileTropRapide' : 'fileTropClair',
        niveau: 'warn',
        message: ferme
          ? `${v} est trop rapide pour un filé : le fond restera net. Fermez l’ouverture pour descendre vers 1/${VITESSE_FILE[cible]}.`
          : `Trop de lumière pour un filé à 1/${VITESSE_FILE[cible]} : même à f/22, il faudrait ${v}. Vissez un filtre ND${ndPour(ev - 9, cible)}, ou attendez l’ombre ou la fin de journée.`,
      });
    }
    if (couple.tv < 4) {
      const iso = pisteIso(film, isoEff);
      av.push({
        code: 'fileTropSombre',
        niveau: 'warn',
        message: `${v} est trop lent pour garder le sujet net en le suivant. ${couple.ouverture.n > plusOuverte(obj).n ? 'Ouvrez davantage' : `Cherchez une rue mieux éclairée${iso ? `, ou ${iso}` : ''}`}.`,
      });
    }
  }
  if (strategie === 'mouvement' && couple.tv > 5) {
    av.push({ code: 'mouvementTropClair', niveau: 'warn', message: `Trop de lumière pour un flou de mouvement : un filtre ND${ndPour(ev - 9, 4)} est nécessaire à f/22.` });
  }
  if (strategie === 'trainees' && couple.tvIdeal > 0.5) {
    av.push({ code: 'traineesTropClair', niveau: 'warn', message: `Trop de lumière pour de longues traînées : filtre ND${ndPour(ev - 9, -2)} à f/22, ou attendez qu’il fasse plus sombre.` });
  }
  if (strategie === 'pose' && couple.etat !== 'poseB') {
    av.push({ code: 'poseTropClair', niveau: 'warn', message: `Trop de lumière pour le mode B : même à f/22, la pose serait plus courte qu’une seconde. Passez en mode A ou en manuel, ou vissez un filtre ND${ndPour(ev - 9, -1)}.` });
  }
  if (intentions.includes('fondFlou') && intentions.includes('toutNet')) {
    av.push({
      code: 'conflit',
      niveau: 'info',
      message: '« Fond flou » et « Tout net » sont incompatibles : priorité au fond flou.',
    });
  }

  const conseils: string[] = [];
  if (enB && !peint) conseils.push('Mode B : l’obturateur reste ouvert tant que vous appuyez. Utilisez un déclencheur souple et comptez les secondes à voix haute.');
  if (nuit) {
    conseils.push(
      auto
        ? 'Nuit : le ciel noir et les lumières vives trompent la cellule. Cadrez pour que le cercle central couvre une zone éclairée, ou passez en manuel.'
        : 'Nuit : le ciel noir et les lumières vives trompent la cellule. Vérifiez la mesure de près sur une zone éclairée, vitrine ou trottoir, puis recadrez.',
      `Doublez les vues qui comptent : une à +1 IL et une à −1 IL. La nuit, il n’y a pas une seule bonne exposition.`,
    );
    if (strategie === 'neons' || strategie === 'neonGros') conseils.push('Certaines enseignes clignotent sans que l’œil le voie : doublez avec une vue au 1/60 pour ne pas en avoir une à moitié éteinte.');
  }
  const lp = !!effet;
  if (!nuit && !lp && film.tungstene && evScene >= 9) conseils.push('En plein jour, ce film vire au bleu : vissez un filtre ambre 85B et choisissez-le dans « Filtre », ou gardez le bleu pour l’effet.');
  if (!peint && couple.etat === 'poseB' && film.reciprociteApprox) conseils.push('Pose longue : la correction de ce film vient d’essais de photographes, pas du fabricant. Doublez avec une pose deux fois plus longue.');
  if (!nuit && !lp && (e.contraste === 'fort' || intentions.includes('silhouette') || intentions.includes('ciel'))) {
    conseils.push(
      auto
        ? 'Mesure pondérée centrale : le FG-20 se fait piéger par les ciels lumineux, l’eau et le contre-jour. En mode A il remesure dès que vous recadrez : compensez, ou passez en manuel.'
        : 'Mesure pondérée centrale : le FG-20 se fait piéger par les ciels lumineux, l’eau et le contre-jour. Visez le sujet dans le cercle central, mémorisez, puis recadrez.',
    );
  }
  if (auto) {
    conseils.push('Mode A : réglez l’ouverture, le FG-20 choisit la vitesse, de 1 s à 1/1000. La position voisine du A ajoute un signal sonore si la lumière sort de la plage ou si la vitesse descend vers 1/30.');
  }
  if (!nuit && !lp) conseils.push(
    `Compensation : le FG-20 assombrit la neige, le sable clair et les sujets à contre-jour. Ajoutez +1 IL (bague ISO sur la moitié de sa valeur) ou +2 IL (bouton maintenu).${film.type === 'diapo' ? ' En diapo, ne dépassez pas +1 IL.' : ''}`,
  );
  if (film.type === 'nb' && !nuit && !lp) {
    conseils.push(
      intentions.includes('ciel')
        ? 'Ciel en N&B : filtre jaune (×2, +1 IL) pour des nuages lisibles, orange (×4, +2 IL) pour un ciel dramatique.'
        : 'Filtres N&B : jaune ×2 (+1 IL), orange ×4 (+2 IL), vert ×2 (+1 IL, peaux et feuillages).',
    );
  }
  if (intentions.includes('ciel') && film.type === 'diapo') {
    conseils.push('Ciel en diapo : mesurez avec une partie du ciel dans le cercle, ou fermez d’1/3 IL. Un filtre dégradé gris aide beaucoup.');
  }
  if (intentions.includes('ciel') && film.type === 'couleur') {
    conseils.push('Ciel en négatif couleur : le film garde bien les hautes lumières, inutile de sous-exposer. Un filtre polarisant renforce le bleu.');
  }
  if (intentions.includes('grain')) {
    if (film.plage) conseils.push(`Pour un grain marqué, réglez ISO ${film.plage.max} : développement normal, contraste plus dur.`);
    else if (film.type === 'diapo') conseils.push('Cette diapo a un grain très fin : pour un grain marqué, préférez Tri-X ou HP5.');
    else if (Math.abs(e.push) < 0.05 && film.pushMax > 0) {
      const crans = film.pushMax >= 2 ? 2 : 1;
      conseils.push(`Pour un grain marqué, réglez ISO ${film.iso * 2 ** crans} sur toute la pellicule et demandez un développement poussé (push +${crans}) au labo.`);
    }
  }
  if (intentions.includes('silhouette')) {
    conseils.push('Silhouette : exposition réglée pour le ciel (≈ −2 IL sur le sujet).');
  }
  if (intentions.includes('ombres')) {
    conseils.push(
      film.type === 'diapo'
        ? 'Détail dans les ombres : +1/3 IL seulement, une diapo ne rattrape pas les hautes lumières.'
        : film.plage
          ? `Détail dans les ombres : +2/3 IL ajoutés. Ce film a des noirs profonds, un ISO proche de ${film.plage.min} les ouvre encore.`
          : 'Détail dans les ombres : +2/3 IL ajoutés, le négatif rattrapera les hautes lumières.',
    );
  }
  if (!peint) conseils.push(conseilFilm(film, auto ? 'A' : 'M'));

  return {
    isoEff,
    biais,
    evCible: ev,
    strategie,
    recommande,
    couple,
    impose,
    mode: e.mode ?? 'M',
    objectif: obj,
    compensation: auto ? biais.total : biais.compensation,
    geste: auto ? gesteCompensation(biais.total, isoEff) : { type: 'aucun' },
    equivalences: eq,
    horsPlage,
    avertissements: av,
    explication: expliquer(strategie, couple, choix.note, mainLevee, obj.focale),
    conseils,
  };
}

const expliquerTrepied = (o: string, v: string) => `${o} donne une image nette d’un bord à l’autre ; le trépied permet de poser plus longtemps (${v}).`;

function expliquer(s: Strategie, c: Couple, note: string | undefined, mainLevee: boolean, focale: number): string {
  const o = c.ouverture.label;
  const v = formatVitesse(c);
  switch (s) {
    case 'fondFlou':
      return c.ouverture.n <= 2.8
        ? focale < 35
          ? `${o} est l’ouverture qui floute le plus. Au ${focale} mm, le fond reste lisible au-delà d’un mètre : approchez-vous du sujet.`
          : `${o} donne une faible profondeur de champ : le sujet se détache sur un fond flou.`
        : `Fond flou limité : à ${v}, le FG-20 est au maximum, ${o} est l’ouverture la plus grande possible sans filtre ND.`;
    case 'toutNet':
      return `${o} assure une grande profondeur de champ : premier plan et arrière-plan nets${note ? ` (${note})` : ''}.`;
    case 'figer':
      return c.tv >= 9 ? `${v} fige le mouvement ; ${o} laisse entrer assez de lumière.` : `${v} est la vitesse la plus rapide possible ici.`;
    case 'file':
      return `${v} étire le fond pendant que vous suivez le sujet ; ${o} compense la lumière.`;
    case 'neons':
      return `Exposé pour les enseignes : leurs couleurs restent denses et le ciel reste noir. ${v} à ${o}.`;
    case 'neonGros':
      return `Réglé pour le tube lui-même (IL ${IL_TUBE} ou plus), bien plus clair que la rue : ${v} garde sa couleur et ${o} laisse le fond dans le noir.`;
    case 'ruelle':
      if (!mainLevee) return expliquerTrepied(o, v);
      return `${o} capte l’ambiance de la rue ; ${v} ${c.tv >= 6 ? 'évite le flou de bougé' : 'est la vitesse la plus rapide possible ici'}.`;
    case 'danse':
      return `${v} laisse le temps de bouger l’appareil : chaque lumière devient un trait ; ${o} compense la lumière.`;
    case 'lightpainting':
      return `${v.slice(2)} laissent le temps de dessiner ; ${o} donne un trait net et lumineux sans trop éclaircir le décor.`;
    case 'pose':
      return c.etat === 'poseB' ? `En mode B, vous tenez l’obturateur ouvert ${v.slice(2)} ; ${o} donne la bonne quantité de lumière.` : `Même à ${o}, la scène est trop claire pour une pose en mode B.`;
    case 'portrait':
      if (focale < 35) return `${o} garde le visage net avec l’ambiance de la rue autour ; ${v} ${c.tv >= 6 ? 'évite le flou de bougé' : 'demande un sujet immobile'}.`;
      return `${o} détache le visage et change les lumières du fond en ronds ; ${v} garde le sujet net.`;
    case 'mouvement':
      return `${v} rend flou ce qui bouge et laisse le décor net ; ${o} compense la lumière.`;
    case 'trainees':
      return `Pendant la pose, les phares dessinent des lignes ; ${o} évite de surexposer la rue.`;
    case 'aucune':
      if (!mainLevee && c.tv < 7) return expliquerTrepied(o, v);
      return `Compromis polyvalent : ${o} pour une netteté confortable, ${v} pour éviter le flou${mainLevee ? ' à main levée' : ''}.`;
  }
}
