// Guide de shooting de nuit avec néons : photos à faire, matériel, gestes sur place.
import type { Mode } from './compensation';
import { calculer, formatVitesse, type Intention } from './exposure';
import type { Film } from './films';

export interface Idee {
  titre: string;
  comment: string;
  intention: Intention;
  mainLevee: boolean;
  /** lumière habituelle, IL à ISO 100 (tables ANSI et guides de nuit) */
  il: number;
}

export const IDEES: Idee[] = [
  { titre: 'Portrait à la lueur', comment: 'À moins d’un mètre de l’enseigne, visage tourné vers elle.', intention: 'portrait', mainLevee: true, il: 6 },
  { titre: 'L’enseigne seule', comment: 'Remplissez le cadre, avec du noir autour pour faire ressortir le néon.', intention: 'neons', mainLevee: true, il: 9 },
  { titre: 'Silhouette en vitrine', comment: 'Sujet de profil devant la vitrine. Mesurez la vitrine, pas la personne.', intention: 'neons', mainLevee: true, il: 8 },
  { titre: 'Reflets', comment: 'Flaque, vitre ou capot, au ras du sol. Mise au point sur le reflet, pas sur la surface.', intention: 'neons', mainLevee: true, il: 7 },
  { titre: 'Passants flous', comment: 'Votre sujet ne bouge plus, la foule passe autour.', intention: 'mouvement', mainLevee: false, il: 6 },
  { titre: 'Traînées de phares', comment: 'Depuis un pont ou un virage, quand les voitures arrivent.', intention: 'trainees', mainLevee: false, il: 5 },
];

export function departIdee(i: Idee, film: Film, iso: number, mode: Mode): { reglage: string; trepied: boolean } {
  const r = calculer({ evScene: i.il, film, push: Math.log2(iso / film.iso), intentions: [i.intention], mainLevee: i.mainLevee, mode, nuit: true });
  return { reglage: `${r.couple.ouverture.label} · ${formatVitesse(r.couple)}`, trepied: !i.mainLevee };
}

export function preparation(film: Film, iso: number): string[] {
  return [
    film.tungstene
      ? 'Aucun filtre la nuit : ce film est fait pour la lumière des lampes.'
      : film.type === 'nb'
        ? 'En noir et blanc, cherchez les formes et les contrastes : la couleur des néons disparaît.'
        : 'Film équilibré pour le jour : les lampadaires vireront à l’orange, les néons garderont leur couleur.',
    iso < 400 && `ISO ${iso} est lent pour la nuit : prévoyez le trépied, ou un film 400 ou 800.`,
    'Trépied et déclencheur souple pour les poses longues.',
    'Piles neuves : sans elles, le FG-20 ne garde que M90 et B.',
    'Venez à l’heure bleue, juste après le coucher du soleil, ou après la pluie pour les reflets.',
  ].filter((x): x is string => !!x);
}

export function surPlace(film: Film): string[] {
  return [
    'Mesurez le visage de près, passez en manuel avec ces valeurs, puis reculez et cadrez : le néon ne trompera plus la cellule.',
    'À f/2.8 et 1 m, la zone nette ne fait que 6 cm : mise au point sur l’œil le plus proche.',
    'Deux enseignes de couleurs différentes : une éclaire le visage, l’autre reste floue derrière.',
    film.halos
      ? 'Halos rouges : ils grandissent avec les lumières très vives. Placez-les sur un fond noir pour les montrer, hors du cadre pour les éviter.'
      : film.type === 'diapo'
        ? 'Doublez les vues importantes à ±1/2 IL : une diapo ne pardonne pas.'
        : 'Doublez les vues importantes avec +1 IL : un négatif supporte mieux trop de lumière que pas assez.',
  ];
}
