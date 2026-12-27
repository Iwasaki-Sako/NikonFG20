// Ce que l'appli montre une fois « Nuit et lumière » ou « Lightpainting » choisi : situations, matériel, gestes.
import { calculer, formatVitesse, LIBELLES_INTENTION, type Entree, type Intention } from './exposure';
import type { Film } from './films';
import { SITUATIONS_NUIT, trepiedVoulu, poseVoulue } from './nuit';

export interface Situation {
  id: Intention;
  titre: string;
  comment: string;
}

const COMMENTS: Partial<Record<Intention, string>> = {
  neonGros: 'Remplissez le cadre, du noir autour : le tube garde sa couleur.',
  ruelle: 'Placez le sujet près d’une vitrine ou d’une enseigne : elle l’éclaire.',
  portrait: 'Visage à moins d’un mètre de l’enseigne, tourné vers elle.',
  vitrine: 'Sujet de profil devant la vitrine. Mesurez la vitrine, pas la personne.',
  reflets: 'Flaque, vitre ou capot, au ras du sol. Mise au point sur le reflet.',
  mouvement: 'Le néon reste net pendant que les piétons passent.',
  trainees: 'Ouvrez quand la voiture entre dans le cadre, fermez quand elle en sort.',
};

export const SITUATIONS: Situation[] = SITUATIONS_NUIT.map((id) => ({ id, titre: LIBELLES_INTENTION[id], comment: COMMENTS[id]! }));

/** Réglages de cette situation pour la lumière mesurée. */
export function reglageSituation(id: Intention, e: Entree): { reglage: string; trepied: boolean } {
  const mode = poseVoulue(id) ? 'B' : e.mode === 'B' ? 'M' : e.mode;
  const r = calculer({ ...e, intentions: [id], mainLevee: !trepiedVoulu(id), mode, impose: null });
  return { reglage: `${r.couple.ouverture.label} · ${formatVitesse(r.couple)}`, trepied: trepiedVoulu(id) };
}

export function materielNuit(film: Film, iso: number): string[] {
  return [
    film.tungstene
      ? 'Aucun filtre la nuit : ce film est fait pour la lumière des lampes.'
      : film.type === 'nb'
        ? 'En noir et blanc, cherchez les formes et les contrastes : la couleur des néons disparaît.'
        : 'Film équilibré pour le jour : les lampadaires vireront à l’orange, les néons garderont leur couleur.',
    iso < 400 && `ISO ${iso} est lent pour la nuit : prévoyez le trépied, ou un film 400 ou 800.`,
    'Trépied et déclencheur souple pour les poses longues.',
    'Piles neuves : sans elles, le FG-20 ne garde que M90 et B.',
  ].filter((x): x is string => !!x);
}

export function surPlace(film: Film): string[] {
  return [
    'Mesurez le visage de près, passez en manuel avec ces valeurs, puis reculez et cadrez : le néon ne trompera plus la cellule.',
    'À f/2.8 et 1 m, la zone nette ne fait que 6 cm : mise au point sur l’œil le plus proche.',
    'Deux enseignes de couleurs différentes : une éclaire le visage, l’autre reste floue derrière.',
    'L’heure bleue, juste après le coucher du soleil, et la pluie donnent les plus belles couleurs.',
    film.halos
      ? 'Halos rouges : ils grandissent avec les lumières très vives. Placez-les sur un fond noir pour les montrer, hors du cadre pour les éviter.'
      : film.type === 'diapo'
        ? 'Doublez les vues importantes à ±1/2 IL : une diapo ne pardonne pas.'
        : 'Doublez les vues importantes avec +1 IL : un négatif supporte mieux trop de lumière que pas assez.',
  ];
}

export const ETAPES_LIGHTPAINTING: string[] = [
  'Appareil sur trépied, dans un endroit sombre, loin des lampadaires.',
  'Éclairez l’endroit où vous dessinerez, faites la mise au point dessus, puis ne touchez plus la bague.',
  'Molette sur B. Ouvrez avec le déclencheur souple et gardez-le enfoncé.',
  'Dessinez avec la lampe tournée vers l’objectif, sans vous arrêter.',
  'Éteignez la lampe, puis relâchez le déclencheur.',
];

export function astucesLightpainting(film: Film): string[] {
  return [
    'Habits sombres, et restez en mouvement : vous n’apparaîtrez pas sur la photo.',
    'Trait trop pâle : ouvrez d’un cran ou bougez plus lentement. Trait trop épais : fermez d’un cran ou accélérez.',
    'Portrait : le sujet ne bouge plus, éclairez-le une seconde de côté, puis dessinez autour de lui.',
    film.type === 'nb'
      ? 'En noir et blanc, seule la forme du trait compte : la couleur de la lampe ne se verra pas.'
      : film.tungstene
        ? 'Avec ce film, une LED blanche donne un trait bleuté, une ampoule chaude un trait presque blanc.'
        : 'Avec ce film, une LED blanche donne un trait blanc, une ampoule chaude un trait orangé.',
    ...(film.halos ? ['Le trait aura un halo rouge : c’est la signature de ce film.'] : []),
    'Faites trois essais : 5, 10 et 15 secondes de dessin.',
  ];
}
