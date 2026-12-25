import { flushSync } from 'react-dom';

const DUREE = 300;
let terminer: (() => void) | null = null;

/**
 * Change d'écran en glissant. avance > 0 : le nouvel écran arrive par la droite ; < 0 : par la gauche ; 0 : sans effet.
 * L'ancien écran, déjà retiré par React, est gardé à l'image le temps du mouvement.
 */
export function glisser(avance: number, changer: () => void) {
  terminer?.();
  const avant = document.querySelector<HTMLElement>('main.screen');
  if (!avance || !avant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return changer();
  const y = window.scrollY;
  flushSync(changer);
  const apres = document.querySelector<HTMLElement>('main.screen');
  if (!apres || apres === avant) return;

  const sortie = document.createElement('div');
  sortie.className = 'sortie';
  sortie.setAttribute('aria-hidden', 'true');
  avant.inert = true;
  sortie.append(avant);
  document.body.append(sortie);
  sortie.scrollTop = y;

  const cote = avance > 0 ? 100 : -100;
  const reglage = { duration: DUREE, easing: 'cubic-bezier(.25, .8, .3, 1)' };
  const mouvements = [
    sortie.animate([{ transform: 'none' }, { transform: `translateX(${-cote}vw)` }], { ...reglage, fill: 'forwards' }),
    apres.animate([{ transform: `translateX(${cote}vw)` }, { transform: 'none' }], reglage),
  ];
  const fin = () => {
    if (terminer === fin) terminer = null;
    sortie.remove();
    mouvements.forEach((m) => m.cancel());
  };
  terminer = fin;
  mouvements[0].onfinish = fin;
}
