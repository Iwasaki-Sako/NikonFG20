// Une seule phrase et, si possible, un seul bouton sous les réglages.
import { compensationSujet, type Compensation } from './compensation';
import { couplePourOuverture, formatIL, formatPose, poseComptable, enReserve, isoSuffit, isoSuperieur, TV_CALE, type Intention, type Resultat } from './exposure';
import type { Film } from './films';
import { cibleFile, deFile } from './file';
import { OBJECTIF, ouverturesDe, tvMainLevee, type Objectif } from './lens';
import { aLaLampe, deLightpainting, deNuit, poseVoulue } from './nuit';
import { astuceToutNet, EFFETS, SITUATIONS, sujets } from './shooting';

export type ActionReglage =
  | { type: 'ouverture'; n: number; label: string }
  | { type: 'iso'; iso: number; label: string }
  | { type: 'trepied'; label: string }
  | { type: 'compensation'; il: Compensation; label: string }
  | { type: 'manuel'; label: string }
  | { type: 'modeB'; label: string }
  | { type: 'conseille'; label: string };

export interface Synthese {
  texte: string;
  grave: boolean;
  action?: ActionReglage;
}

/** Résultats proposés, un seul à la fois ; null = réglage équilibré. « Nuit et lumière » ouvre ses situations. */
export const CHOIX_INTENTION: { id: Intention | null | 'nuit'; nom: string }[] = [
  { id: null, nom: 'Équilibré' },
  { id: 'fondFlou', nom: 'Fond flou' },
  { id: 'toutNet', nom: 'Tout net' },
  { id: 'figer', nom: 'Figer' },
  { id: 'file', nom: 'Filé' },
  { id: 'ombres', nom: 'Ombres' },
  { id: 'silhouette', nom: 'Silhouette' },
  { id: 'nuit', nom: 'Nuit et lumière' },
  { id: 'lightpainting', nom: 'Lightpainting' },
];

const ASTUCES: Partial<Record<Intention, string>> = {
  fondFlou: 'Approchez-vous du sujet et éloignez-le du fond : le flou augmente.',
  figer: 'Déclenchez au sommet du geste : le mouvement y ralentit.',
  ombres: 'Gardez le ciel hors du cadre : il écrase les ombres.',
  silhouette: 'Cachez le soleil derrière le sujet, sur un fond dégagé.',
};

/** `sombre` : très peu de lumière dans la scène */
export function astuce(i: Intention | undefined, sombre = false, obj: Objectif = OBJECTIF): string {
  if (deNuit(i)) return SITUATIONS.find((x) => x.id === i)?.comment ?? 'Cherchez les reflets : sol mouillé, vitres, carrosseries.';
  if (deLightpainting(i)) return EFFETS.find((x) => x.id === i)!.comment;
  if (deFile(i)) return sujets(obj).find((x) => x.id === i)!.comment;
  if (obj.focale < 35 && i === 'fondFlou') return 'Sujet à 50 cm environ, fond loin derrière : de plus loin, tout reste net.';
  if (i === 'toutNet') return astuceToutNet(obj);
  if (i && ASTUCES[i]) return ASTUCES[i];
  return sombre ? 'Rapprochez le sujet d’une lampe ou d’une fenêtre : elle fera toute la photo.' : 'Gardez la lumière dans votre dos ou sur le côté du sujet.';
}

const RESUMES: Partial<Record<Intention, string>> = {
  toutNet: 'Premier plan et fond nets.',
  figer: 'La vitesse la plus rapide possible.',
  ombres: 'Le film reçoit un peu plus de lumière.',
  silhouette: 'Exposé pour le ciel : le sujet sera noir.',
  neons: 'Couleurs des enseignes gardées, ciel bien noir.',
  reflets: 'Couleurs des enseignes gardées, ciel bien noir.',
  vitrine: 'Vitrine bien exposée : le sujet sera noir.',
  neonGros: 'Le tube garde sa couleur, le fond reste noir.',
  lpDanse: 'Bougez l’appareil d’un seul geste pendant la pose.',
  ruelle: 'Ambiance de la rue gardée, sans bougé.',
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
}

