// Une seule phrase et, si possible, un seul bouton sous les réglages.
import { compensationSujet, type Compensation } from './compensation';
import { couplePourOuverture, formatDuree, formatIL, isoSuperieur, type Intention, type Resultat } from './exposure';
import type { Film } from './films';
import { OBJECTIF, tvMainLevee } from './lens';

export type ActionReglage =
  | { type: 'ouverture'; n: number; label: string }
  | { type: 'iso'; iso: number; label: string }
  | { type: 'trepied'; label: string }
  | { type: 'compensation'; il: Compensation; label: string }
  | { type: 'manuel'; label: string }
  | { type: 'conseille'; label: string };

export interface Synthese {
  texte: string;
  grave: boolean;
  action?: ActionReglage;
}

/** Intentions proposées, une seule à la fois ; null = réglage équilibré. */
export const CHOIX_INTENTION: { id: Intention | null; nom: string }[] = [
  { id: null, nom: 'Équilibré' },
  { id: 'fondFlou', nom: 'Fond flou' },
  { id: 'toutNet', nom: 'Tout net' },
  { id: 'figer', nom: 'Figer' },
  { id: 'file', nom: 'Filé' },
  { id: 'ombres', nom: 'Ombres' },
  { id: 'silhouette', nom: 'Silhouette' },
];

/** La nuit : « Fond flou », « Figer », « Ombres » et « Silhouette » laissent la place aux effets de lumière. */
export const CHOIX_NUIT: { id: Intention | null; nom: string }[] = [
  { id: null, nom: 'Équilibré' },
  { id: 'neons', nom: 'Néons' },
  { id: 'toutNet', nom: 'Tout net' },
  { id: 'file', nom: 'Filé' },
  { id: 'trainees', nom: 'Traînées' },
  { id: 'mouvement', nom: 'Mouvement' },
  { id: 'portrait', nom: 'Portrait' },
];

const ASTUCES_NUIT: Partial<Record<Intention, string>> = {
  neons: 'Cherchez les reflets : sol mouillé, vitres, carrosseries.',
  toutNet: 'Trépied et heure bleue : le ciel garde encore du détail.',
  file: 'Suivez un vélo ou une voiture : les néons deviennent des traits.',
  trainees: 'Ouvrez juste avant le passage des voitures, fermez après.',
  mouvement: 'Une personne immobile, nette parmi des passants flous.',
  portrait: 'Visage à moins d’un mètre de l’enseigne, tourné vers elle.',
};

const ASTUCES: Partial<Record<Intention, string>> = {
  fondFlou: 'Approchez-vous du sujet et éloignez-le du fond : le flou augmente.',
  toutNet: 'Faites le point au premier tiers de la scène, pas à l’infini.',
  figer: 'Déclenchez au sommet du geste : le mouvement y ralentit.',
  file: 'Suivez le sujet et déclenchez sans arrêter votre geste.',
  ombres: 'Gardez le ciel hors du cadre : il écrase les ombres.',
  silhouette: 'Cachez le soleil derrière le sujet, sur un fond dégagé.',
};

export function astuce(i: Intention | undefined, nuit = false): string {
  if (nuit) return (i && ASTUCES_NUIT[i]) ?? 'Placez le sujet près d’une vitrine ou d’une enseigne : elle l’éclaire.';
  return (i && ASTUCES[i]) ?? 'Gardez la lumière dans votre dos ou sur le côté du sujet.';
}

const RESUMES: Partial<Record<Intention, string>> = {
  toutNet: 'Premier plan et fond nets.',
  figer: 'La vitesse la plus rapide possible.',
  file: 'Vitesse lente : le mouvement laisse une traînée.',
  ombres: 'Le film reçoit un peu plus de lumière.',
  silhouette: 'Exposé pour le ciel : le sujet sera noir.',
  neons: 'Couleurs des enseignes gardées, ciel bien noir.',
  portrait: 'Visage net, lumières du fond en ronds.',
  mouvement: 'Le décor reste net, ce qui bouge devient flou.',
  trainees: 'Les phares laissent des lignes de lumière.',
};

export interface Contexte {
  film: Film;
  mainLevee: boolean;
  /** vues déjà notées : on ne propose plus de pousser la pellicule en cours de route */
  nbVues: number;
  fiable: boolean;
  intention?: Intention;
  /** sous-exposition prévue du sujet au centre, lue dans la photo */
  sujetIL?: number;
  nuit?: boolean;
}

