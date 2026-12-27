import { describe, expect, it } from 'vitest';
import { compensationSujet, gesteCompensation, texteGeste, type Compensation, type Mode } from './compensation';
import { calculer, type Intention } from './exposure';
import { FILMS } from './films';
import { analyserLuminance } from './metering';
import { PRESETS_IL } from './presets';
import { CHOIX_INTENTION, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const calc = (id: string, ev: number, o: { mode?: Mode; comp?: Compensation; i?: Intention; main?: boolean; push?: number } = {}) =>
  calculer({ evScene: ev, film: film(id), push: o.push ?? 0, intentions: o.i ? [o.i] : [], mainLevee: o.main ?? true, mode: o.mode ?? 'A', compensation: o.comp ?? 0 });

describe('gestes sur le boîtier', () => {
  it('+1 par la bague, +2 par le bouton, −2 par la bague (exemples de la notice)', () => {
    expect(gesteCompensation(0, 100)).toEqual({ type: 'aucun' });
    expect(gesteCompensation(1, 100)).toEqual({ type: 'bague', iso: 50 });
    expect(gesteCompensation(2, 100)).toEqual({ type: 'bouton' });
    expect(gesteCompensation(-1, 100)).toEqual({ type: 'bague', iso: 200 });
    expect(gesteCompensation(-2, 100)).toEqual({ type: 'bague', iso: 400 });
    expect(gesteCompensation(3, 400)).toEqual({ type: 'bagueEtBouton', iso: 200 });
  });
  it('ISO intermédiaires : repère réel de la bague', () => {
    expect(gesteCompensation(1, 125)).toEqual({ type: 'bague', iso: 64 });
    expect(gesteCompensation(1, 320)).toEqual({ type: 'bague', iso: 160 });
  });
  it('au-delà de la bague (25 à 3200) : manuel', () => {
    expect(gesteCompensation(1, 25).type).toBe('manuel');
    expect(gesteCompensation(1, 50)).toEqual({ type: 'bague', iso: 25 });
    expect(gesteCompensation(-2, 1600).type).toBe('manuel');
    expect(gesteCompensation(-2, 800)).toEqual({ type: 'bague', iso: 3200 });
    expect(texteGeste({ type: 'bague', iso: 200 }, 400, 'Ombres')).toMatch(/^Ombres\s: tournez la bague ISO sur 200/);
  });
});

describe('mode A', () => {
  it('sans compensation, le boîtier suit sa propre mesure', () => {
    const r = calc('hp5', 13);
    expect(r.geste.type).toBe('aucun');
    expect(r.biais.total).toBe(0);
    expect(r.evCible).toBeCloseTo(15, 6);
    // f/8 (6) + 1/500 (9)
    expect([r.couple.ouverture.n, r.couple.tv]).toEqual([8, 9]);
  });
  it('+1 et +2 ralentissent la vitesse d’un et deux crans à ouverture égale', () => {
    const tv = ([0, 1, 2] as const).map((comp) => calc('hp5', 13, { comp }).couple);
    expect(new Set(tv.map((c) => c.ouverture.n)).size).toBe(1);
    expect(tv.map((c) => c.tvIdeal - tv[0].tvIdeal)).toEqual([0, -1, -2]);
    expect(calc('hp5', 13, { comp: 1 }).geste).toEqual({ type: 'bague', iso: 200 });
    expect(calc('hp5', 13, { comp: 2 }).geste).toEqual({ type: 'bouton' });
  });
  it('l’ouverture ne change que si la vitesse devenait trop lente à main levée', () => {
    const c = (comp: Compensation, main = true) => {
      const k = calc('hp5', 10.6, { comp, main }).couple;
      return [k.ouverture.n, k.tv];
    };
    expect(c(0)).toEqual([8, 7]);
    expect(c(1)).toEqual([8, 6]);
    expect(c(2)[0]).toBeLessThan(8);
    expect(c(2)[1]).toBeGreaterThanOrEqual(6);
    expect(c(2, false)).toEqual([8, 5]);
  });
  it('pour chaque film : 0 sans geste, +1 par la bague, +2 par le bouton', () => {
    for (const f of FILMS) {
      expect(([0, 1, 2] as const).map((comp) => calc(f.id, 12, { comp }).geste.type), f.id).toEqual(['aucun', 'bague', 'bouton']);
      expect(calc(f.id, 12).conseils.join(' '), f.id).not.toContain('déjà inclus');
    }
  });
  it('« Ombres » et « Silhouette » se traduisent en geste', () => {
    expect(calc('hp5', 13, { i: 'ombres' }).geste).toEqual({ type: 'bague', iso: 200 });
    expect(calc('hp5', 13, { i: 'silhouette' }).geste).toEqual({ type: 'bague', iso: 1600 });
    // une silhouette ignore la compensation choisie
    expect(calc('hp5', 13, { i: 'silhouette', comp: 2 }).compensation).toBe(-2);
  });
  it('en manuel, la compensation est déjà dans le couple : aucun geste', () => {
    const a = calc('hp5', 13, { mode: 'M' });
    const b = calc('hp5', 13, { mode: 'M', comp: 1 });
    expect(b.evCible - a.evCible).toBeCloseTo(-1, 6);
    expect(b.geste.type).toBe('aucun');
    expect(b.compensation).toBe(1);
  });
  it('vitesse continue : aucun écart de cran annoncé', () => {
    for (let ev = 6; ev < 15; ev += 0.1) expect(calc('velvia50', ev).avertissements.some((x) => x.code === 'ecart')).toBe(false);
  });
});

describe('contre-jour', () => {
  const scene = (centre: number, bord: number) => {
    const lum = new Float32Array(80 * 60).fill(bord);
    for (let y = 0; y < 60; y++) for (let x = 0; x < 80; x++) if (Math.hypot(x + 0.5 - 40, y + 0.5 - 30) <= 15) lum[y * 80 + x] = centre;
    return analyserLuminance(lum, 80, 60).sujetIL;
  };
  it('lu dans la photo : sujet sombre au centre, fond clair', () => {
    expect(compensationSujet(scene(0.2, 0.2), false)).toBe(0);
    expect(compensationSujet(scene(0.4, 0.1), false)).toBe(0);
    expect(compensationSujet(scene(0.1, 0.35), false)).toBe(1);
    expect(compensationSujet(scene(0.05, 0.6), false)).toBe(2);
    expect(compensationSujet(scene(0.05, 0.6), true)).toBe(1);
    expect(compensationSujet(undefined, false)).toBe(0);
  });
  const s = (r: ReturnType<typeof calc>, sujetIL: number, intention?: Intention) =>
    synthese(r, { film: film('hp5'), mainLevee: true, nbVues: 0, fiable: true, intention, sujetIL });
  it('proposé une seule fois, jamais pour une silhouette', () => {
    expect(s(calc('hp5', 13), 1).action).toMatchObject({ type: 'compensation', il: 1 });
    expect(s(calc('hp5', 13), 2).action).toMatchObject({ type: 'compensation', il: 2 });
    expect(s(calc('hp5', 13, { comp: 1 }), 2).action).toBeUndefined();
    expect(s(calc('hp5', 13, { i: 'silhouette' }), 2, 'silhouette').action).toBeUndefined();
    // « Ombres » ajoute déjà un cran
    expect(s(calc('hp5', 13, { i: 'ombres' }), 2, 'ombres').action).toMatchObject({ il: 1 });
    expect(s(calc('hp5', 13, { i: 'ombres' }), 1, 'ombres').action).toBeUndefined();
  });
  it('trop sombre pour le mode A : passer en mode B', () => {
    expect(s(calc('hp5', -3, { main: false }), 0).action?.type).toBe('modeB');
  });
});

it('toutes les combinaisons donnent des textes lisibles', () => {
  for (const f of FILMS) for (const ev of [-2, ...Object.values(PRESETS_IL)]) for (const id of CHOIX_INTENTION.map((x) => x.id).filter((x) => x !== 'nuit')) for (const main of [true, false]) for (const mode of ['A', 'M'] as const) for (const comp of [0, 1, 2] as const) {
    const r = calc(f.id, ev, { i: id ?? undefined, main, mode, comp });
    const x = synthese(r, { film: f, mainLevee: main, nbVues: 0, fiable: true, intention: id ?? undefined, sujetIL: 1 });
    const t = [x.texte, texteGeste(r.geste, r.isoEff), ...r.conseils, ...r.avertissements.map((a) => a.message)].join(' ');
    expect(t, `${f.id} ${ev} ${id} ${mode} ${comp}`).not.toMatch(/undefined|NaN|null/);
    expect(x.texte.length).toBeLessThan(110);
  }
});