export function synthese(r: Resultat, c: Contexte): Synthese {
  const code = (x: string) => r.avertissements.some((a) => a.code === x);
  const nd = (x: string) => `filtre ${r.avertissements.find((a) => a.code === x)!.message.match(/ND\d+/)![0]}`;
  const obj = r.objectif;
  const ouvertures = ouverturesDe(obj);
  const couple = r.couple;
  const enB = r.mode === 'B';
  const versB: ActionReglage = { type: 'modeB', label: 'Mode B' };
  const conseille: ActionReglage | undefined = r.impose ? { type: 'conseille', label: 'Conseillé' } : undefined;

  if (couple.etat === 'tropRapide') {
    const o = ouvertures.find((x) => couplePourOuverture(x, r.evCible, c.film).etat !== 'tropRapide');
    return {
      grave: true,
      texte: `Trop de lumière pour ${couple.ouverture.label} : filtre ND${couple.nd} nécessaire.`,
      action: o && { type: 'ouverture', n: o.n, label: `Fermer à ${o.label}` },
    };
  }
  if (c.mainLevee && ((enB && !deFile(c.intention)) || poseVoulue(c.intention))) {
    return { grave: true, texte: 'Pose longue : trépied obligatoire.', action: { type: 'trepied', label: 'Trépied' } };
  }
  if (deFile(c.intention)) {
    if (enB) return { grave: true, texte: 'Un filé ne se fait pas en mode B.', action: { type: 'manuel', label: 'Manuel' } };
    if (code('fileTropRapide')) return { grave: true, texte: 'Trop rapide pour un filé : le fond restera net.', action: conseille };
    if (code('fileTropClair')) return { grave: true, texte: `Trop de lumière pour un filé : ${nd('fileTropClair')}, ombre ou fin de journée.`, action: conseille };
    if (code('fileTropSombre')) return { grave: true, texte: 'Trop sombre pour un filé : cherchez une rue mieux éclairée.', action: conseille };
  }
  if (c.intention === 'lpDanse') {
    if (code('danseTropClair')) return { grave: true, texte: `Trop de lumière pour cet effet : ${nd('danseTropClair')} ou nuit plus noire.`, action: conseille };
    if (couple.etat === 'poseB') return { grave: true, texte: 'Trop sombre pour cet effet : cadrez des lumières plus vives.', action: conseille };
  }
  if (!enB && deLightpainting(c.intention) && poseVoulue(c.intention)) return { grave: true, texte: 'Cet effet se fait en mode B.', action: versB };
  if (aLaLampe(c.intention)) {
    if (code('peintTropClair')) return { grave: true, texte: 'Trop de lumière ici : cherchez un endroit plus sombre.', action: conseille };
    const fond = couple.ecartIL <= -3 ? 'Décor noir : seule votre lumière apparaîtra.' : 'Le décor restera visible, un peu sombre.';
    return { grave: false, texte: `${fond} De 5 à 15 s selon votre geste.`, action: conseille };
  }
  if (code('poseTropClair')) return { grave: true, texte: 'Trop de lumière pour le mode B.', action: { type: 'manuel', label: 'Manuel' } };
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
        return k.etat === 'ok' && k.tv >= tvMainLevee(obj.focale);
      });
    if (o) return { grave: true, texte: 'Risque de bougé à main levée.', action: { type: 'ouverture', n: o.n, label: `Ouvrir à ${o.label}` } };
    const sup = isoSuperieur(c.film, r.isoEff);
    const suffit = !!sup && isoSuffit(c.film, r.isoEff, r.evCible, obj);
    const cale = couple.tv >= TV_CALE;
    const calez = { grave: true, texte: 'Au 1/30, calez-vous contre un mur et déclenchez en fin d’expiration.', action: { type: 'trepied', label: 'Trépied' } as const };
    // l'ISO de la boîte, en secours : même développement, donc possible à tout moment
    if (sup && enReserve(c.film, r.isoEff)) {
      if (cale) return calez;
      if (suffit) return { grave: true, texte: `Trop lent à ISO ${r.isoEff} : passez à ${sup.iso}, même développement.`, action: { type: 'iso', iso: sup.iso, label: `ISO ${sup.iso}` } };
      return { grave: true, texte: `Trop sombre, même à ISO ${sup.iso} : trépied.`, action: { type: 'trepied', label: 'Trépied' } };
    }
    if (c.film.isoConseille && cale) return calez;
    if (sup && suffit && (c.film.plage || !c.nbVues)) {
      return {
        grave: true,
        texte: `Risque de bougé. ISO ${sup.iso} ${sup.pousse ? 'demande un développement poussé.' : 'se développe normalement.'}`,
        action: { type: 'iso', iso: sup.iso, label: `ISO ${sup.iso}` },
      };
    }
    return cale ? calez : { grave: true, texte: 'Risque de bougé à main levée.', action: { type: 'trepied', label: 'Trépied' } };
  }
  if (couple.etat === 'poseB' && couple.pose) {
    const { mesuree, corrigee } = couple.pose;
    if (!enB) return { grave: true, texte: `Il faut poser ${formatPose(corrigee ?? mesuree)} : passez en mode B.`, action: versB };
    const texte = code('poseMax')
      ? `Pose trop longue pour ce film (${c.film.poseMax} s au maximum) : ouvrez davantage.`
      : corrigee === null
        ? `Posez environ ${formatPose(mesuree)}, puis essayez le double et le quadruple.`
        : `Posez ${formatPose(corrigee)} au déclencheur souple, ${poseComptable(corrigee) <= 30 ? 'en comptant à voix haute' : 'montre en main'}.`;
    return { grave: code('poseMax'), texte, action: conseille };
  }
  if (code('uneSeconde')) return { grave: true, texte: 'À 1 s, ce film demande le double : posez 2 s en mode B.', action: versB };
  if (code('ouvertureLimite')) return { grave: true, texte: 'Exposition hors de portée de l’objectif.', action: conseille };
  if (code('figer')) return { grave: true, texte: 'Trop peu de lumière pour figer un mouvement rapide.', action: conseille };
  if (code('diapoContraste')) return { grave: true, texte: 'Scène très contrastée pour une diapo : doublez la vue à ±1/2 IL.', action: conseille };
  if (!c.fiable) return { grave: true, texte: 'Mesure peu fiable (HDR, mode nuit) : vérifiez avec le FG-20.', action: conseille };
  const aCompenser = compensationSujet(c.sujetIL, c.film.type === 'diapo') - (c.intention === 'ombres' ? 1 : 0);
  if (aCompenser > 0 && !deNuit(c.intention) && !r.biais.compensation && c.intention !== 'silhouette') {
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
  if (deFile(c.intention)) {
    const ecart = couple.tv - cibleFile(c.intention);
    const v = `1/${couple.tv === 4 ? 15 : couple.tv === 5 ? 30 : couple.tv === 6 ? 60 : 125}`;
    const texte = ecart > 0 ? `À ${v}, le fond filera un peu moins.` : ecart < 0 ? `${v} est lent : suivez le sujet très régulièrement.` : 'Suivez le sujet et déclenchez sans arrêter votre geste.';
    return { grave: false, texte: texte + reste };
  }
  // l'ISO de secours ne sert plus : retour au réglage conseillé
  const ideal = c.film.isoConseille;
  if (ideal && deNuit(c.intention) && r.isoEff === c.film.iso) {
    const k = couplePourOuverture(ouvertures[0], r.evCible + Math.log2(ideal / r.isoEff), c.film);
    if (!c.mainLevee || k.tv >= tvMainLevee(obj.focale)) {
      return { grave: false, texte: `Assez de lumière pour ISO ${ideal} : noirs plus profonds.`, action: { type: 'iso', iso: ideal, label: `ISO ${ideal}` } };
    }
  }
  const surTrepied = !c.mainLevee && (!c.intention || c.intention === 'ruelle') && couple.ouverture.n >= 5.6 && couple.tv < tvMainLevee(obj.focale);
  const base = surTrepied
    ? 'Netteté maximale d’un bord à l’autre, grâce au trépied.'
    :
    c.intention === 'fondFlou'
      ? couple.ouverture.n <= 2.8
        ? obj.focale < 35
          ? 'Fond flou seulement de près : approchez-vous.'
          : 'Le sujet se détache sur un fond flou.'
        : 'Flou limité : le FG-20 est déjà à sa vitesse maximale.'
      : c.intention === 'portrait' && obj.focale < 35
        ? 'Visage net, avec l’ambiance de la rue autour.'
      : (c.intention === 'neons' || c.intention === 'neonGros' || c.intention === 'reflets') && c.film.halos
        ? 'Halos rouges autour des néons, ciel bien noir.'
        : ((c.intention && RESUMES[c.intention]) ?? 'Bon compromis entre netteté et vitesse.');
  return { grave: false, texte: base + reste };
}
