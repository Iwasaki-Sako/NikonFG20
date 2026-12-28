// Filé (panning) : suivre un sujet à vitesse lente. Se fait de jour comme de nuit, avec des conseils différents.
import type { Intention } from './exposure';
import type { Lumiere } from './presets';
import { LUMIERES_NUIT } from './nuit';

/** Sujets proposés sous « Filé », dans l'ordre de l'écran ; le premier est le choix de départ. */
export const SUJETS_FILE: Intention[] = ['file', 'filePassant', 'fileRapide'];
export const deFile = (i?: Intention | null): boolean => !!i && SUJETS_FILE.includes(i);

/** Vitesse visée (tv) : 1/30 en ville, 1/15 pour un passant, 1/60 pour un sujet rapide. */
export const cibleFile = (i?: Intention | null): number => (i === 'filePassant' ? 4 : i === 'fileRapide' ? 6 : 5);
/** Recul conseillé au 50 mm, en mètres : le cadre fait 72 cm de large par mètre de recul. */
export const distanceFile = (i?: Intention | null): number => (i === 'filePassant' ? 5 : i === 'fileRapide' ? 12 : 8);

/** Sous IL 9, il faut ouvrir et chercher la lumière : ce sont les conseils de nuit qui servent. */
export const fileDeNuit = (ev: number, lumiere: Lumiere): boolean => LUMIERES_NUIT.includes(lumiere) || ev < 9;
