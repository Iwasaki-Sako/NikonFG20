// Réglage manuel de la molette ASA et retour par rapport à la sensibilité du film.
import { ISO_MAX, ISO_MIN } from './camera';
import { developpement, renduPlage, type Film } from './films';

/** Échelle normalisée par tiers d'IL, sur la plage du FG-20. */
const ECHELLE = [
  12, 16, 20, 25, 32, 40, 50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200,
];

export function borneIso(iso: number): number {
  return Math.min(ISO_MAX, Math.max(ISO_MIN, iso));
}

/** Repère de la bague le plus proche. */
export function cranProche(iso: number): number {
  return ECHELLE.reduce((m, v) => (Math.abs(Math.log2(v / iso)) < Math.abs(Math.log2(m / iso)) ? v : m));
}

/** Valeurs proposées : l'échelle, plus la sensibilité du film si elle n'y figure pas. */
export function isosPour(film: Film): number[] {
  return [...new Set([...ECHELLE, borneIso(film.iso)])].sort((a, b) => a - b);
}

/** Écart en IL : positif = ISO plus haut que le film (sous-exposition), négatif = surexposition. */
export function ecartIso(film: Film, iso: number): number {
  return Math.log2(iso / film.iso);
}

export interface AvisIso {
  niveau: 'ok' | 'info' | 'warn';
  message: string;
}

/** Un tiers d'IL nominal (500/400, 160/125…) avec la marge des arrondis normalisés. */
const UN_TIERS = 0.4;

function enIL(x: number): string {
  const tiers = Math.max(1, Math.round(Math.abs(x) * 3));
  const entier = Math.floor(tiers / 3);
  const reste = tiers % 3;
  return [entier || '', reste ? `${reste}/3` : ''].filter(Boolean).join(' ') + ' IL';
}

export function avisIso(film: Film, iso: number): AvisIso {
  if (film.plage) {
    const { min, max } = film.plage;
    if (iso >= min && iso <= max) {
      return { niveau: 'ok', message: `ISO ${iso} : rendu ${renduPlage(film, iso)}. Développement C-41 normal. Gardez le même ISO sur toute la pellicule pour un rendu homogène.` };
    }
    return {
      niveau: 'warn',
      message: `Hors de la plage prévue par Lomography (ISO ${min} à ${max}) : ${iso > max ? 'photos trop sombres, ombres bouchées' : 'hautes lumières brûlées'}. Point de départ conseillé : ISO ${film.iso}.`,
    };
  }
  const e = ecartIso(film, iso);
  const il = enIL(e);
  const conseil = `Conseillé : ISO ${borneIso(film.iso)}.`;
  if (Math.abs(e) < 0.05) {
    return { niveau: 'ok', message: `ISO ${iso} : c’est la sensibilité de la pellicule, le réglage conseillé.` };
  }
  if (e > 0) {
    if (e <= UN_TIERS) {
      return {
        niveau: 'info',
        message:
          film.type === 'diapo'
            ? `Sous-exposition de ${il} : couleurs un peu plus denses, ombres plus fermées. ${conseil}`
            : `Sous-exposition de ${il} : sans gravité, un peu moins de détail dans les ombres. ${conseil}`,
      };
    }
    const dev = developpement(film, iso);
    if (dev.type === 'normal') {
      return {
        niveau: 'info',
        message: `Sous-exposition de ${il}, acceptée par ce film en développement normal : ombres un peu moins détaillées. ${conseil}`,
      };
    }
    if (dev.type === 'pousse') {
      const n = dev.crans;
      return {
        niveau: 'warn',
        message: `Sous-exposition de ${il}. Demandez au labo un développement poussé (push +${n}) et gardez ISO ${iso} sur toute la pellicule : grain et contraste augmentent${n >= 3 ? ', ombres presque noires : à réserver au dépannage' : ''}. Sans cela, photos trop sombres. ${conseil}`,
      };
    }
    return {
      niveau: 'warn',
      message: `Déconseillé : sous-exposition de ${il}, au-delà de ce que ce film supporte, même poussé. ${conseil}`,
    };
  }
  if (film.type === 'diapo') {
    return {
      niveau: 'warn',
      message: `${e >= -UN_TIERS ? 'Risqué' : 'Déconseillé'} : surexposition de ${il}, la diapo perd vite ses hautes lumières, sans rattrapage possible. ${conseil}`,
    };
  }
  if (e >= -1.05) {
    return {
      niveau: 'info',
      message: `Surexposition de ${il} : bien tolérée par ce négatif, ombres plus détaillées. Développement normal. ${conseil}`,
    };
  }
  return {
    niveau: 'warn',
    message: `${e >= -2.05 ? 'Surexposition forte' : 'Déconseillé : surexposition'} de ${il} : hautes lumières très denses et contraste réduit. ${conseil}`,
  };
}
