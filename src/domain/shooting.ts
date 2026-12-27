// Ce que l'appli montre une fois « Nuit et lumière » ou « Lightpainting » choisi : situations, matériel, gestes.
import { calculer, formatVitesse, LIBELLES_INTENTION, type Entree, type Intention } from './exposure';
import type { Film } from './films';
import { EFFETS_LUMIERE, SITUATIONS_NUIT, trepiedVoulu, poseVoulue } from './nuit';

export interface Situation {
  id: Intention;
  titre: string;
  comment: string;
  /** gestes dans l'ordre, pour les effets de lightpainting */
  etapes?: string[];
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

const EFFETS_TEXTES: Partial<Record<Intention, Omit<Situation, 'id'>>> = {
  lightpainting: {
    titre: 'Dessin à la lampe',
    comment: 'Lampe tournée vers l’objectif, dessinez en l’air sans vous arrêter.',
    etapes: [
      'Endroit sombre, loin des lampadaires. Appareil sur trépied.',
      'Éclairez l’endroit où vous dessinerez, faites la mise au point dessus, puis ne touchez plus la bague.',
      'Molette sur B. Ouvrez avec le déclencheur souple et gardez-le enfoncé.',
      'Dessinez, puis éteignez la lampe avant de relâcher le déclencheur.',
    ],
  },
  lpPhares: {
    titre: 'Traînées de phares',
    comment: 'Un pont, un virage ou un rond-point : les courbes font les plus belles lignes.',
    etapes: [
      'Trépied à l’abri de la circulation, mise au point sur la route, là où passent les voitures.',
      'Choisissez votre côté : phares blancs si les voitures viennent vers vous, feux rouges si elles s’éloignent.',
      'Ouvrez juste avant qu’une voiture entre dans le cadre, fermez quand elle en sort.',
      'Peu de voitures ? Gardez ouvert et cachez l’objectif avec un carton noir entre deux passages.',
      'Un bus ou un camion trace des lignes en hauteur : attendez-le pour remplir le haut de l’image.',
    ],
  },
  lpEcriture: {
    titre: 'Écrire un mot',
    comment: 'Petite lampe, grandes lettres. Trois à cinq lettres suffisent.',
    etapes: [
      'Face à l’appareil, votre mot sortira à l’envers : écrivez-le en miroir, ou retournez l’image au scan.',
      'Repérez au sol les bords du cadre pour que toutes les lettres y tiennent.',
      'Ouvrez, puis tracez chaque lettre à la même vitesse.',
      'Entre deux lettres, cachez la lampe avec la main.',
      'Éteignez, sortez du cadre, puis refermez.',
    ],
  },
  lpCercle: {
    titre: 'Cercle et sphère',
    comment: 'Une petite lampe au bout d’une ficelle solide, que vous faites tourner.',
    etapes: [
      'Attachez bien la lampe, et vérifiez que personne n’est à portée.',
      'Marquez un point au sol et faites la mise au point dessus.',
      'Cercle : faites tourner la lampe face à l’appareil, trois ou quatre tours.',
      'Sphère : continuez à tourner la lampe et pivotez lentement autour du point, un demi-tour complet.',
      'Au ras d’une flaque, le cercle se double de son reflet.',
    ],
  },
  lpDecor: {
    titre: 'Éclairer un décor',
    comment: 'Une voiture, un arbre ou une façade, éclairés à la lampe comme au pinceau.',
    etapes: [
      'Trépied, puis mise au point sur le sujet éclairé par la lampe.',
      'Ouvrez, et balayez le sujet sans vous arrêter, comme pour le peindre.',
      'Éclairez de côté, jamais depuis l’appareil : le relief apparaît.',
      'Cachez la lampe derrière vous : si l’objectif la voit, elle laisse un trait.',
      'Le sujet ressort trop sombre ? Passez deux fois plus longtemps dessus.',
    ],
  },
  lpManege: {
    titre: 'Manège et fête foraine',
    comment: 'La grande roue devient un disque de lumière, les manèges des rubans.',
    etapes: [
      'Trépied, avec un élément immobile dans le cadre : un stand, un arbre, une personne.',
      'Mise au point sur le manège à l’arrêt, ou sur son mât.',
      'Ouvrez quand le manège tourne à pleine vitesse.',
      'Un tour complet donne un cercle fermé. Plus court, vous aurez des arcs.',
      'Faites-en une juste après le coucher du soleil : le ciel bleu détache les lumières.',
    ],
  },
  lpDanse: {
    titre: 'Lumières qui dansent',
    comment: 'Ici, c’est l’appareil qui bouge : les néons deviennent des traits de couleur.',
    etapes: [
      'Sans trépied. Cadrez des lumières bien séparées sur un fond noir.',
      'Déclenchez et bougez l’appareil d’un seul geste : de haut en bas, en arc ou en zigzag.',
      'Pour une image nette avec des traits : restez immobile la première moitié, bougez ensuite.',
      'Essayez aussi de tourner l’appareil autour de l’objectif : les lumières forment une spirale.',
      'Chaque essai est différent : prévoyez-en trois ou quatre.',
    ],
  },
};

export const EFFETS: Situation[] = EFFETS_LUMIERE.map((id) => ({ id, ...EFFETS_TEXTES[id]! }));

/** Conseils du moment, selon que la lumière vient de votre lampe ou de la ville. */
export function astucesLightpainting(film: Film, lampe: boolean): string[] {
  const couleur =
    film.type === 'nb'
      ? 'En noir et blanc, seule la forme du trait compte : la couleur des lumières ne se verra pas.'
      : film.tungstene
        ? 'Avec ce film, une LED blanche ou un phare blanc donne un trait bleuté, une ampoule chaude un trait presque blanc.'
        : 'Avec ce film, une LED blanche donne un trait blanc, une ampoule chaude un trait orangé.';
  return [
    ...(lampe
      ? [
          'Habits sombres, et restez en mouvement : vous n’apparaîtrez pas sur la photo.',
          'Trait trop pâle : ouvrez d’un cran ou bougez plus lentement. Trait trop épais : fermez d’un cran ou accélérez.',
          'Une feuille de couleur transparente devant la lampe change la couleur du trait.',
          'Portrait : le sujet ne bouge plus, éclairez-le une seconde de côté, puis dessinez autour de lui.',
        ]
      : [
          'Le temps de pose règle la longueur des traits, l’ouverture leur éclat.',
          'Traits trop blancs : fermez d’un cran. Trop pâles : ouvrez d’un cran.',
          'Gardez du noir dans l’image : les traits y ressortent mieux que sur un décor éclairé.',
        ]),
    couleur,
    ...(film.halos ? ['Les traits auront un halo rouge : c’est la signature de ce film.'] : []),
    lampe ? 'Faites trois essais : 5, 10 et 15 secondes de dessin.' : 'Doublez les vues qui comptent avec une pose deux fois plus longue.',
  ];
}
