// Scènes de nuit : repères de lumière (tables ANSI PH2.7) et détection dans la photo.
import type { Intention } from './exposure';
import type { Lumiere } from './presets';

/** Situations proposées sous « Nuit et lumière », dans l'ordre de l'écran. */
export const SITUATIONS_NUIT: Intention[] = ['ruelle', 'neonGros', 'portrait', 'vitrine', 'reflets', 'mouvement', 'trainees'];
/** 'neons' : choix des premières versions */
export const deNuit = (i?: Intention | null): boolean => !!i && (i === 'neons' || SITUATIONS_NUIT.includes(i));
/** Effets proposés sous « Lightpainting », dans l'ordre de l'écran. */
export const EFFETS_LUMIERE: Intention[] = ['lightpainting', 'lpPhares', 'lpEcriture', 'lpCercle', 'lpDecor', 'lpManege', 'lpDanse'];
export const deLightpainting = (i?: Intention | null): boolean => !!i && EFFETS_LUMIERE.includes(i);
/** La lumière vient d'une lampe tenue par le photographe. */
export const aLaLampe = (i?: Intention | null): boolean => i === 'lightpainting' || i === 'lpEcriture' || i === 'lpCercle' || i === 'lpDecor';
/** Se fait en mode B, obturateur ouvert à la main. */
export const poseVoulue = (i?: Intention | null): boolean => i === 'trainees' || (deLightpainting(i) && i !== 'lpDanse');
export const trepiedVoulu = (i?: Intention | null): boolean => poseVoulue(i) || i === 'mouvement';

/** Exposition qui garde la couleur des enseignes sans perdre la rue : néons 9 à 10 IL, rues éclairées 7 à 8. */
const IL_NEONS = 8;

/** Correction (0 à −`max` IL) pour que les néons ne soient pas délavés quand la mesure suit la rue sombre. */
export function correctionNeons(evScene: number, max = 2): number {
  return -Math.min(max, Math.max(0, Math.round(IL_NEONS - evScene))) || 0;
}

export const LUMIERES_NUIT: Lumiere[] = ['neons', 'rueVive', 'rue'];

export interface IndicesNuit {
  /** lumière lue dans la photo, IL à ISO 100 */
  ev: number;
  /** heure de prise de vue, 0 à 23 */
  heure: number;
  /** % de l'image très au-dessus / très au-dessous de la mesure */
  hautes: number;
  ombres: number;
}

/** Il fait sombre, il est tard, et l'image mêle lumières vives et noirs profonds. */
export function estNuit({ ev, heure, hautes, ombres }: IndicesNuit): boolean {
  return ev < 9 && (heure >= 17 || heure < 8) && hautes >= 0.3 && ombres >= 5;
}