export function synthese(r: Resultat, c: Contexte): Synthese {
  const code = (x: string) => r.avertissements.some((a) => a.code === x);
  const nd = (x: string) => `filtre ${r.avertissements.find((a) => a.code === x)!.message.match(/ND\d+/)![0]}`;
  const ouvertures = [...OBJECTIF.ouvertures].sort((a, b) => a.av - b.av);
  const couple = r.couple;
  const conseille: ActionReglage | undefined = r.impose ? { type: 'conseille', label: 'Conseillé' } : undefined;

  if (couple.etat === 'tropRapide') {
    const o = ouvertures.find((x) => couplePourOuverture(x, r.evCible, c.film).etat !== 'tropRapide');
    return {
      grave: true,
      texte: `Trop de lumière pour ${couple.ouverture.label} : filtre ND${couple.nd} nécessaire.`,
      action: o && { type: 'ouverture', n: o.n, label: `Fermer à ${o.label}` },
    };
  }
  if (c.intention === 'trainees' && c.mainLevee) {
    return { grave: true, texte: 'Traînées de lumière : appareil sur trépied obligatoire.', action: { type: 'trepied', label: 'Trépied' } };
  }
  if (code('traineesTropClair')) return { grave: true, texte: `Trop de lumière pour de longues traînées : ${nd('traineesTropClair')} ou nuit plus noire.`, action: conseille };
  if (code('mouvementTropClair')) return { grave: true, texte: `Trop de lumière pour un flou de mouvement : ${nd('mouvementTropClair')}.`, action: conseille };
  if (code('bouge') && c.intention === 'mouvement' && !r.impose) {
    return { grave: true, texte: 'Trop sombre pour ce flou à main levée.', action: { type: 'trepied', label: 'Trépied' } };
  }
  if (code('bouge')) {
    const o = ouvertures
      .filter((x) => x.av < couple.ouverture.av)
      .reverse()
      .find((x) => {
        const k = couplePourOuverture(x, r.evCible, c.film);
        return k.etat === 'ok' && k.tv >= tvMainLevee(OBJECTIF.focale);
      });
    if (o) return { grave: true, texte: 'Risque de bougé à main levée.', action: { type: 'ouverture', n: o.n, label: `Ouvrir à ${o.label}` } };
    const sup = isoSuperieur(c.film, r.isoEff);
    if (sup && (c.film.plage || !c.nbVues)) {
      return {
        grave: true,
        texte: `Risque de bougé. ISO ${sup.iso} ${sup.pousse ? 'demande un développement poussé.' : 'se développe normalement.'}`,
        action: { type: 'iso', iso: sup.iso, label: `ISO ${sup.iso}` },
      };
    }
    return { grave: true, texte: 'Risque de bougé à main levée.', action: { type: 'trepied', label: 'Trépied' } };
  }
  const auto = r.mode === 'A';
  if (couple.etat === 'poseB' && couple.pose) {
    const { mesuree, corrigee } = couple.pose;
    if (auto) return { grave: true, texte: `Trop sombre pour le mode A : il faut une pose B de ${formatDuree(corrigee ?? mesuree)}.`, action: { type: 'manuel', label: 'Manuel' } };
    const texte = code('poseMax')
      ? `Pose trop longue pour ce film (${c.film.poseMax} s au maximum) : ouvrez davantage.`
      : corrigee === null
        ? `Pose B d’environ ${formatDuree(mesuree)} : essayez aussi le double et le quadruple.`
        : `Pose B de ${formatDuree(corrigee)}, avec un déclencheur souple.`;
    return { grave: c.intention !== 'trainees' || code('poseMax'), texte, action: conseille };
  }
  if (code('uneSeconde') && auto) return { grave: true, texte: 'À 1 s, ce film demande le double : posez 2 s en B.', action: { type: 'manuel', label: 'Manuel' } };
  if (code('uneSeconde')) return { grave: true, texte: 'À 1 s, ce film demande le double : posez 2 s en mode B.', action: conseille };
  if (code('ouvertureLimite')) return { grave: true, texte: 'Exposition hors de portée de l’objectif.', action: conseille };
  if (code('fileTropClair')) return { grave: true, texte: 'Trop de lumière pour un filé : un filtre ND est nécessaire.', action: conseille };
  if (code('figer')) return { grave: true, texte: 'Trop peu de lumière pour figer un mouvement rapide.', action: conseille };
  if (code('diapoContraste')) return { grave: true, texte: 'Scène très contrastée pour une diapo : doublez la vue à ±1/2 IL.', action: conseille };
  if (!c.fiable) return { grave: true, texte: 'Mesure peu fiable (HDR, mode nuit) : vérifiez avec le FG-20.', action: conseille };
  const aCompenser = compensationSujet(c.sujetIL, c.film.type === 'diapo') - (c.intention === 'ombres' ? 1 : 0);
  if (aCompenser > 0 && !c.nuit && !r.biais.compensation && c.intention !== 'silhouette') {
    return {
      grave: false,
      texte: 'Sujet plus sombre que le fond : il manquerait de lumière.',
      action: { type: 'compensation', il: aCompenser as Compensation, label: `Compenser +${aCompenser}` },
    };
  }
  const reste = code('ecart') ? ` Écart de ${formatIL(couple.ecartIL)} IL, dû aux crans du boîtier.` : '';
  if (c.intention === 'mouvement' && c.mainLevee && !r.impose) {
    return { grave: false, texte: `Calez-vous contre un mur : le décor doit rester net.${reste}`, action: { type: 'trepied', label: 'Trépied' } };
  }
  if (r.impose) return { grave: false, texte: `Même exposition, réglée à la main.${reste}`, action: conseille };
  const base =
    c.intention === 'fondFlou'
      ? couple.ouverture.n <= 2.8
        ? 'Le sujet se détache sur un fond flou.'
        : 'Flou limité : le FG-20 est déjà à sa vitesse maximale.'
      : c.intention === 'neons' && c.film.halos
        ? 'Halos rouges autour des néons, ciel bien noir.'
        : ((c.intention && RESUMES[c.intention]) ?? 'Bon compromis entre netteté et vitesse.');
  return { grave: false, texte: base + reste };
}
