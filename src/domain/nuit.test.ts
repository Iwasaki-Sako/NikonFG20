import { describe, expect, it } from 'vitest';
import type { Mode } from './compensation';
import { calculer, formatVitesse, type Intention } from './exposure';
import { FILMS } from './films';
import { avisIso } from './iso';
import { correctionNeons, estNuit } from './nuit';
import { departIdee, IDEES, preparation, surPlace } from './shooting';
import { PRESETS_IL } from './presets';
import { astuce, CHOIX_NUIT, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const calc = (id: string, ev: number, i: Intention, o: { main?: boolean; mode?: Mode } = {}) =>
  calculer({ evScene: ev, film: film(id), push: 0, intentions: [i], mainLevee: o.main ?? true, mode: o.mode ?? 'M', nuit: true });
const s = (r: ReturnType<typeof calc>, id: string, i: Intention, main = true) =>
  synthese(r, { film: film(id), mainLevee: main, nbVues: 0, fiable: true, intention: i, nuit: true });

describe('néons', () => {
  it('enseigne à 9 IL, film 400 : 1/60 net à main levée, exposition équivalente à f/4 · 1/125', () => {
    const r = calc('hp5', PRESETS_IL.neons, 'neons', { mode: 'A' });
    expect(r.evCible).toBeCloseTo(11, 6);
    expect([r.couple.ouverture.n, r.couple.tv]).toEqual([5.6, 6]);
    expect(r.equivalences.some((c) => c.ouverture.n === 4 && c.vitesse?.label === '1/125')).toBe(true);
  });
  it('plus la rue est sombre, plus on retient l’exposition, 2 IL au maximum', () => {
    expect([10, 9, 8, 7, 6, 5, 2].map((il) => correctionNeons(il))).toEqual([0, 0, 0, -1, -2, -2, -2]);
    expect(calc('hp5', 7, 'neons', { mode: 'A' }).geste).toEqual({ type: 'bague', iso: 800 });
    // un négatif sous-exposé devient boueux : un cran au maximum ; la 800T, jamais
    expect(calc('hp5', 5, 'neons', { mode: 'A' }).geste).toEqual({ type: 'bague', iso: 800 });
    expect(calc('velvia50', 5, 'neons', { mode: 'A' }).geste).toEqual({ type: 'bague', iso: 200 });
    expect(calc('cinestill800t', 5, 'neons', { mode: 'A' }).geste.type).toBe('aucun');
    expect(calc('hp5', 9, 'neons', { mode: 'A' }).geste.type).toBe('aucun');
  });
  it('trépied : ouverture plus fermée, vitesse plus lente', () => {
    const r = calc('hp5', 8, 'neons', { main: false });
    expect(r.couple.ouverture.n).toBe(8);
    expect(r.couple.etat).toBe('ok');
  });
});

describe('mouvement', () => {
  it('1/15 à main levée, 1/4 sur trépied, sans alerte de bougé', () => {
    const a = calc('hp5', 7, 'mouvement', { mode: 'A' });
    expect(a.couple.tv).toBe(4);
    expect(s(a, 'hp5', 'mouvement')).toMatchObject({ grave: false, action: { type: 'trepied' } });
    const b = calc('hp5', 7, 'mouvement', { mode: 'A', main: false });
    expect(b.couple.tv).toBe(2);
    expect(s(b, 'hp5', 'mouvement', false)).toMatchObject({ grave: false });
  });
  it('trop sombre pour 1/15 à main levée : trépied', () => {
    expect(s(calc('fuji100', 3, 'mouvement'), 'fuji100', 'mouvement')).toMatchObject({ grave: true, action: { type: 'trepied' } });
  });
  it('un filé réussi à main levée n’est pas signalé comme une erreur', () => {
    const r = calc('hp5', 7, 'file');
    expect(r.couple.tv).toBeGreaterThanOrEqual(4);
    expect(s(r, 'hp5', 'file').grave).toBe(false);
  });
});

describe('traînées', () => {
  it('pose B voisine de 8 s, réciprocité comprise, dans la limite du film', () => {
    for (const f of FILMS) {
      const r = calc(f.id, 5, 'trainees', { main: false });
      const p = r.couple.pose;
      if (!p) continue;
      expect(p.corrigee ?? p.mesuree, f.id).toBeLessThan(25);
      if (f.poseMax) expect(p.mesuree, f.id).toBeLessThanOrEqual(f.poseMax + 0.01);
    }
    const r = calc('hp5', 5, 'trainees', { main: false });
    expect(r.couple.etat).toBe('poseB');
  });
  it('à main levée : trépied ; en mode A : manuel ; en manuel : une phrase simple', () => {
    expect(s(calc('hp5', 5, 'trainees'), 'hp5', 'trainees').action?.type).toBe('trepied');
    expect(s(calc('hp5', 4, 'trainees', { main: false, mode: 'A' }), 'hp5', 'trainees', false).action?.type).toBe('manuel');
    const x = s(calc('hp5', 4, 'trainees', { main: false }), 'hp5', 'trainees', false);
    expect(x.grave).toBe(false);
    expect(x.texte).toMatch(/^Pose B de/);
  });
  it('trop de lumière : filtre ND signalé', () => {
    const r = calc('hp5', 9, 'trainees', { main: false });
    expect(s(r, 'hp5', 'trainees', false).texte).toContain('ND');
  });
});

it('nuit reconnue : sombre, tard, lumières vives sur fond noir', () => {
  const rue = { ev: 6, heure: 21, hautes: 4, ombres: 30 };
  expect(estNuit(rue)).toBe(true);
  expect(estNuit({ ...rue, heure: 14 })).toBe(false);
  expect(estNuit({ ...rue, ev: 12 })).toBe(false);
  expect(estNuit({ ...rue, hautes: 0 })).toBe(false);
  expect(estNuit({ ...rue, ombres: 1 })).toBe(false);
});

it('toutes les combinaisons de nuit donnent des textes lisibles', () => {
  for (const f of FILMS) for (const ev of [-2, 2, 5, 7, 9, 12]) for (const { id } of CHOIX_NUIT) for (const main of [true, false]) for (const mode of ['A', 'M'] as const) {
    const r = calculer({ evScene: ev, film: f, push: 0, intentions: id ? [id] : [], mainLevee: main, mode, nuit: true, contraste: 'fort' });
    const x = synthese(r, { film: f, mainLevee: main, nbVues: 0, fiable: true, intention: id ?? undefined, nuit: true, sujetIL: 2 });
    const t = [x.texte, r.explication, astuce(id ?? undefined, true), formatVitesse(r.couple), ...r.conseils, ...r.avertissements.map((a) => a.message)].join(' ');
    expect(t, `${f.id} ${ev} ${id} ${mode}`).not.toMatch(/undefined|NaN|null/);
    expect(x.texte.length).toBeLessThan(115);
    // la nuit, pas de compensation « contre-jour »
    expect(x.action?.type).not.toBe('compensation');
  }
});

describe('CineStill 800T', () => {
  const c = film('cinestill800t');
  it('ISO : 500 bien toléré, 1600 et 3200 poussés, au-delà déconseillé', () => {
    expect(avisIso(c, 800).niveau).toBe('ok');
    expect(avisIso(c, 500).message).toContain('bien tolérée');
    expect(avisIso(c, 1600).message).toContain('push +1');
    expect(avisIso(c, 3200).message).toContain('push +2');
  });
  it('la nuit : pas de filtre, halos ; le jour : filtre 85B', () => {
    const nuit = calc('cinestill800t', 7, 'neons');
    expect(nuit.conseils.join(' ')).toContain('Aucun filtre la nuit');
    expect(nuit.conseils.join(' ')).toContain('Halos rouges');
    expect(nuit.conseils.join(' ')).not.toContain('équilibré pour la lumière du jour');
    const jour = calculer({ evScene: 15, film: c, push: 0, intentions: [], mainLevee: true });
    expect(jour.conseils.join(' ')).toContain('85B');
    expect(s(nuit, 'cinestill800t', 'neons').texte).toContain('Halos rouges');
  });
  it('pose longue corrigée, et signalée comme approximative', () => {
    const r = calc('cinestill800t', 4, 'trainees', { main: false });
    expect(r.couple.pose!.corrigee).toBeCloseTo(Math.pow(r.couple.pose!.mesuree, 1.3), 3);
    expect(r.conseils.join(' ')).toContain('pas du fabricant');
  });
});

describe('guide du shooting néons', () => {
  it('portrait : f/2.8 à 1/60 avec la 800T, f/1.8 avec un film 400', () => {
    expect(departIdee(IDEES[0], film('cinestill800t'), 800, 'A')).toEqual({ reglage: 'f/2.8 · 1/60', trepied: false });
    expect(departIdee(IDEES[0], film('hp5'), 400, 'A').reglage).toBe('f/1.8 · 1/60');
  });
  it('chaque film a des points de départ et des textes complets', () => {
    for (const f of FILMS) for (const mode of ['A', 'M'] as const) for (const i of IDEES) {
      expect(departIdee(i, f, f.iso, mode).reglage, `${f.id} ${i.titre}`).toMatch(/^f\/[\d.]+ · (1\/\d+|1|B [\d,]+ s|B \d+ min.*)$/);
      expect([...preparation(f, f.iso), ...surPlace(f)].join(' ')).not.toMatch(/undefined|false|null/);
    }
    expect(preparation(film('gold200'), 200).join(' ')).toContain('lent pour la nuit');
    expect(preparation(film('cinestill800t'), 800).join(' ')).not.toContain('lent pour la nuit');
  });
});
