// Compensation d'exposition du FG-20 en mode A : bague ISO ou bouton +2 IL.
import { ISO_MAX } from './camera';
import { cranProche } from './iso';

export type Compensation = 0 | 1 | 2;
/** B : l'obturateur reste ouvert tant qu'on appuie. */
export type Mode = 'A' | 'M' | 'B';

/** Bague ISO du FG-20 : 25 à 3200. */
const BAGUE_MIN = 25;

export type Geste =
  | { type: 'aucun' }
  | { type: 'bague'; iso: number }
  | { type: 'bouton' }
  | { type: 'bagueEtBouton'; iso: number }
  | { type: 'manuel' };

/**
 * Que faire sur le boîtier pour corriger de `il` crans entiers, bague réglée sur `iso`.
 * Le bouton ajoute 2 IL tant qu'il est maintenu ; diviser l'ISO par deux ajoute 1 IL.
 */
export function gesteCompensation(il: number, iso: number): Geste {
  if (!il) return { type: 'aucun' };
  if (il === 2) return { type: 'bouton' };
  const reste = il > 2 ? il - 2 : il;
  const cible = iso / Math.pow(2, reste);
  if (cible < BAGUE_MIN * 0.95 || cible > ISO_MAX * 1.05) return { type: 'manuel' };
  return { type: il > 2 ? 'bagueEtBouton' : 'bague', iso: cranProche(cible) };
}

/** `cause` : résultat souhaité qui impose la correction, quand elle n'a pas été choisie dans « Compensation ». */
export function texteGeste(g: Geste, iso: number, cause?: string): string {
  const t = texte(g, iso);
  return t && cause ? `${cause} : ${t[0].toLowerCase()}${t.slice(1)}` : t;
}

function texte(g: Geste, iso: number): string {
  switch (g.type) {
    case 'aucun':
      return '';
    case 'bague':
      return `Tournez la bague ISO sur ${g.iso} pour cette vue, puis revenez à ${iso}.`;
    case 'bouton':
      return 'Maintenez le bouton de compensation (+2 IL) enfoncé en déclenchant.';
    case 'bagueEtBouton':
      return `Bague ISO sur ${g.iso} et bouton de compensation maintenu, puis revenez à ${iso}.`;
    case 'manuel':
      return 'La bague ISO ne va pas assez loin : passez en manuel pour cette vue.';
  }
}

/** Compensation à proposer quand le sujet, au centre, est plus sombre que la mesure (contre-jour). */
export function compensationSujet(sujetIL: number | undefined, diapo: boolean): Compensation {
  if (!sujetIL || sujetIL < 0.7) return 0;
  // une diapo brûle vite : jamais plus d'un cran
  return sujetIL >= 1.5 && !diapo ? 2 : 1;
}
