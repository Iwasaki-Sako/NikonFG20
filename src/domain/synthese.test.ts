import { describe, expect, it } from 'vitest';
import { calculer, type Impose, type Intention } from './exposure';
import { FILMS } from './films';
import { PRESETS_IL } from './presets';
import { CHOIX_INTENTION, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
function s(id: string, ev: number, o: { iso?: number; main?: boolean; nb?: number; i?: Intention; impose?: Impose } = {}) {
  const f = film(id);
  const r = calculer({
    evScene: ev, film: f, push: Math.log2((o.iso ?? f.iso) / f.iso), intentions: o.i ? [o.i] : [], mainLevee: o.main ?? true, impose: o.impose,
  });
  return synthese(r, { film: f, mainLevee: o.main ?? true, nbVues: o.nb ?? 0, fiable: true, intention: o.i });
}

describe('synthèse sous les réglages', () => {
  it('scène facile : une phrase, pas d’alerte ni de bouton', () => {
    expect(s('hp5', 13)).toEqual({ grave: false, texte: 'Bon compromis entre netteté et vitesse.' });
  });
  it('ouverture trop grande : propose de fermer', () => {
    const x = s('hp5', 15, { impose: { type: 'ouverture', n: 2.8 } });
    expect(x.texte).toContain('ND');
    expect(x.action).toMatchObject({ type: 'ouverture', n: 11 });
  });
  it('bougé : ouvrir d’abord, puis ISO, puis trépied', () => {
    expect(s('hp5', 8, { impose: { type: 'ouverture', n: 8 } }).action?.type).toBe('ouverture');
    expect(s('hp5', 5).action).toMatchObject({ type: 'iso', iso: 800 });
    // très sombre : un cran d'ISO ne suffirait pas
    expect(s('hp5', 0).action?.type).toBe('trepied');
    // pellicule entamée : on ne pousse plus
    expect(s('hp5', 5, { nb: 3 }).action?.type).toBe('trepied');
    // Metropolis : l'ISO peut changer, jamais au-delà de 400
    expect(s('metropolis', 6, { nb: 3 }).action).toMatchObject({ type: 'iso', iso: 400 });
    expect(s('metropolis', 4, { iso: 400 }).action?.type).toBe('trepied');
  });
  it('suivre le bouton améliore toujours la situation', () => {
    const x = s('hp5', 8, { impose: { type: 'ouverture', n: 8 } });
    if (x.action?.type !== 'ouverture') throw new Error();
    expect(s('hp5', 8, { impose: { type: 'ouverture', n: x.action.n } }).grave).toBe(false);
  });
  it('toutes les combinaisons donnent un texte lisible', () => {
    for (const f of FILMS) for (const ev of [-2, ...Object.values(PRESETS_IL)]) for (const id of CHOIX_INTENTION.map((x) => x.id).filter((x) => x !== 'nuit')) for (const main of [true, false]) {
      const x = s(f.id, ev, { i: id ?? undefined, main });
      expect(x.texte, `${f.id} ${ev} ${id}`).not.toMatch(/undefined|NaN|null/);
      expect(x.texte.length).toBeLessThan(110);
    }
  });
});
