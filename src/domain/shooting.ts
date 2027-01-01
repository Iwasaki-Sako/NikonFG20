// Ce que l'appli montre une fois « Nuit et lumière » ou « Lightpainting » ou « Filé » choisi : situations, matériel, gestes.
import { calculer, enReserve, formatVitesse, LIBELLES_INTENTION, type Entree, type Intention, type Resultat } from './exposure';
import type { Film } from './films';
import { cibleFile, distanceFile, SUJETS_FILE } from './file';
import { OBJECTIF, plusOuverte, zoneNette, type Objectif } from './lens';
import { EFFETS_LUMIERE, SITUATIONS_NUIT, trepiedVoulu, poseVoulue } from './nuit';
import { LIBELLES_LUMIERE, PRESETS_IL } from './presets';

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

/** Réglages de cette situation pour la lumière mesurée, avec l'appui choisi à l'écran. */
export function reglageSituation(id: Intention, e: Entree): { reglage: string; trepied: boolean } {
  // le trépied imposé par la situation en cours se range en la quittant
  const trepied = trepiedVoulu(id) || (!e.mainLevee && id !== 'lpDanse' && !trepiedVoulu(e.intentions[0]));
  const mode = poseVoulue(id) ? 'B' : e.mode === 'B' ? 'M' : e.mode;
  const r = calculer({ ...e, intentions: [id], mainLevee: !trepied, mode, impose: null });
  return { reglage: `${r.couple.ouverture.label} · ${formatVitesse(r.couple)}`, trepied };
}

export function materielNuit(film: Film, iso: number): string[] {
  return [
    film.tungstene
      ? 'Aucun filtre la nuit : ce film est fait pour la lumière des lampes.'
      : film.type === 'nb'
        ? 'En noir et blanc, cherchez les formes et les contrastes : la couleur des néons disparaît.'
        : 'Film équilibré pour le jour : les lampadaires vireront à l’orange, les néons garderont leur couleur.',
    iso < 400 && `ISO ${iso} est lent pour la nuit : prévoyez le trépied, ou un film 400 ou 800.`,
    'Trépied et déclencheur souple pour les poses longues. Jusqu’à 1 s, le retardateur convient aussi.',
    'Piles neuves : sans elles, le FG-20 ne garde que M90 et B.',
  ].filter((x): x is string => !!x);
}

const metres = (x: number) => `${(x < 10 ? x.toFixed(1) : x.toFixed(0)).replace('.', ',').replace(/,0$/, '')} m`;

export interface Appui {
  titre: string;
  points: string[];
}

/** De nuit : comment s'y prendre à main levée ou sur trépied, avec ce film et cet objectif. */
export function conseilsAppui(film: Film, iso: number, mainLevee: boolean, obj: Objectif = OBJECTIF, situations = true): Appui {
  const max = plusOuverte(obj).label;
  const large = obj.focale < 35;
  const ideal = film.isoConseille;
  const z = (n: number, m: number) => zoneNette(n, m, obj.focale);
  if (mainLevee) {
    const sujet = z(plusOuverte(obj).n, 2);
    return {
      titre: 'De nuit, à main levée',
      points: [
        large
          ? `Ouvrez à ${max} et gardez 1/30 ou plus rapide, calé contre un mur ou un poteau. Déclenchez en fin d’expiration.`
          : `Ouvrez entre ${max} et f/2.8, et gardez 1/60 ou plus rapide. Calé contre un mur ou un poteau, 1/30 reste possible : déclenchez en fin d’expiration.`,
        ...(ideal
          ? [
              enReserve(film, iso)
                ? `Restez à ISO ${iso} pour des noirs profonds. Sous 1/30 à ${max}, passez à ISO ${film.iso} : même développement, un peu plus de grain dans les noirs.`
                : `Vous êtes à ISO ${iso} : revenez à ${ideal} dès que la lumière le permet, les noirs seront plus profonds.`,
            ]
          : [`Sous 1/30 à ${max} : posez l’appareil sur un muret, ou prenez le trépied.`]),
        `À ${max}, l’image est plus douce et les néons bavent un peu : fermez d’un cran dès que la vitesse le permet.`,
        `Sujet à 2 m et ${max} : net de ${metres(sujet.pres)} à ${metres(sujet.loin)} seulement. Faites le point sur lui, pas sur l’enseigne.`,
      ],
    };
  }
  return {
    titre: 'De nuit, sur trépied',
    points: [
      'Rue, décor, enseignes : fermez à f/5.6 ou f/8. L’objectif y est le plus net, d’un bord à l’autre.',
      ...(ideal ? [`Restez à ISO ${ideal}, même dans une rue sombre : c’est la pose qui s’allonge, et les noirs restent profonds.`] : ['Gardez l’ISO du film : sur trépied, c’est la pose qui s’allonge.']),
      `Toute la rue nette : ${large ? 'f/8 et mise au point à 3,5 m' : 'f/8 et mise au point vers 10 m'}. Net de ${metres(z(8, large ? 3.5 : 10).pres)} environ jusqu’au fond.`,
      `Sous 1/15, une personne doit rester immobile. Pour flouter les passants ou tracer les phares, choisissez cette situation ${situations ? 'plus bas' : 'dans « Nuit et lumière »'}.`,
    ],
  };
}

export function surPlace(film: Film, obj: Objectif = OBJECTIF): string[] {
  const z = zoneNette(2.8, 1, obj.focale);
  return [
    'Mesurez le visage de près, passez en manuel avec ces valeurs, puis reculez et cadrez : le néon ne trompera plus la cellule.',
    `À f/2.8 et 1 m, la zone nette ne fait que ${Math.round((z.loin - z.pres) * 100)} cm : mise au point sur l’œil le plus proche.`,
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

const TITRES_SUJETS: Partial<Record<Intention, string>> = { file: 'Voiture, vélo, scooter', filePassant: 'Passant, coureur', fileRapide: 'Moto, voiture rapide' };

/** Sujets d'un filé ; le recul dépend de l'objectif. */
export function sujets(obj: Objectif = OBJECTIF): Situation[] {
  const d = (i: Intention) => distanceFile(i, obj.focale);
  const comments: Partial<Record<Intention, string>> = {
    file: `À ${d('file')} ou ${d('file') + (obj.focale < 35 ? 1 : 2)} m de la voie : plus près, une voiture remplit déjà le cadre.`,
    filePassant: `À ${d('filePassant')} m environ. Il avance lentement : la vitesse doit l’être aussi.`,
    fileRapide: `À ${d('fileRapide')} m ou plus : de près, le suivi devient trop brusque.`,
  };
  return SUJETS_FILE.map((id) => ({ id, titre: TITRES_SUJETS[id]!, comment: comments[id]! }));
}

export interface Moment {
  nuit: boolean;
  titre: string;
  /** réglages de départ pour les lumières courantes, avec ce film */
  reperes: { lumiere: string; reglage: string; note?: string }[];
  points: string[];
}

/** Les deux cas du filé, celui de la lumière mesurée en premier. */
export function momentsFile(id: Intention, e: Entree, nuitDabord: boolean): Moment[] {
  const { film } = e;
  const reperes = (l: ('soleil' | 'nuages' | 'ombre' | 'neons' | 'rueVive' | 'rue')[]) =>
    l.map((x) => {
      const r = calculer({ ...e, evScene: PRESETS_IL[x], intentions: [id], mode: 'M', impose: null, compensation: 0 });
      const nd = r.avertissements.find((a) => a.code === 'fileTropClair')?.message.match(/ND\d+/)?.[0];
      const sombre = r.avertissements.some((a) => a.code === 'fileTropSombre');
      return { lumiere: LIBELLES_LUMIERE[x].replace(/^Nuit, (.)/, (_, c: string) => c.toUpperCase()), reglage: `${r.couple.ouverture.label} · ${formatVitesse(r.couple)}`, note: nd ? `filtre ${nd}` : sombre ? 'trop sombre' : undefined };
    });
  const jour: Moment = {
    nuit: false,
    titre: 'De jour',
    reperes: reperes(['soleil', 'nuages', 'ombre']),
    points: [
      'Il y a souvent trop de lumière : fermez à f/16 ou f/22, puis passez à la vitesse au-dessus si besoin.',
      'Ombre, ciel couvert ou fin de journée : la vitesse lente devient facile à obtenir.',
      'Cherchez un fond varié et coloré, comme des arbres, des vitrines ou des affiches. Un mur uni ne montre pas l’effet.',
      'Gardez le soleil dans votre dos ou sur le côté, pour éclairer le flanc du sujet.',
    ],
  };
  const nuit: Moment = {
    nuit: true,
    titre: 'De nuit',
    reperes: reperes(['neons', 'rueVive', 'rue']),
    points: [
      'Visez un fond d’enseignes et de vitrines : leurs lumières s’étirent en rubans.',
      'Déclenchez quand le sujet passe sous un lampadaire ou devant une vitrine. Ailleurs, il restera noir.',
      'Mesurez la route sans phares ni enseignes dans le viseur, puis gardez ces valeurs en manuel.',
      'À grande ouverture, la zone nette est courte : soignez la mise au point.',
      ...(film.halos ? ['Les phares et les néons auront un halo rouge : c’est la signature de ce film.'] : []),
    ],
  };
  return nuitDabord ? [nuit, jour] : [jour, nuit];
}

/** Nombre gravé sur la molette pour chaque indice de vitesse. */
const NOMBRE_VITESSE: Record<number, number> = { 4: 15, 5: 30, 6: 60, 7: 125 };

/** Gestes sur le FG-20 pour obtenir ces réglages à l'aiguille du viseur. */
export function reglerFile(id: Intention, r: Resultat, nuit: boolean): string[] {
  const o = r.couple.ouverture;
  const max = plusOuverte(r.objectif).label;
  // lumière hors de portée : on part quand même de la vitesse visée
  const cible = cibleFile(id);
  const tv = r.couple.tv > cible + 1 || r.couple.tv < 4 ? cible : r.couple.tv;
  const v = NOMBRE_VITESSE[tv];
  const viser = `Visez la route, pressez légèrement le déclencheur, puis tournez la bague d’ouverture jusqu’à ce que l’aiguille du viseur arrive sur ${v}. Partez de ${o.label}.`;
  return [
    ...(r.mode === 'A'
      ? [`Molette sur A. ${viser}`, 'Des phares ou une carrosserie noire peuvent changer la vitesse pendant le suivi : en manuel, elle ne bouge plus.']
      : [`Molette des vitesses sur ${v}.`, viser]),
    `Aiguille du côté de 1000 : trop de lumière, fermez vers f/22. De l’autre côté : pas assez, ouvrez vers ${max}.`,
    nuit
      ? `À ${max} et toujours pas assez de lumière : descendez jusqu’à 15, pas plus bas.`
      : 'À f/22 et toujours trop de lumière : montez d’un cran de vitesse. Le fond filera un peu moins.',
  ];
}

export function pointFile(id: Intention, r: Resultat): string[] {
  const d = distanceFile(id, r.objectif.focale);
  const { pres, loin } = zoneNette(r.couple.ouverture.n, d, r.objectif.focale);
  return [
    `Restez à l’abri, à ${d} m environ de la trajectoire. Le sujet doit passer de profil, jamais venir vers vous.`,
    'Faites le point à l’avance sur le sol, là où il passera, puis ne touchez plus la bague.',
    `À ${r.couple.ouverture.label} et ${d} m, tout est net de ${metres(pres)} ${loin === Infinity ? 'à l’infini' : `à ${metres(loin)}`}.`,
    'Laissez de l’espace devant le sujet, du côté où il va.',
  ];
}

export function gesteFile(id: Intention): string[] {
  const t = cibleFile(id);
  const v = (k: number) => `1/${NOMBRE_VITESSE[k]}`;
  return [
    'Pieds tournés vers l’endroit où vous déclencherez, coudes serrés. Tournez le buste, pas les bras.',
    'Suivez le sujet dès qu’il arrive, en gardant le même détail au centre : une portière, un casque.',
    'Déclenchez en douceur quand il passe devant vous, et continuez de le suivre après le clic.',
    `Sujet flou ? Essayez ${v(t + 1)}. Fond trop net ? ${t > 4 ? `Descendez à ${v(t - 1)}` : 'Rapprochez-vous un peu'}.`,
    'Prévoyez quatre ou cinq passages : tout le monde en rate.',
  ];
}

/** Espaces insécables : pas de « : » ni d'unité seule en début de ligne. */
export const insecable = (t: string) => t.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (m|s|cm|IL)\b/g, '$1\u00a0$2');

/** Tout net : une mise au point fixe suffit, de près jusqu'à l'infini. */
export function astuceToutNet(obj: Objectif): string {
  // distance hyperfocale à f/8, en mètres
  const h = (obj.focale * obj.focale) / (8 * 0.03) / 1000;
  const m = h > 8 ? Math.round(h) : Math.ceil(2 * h) / 2;
  return `À f/8, faites le point ${h > 8 ? 'vers' : 'à'} ${metres(m)} : tout sera net de ${metres(zoneNette(8, m, obj.focale).pres)} à l’infini, sans y retoucher.`;
}
