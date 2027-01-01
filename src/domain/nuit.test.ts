import { describe, expect, it } from 'vitest';
import type { Mode } from './compensation';
import { calculer, formatVitesse, type Intention } from './exposure';
import { FILMS } from './films';
import { avisIso } from './iso';
import { correctionNeons, estNuit } from './nuit';
import { astucesLightpainting, EFFETS, materielNuit, reglageSituation, SITUATIONS, surPlace } from './shooting';
import { PRESETS_IL } from './presets';
import { astuce, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const calc = (id: string, ev: number, i: Intention, o: { main?: boolean; mode?: Mode } = {}) =>
  calculer({ evScene: ev, film: film(id), push: 0, intentions: [i], mainLevee: o.main ?? true, mode: o.mode ?? 'M' });
const s = (r: ReturnType<typeof calc>, id: string, i: Intention, main = true) =>
  synthese(r, { film: film(id), mainLevee: main, nbVues: 0, fiable: true, intention: i });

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
  it('à main levée : trépied ; en A ou en manuel : mode B ; en B : une phrase simple', () => {
    expect(s(calc('hp5', 5, 'trainees'), 'hp5', 'trainees').action?.type).toBe('trepied');
    for (const mode of ['A', 'M'] as const) expect(s(calc('hp5', 4, 'trainees', { main: false, mode }), 'hp5', 'trainees', false).action?.type).toBe('modeB');
    const x = s(calc('hp5', 4, 'trainees', { main: false, mode: 'B' }), 'hp5', 'trainees', false);
    expect(x.grave).toBe(false);
    expect(x.texte).toMatch(/^Posez .* déclencheur souple/);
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
  const ids: (Intention | undefined)[] = [undefined, 'toutNet', 'neons', ...EFFETS.map((x) => x.id), ...SITUATIONS.map((x) => x.id)];
  for (const f of FILMS) for (const ev of [-4, -0.1, 2, 5, 7, 9, 12, 15]) for (const id of ids) for (const main of [true, false]) for (const mode of ['A', 'M', 'B'] as const) for (const n of [0, 1.8, 22]) {
    const r = calculer({ evScene: ev, film: f, push: 0, intentions: id ? [id] : [], mainLevee: main, mode, contraste: 'fort', impose: n ? { type: 'ouverture', n } : null });
    const x = synthese(r, { film: f, mainLevee: main, nbVues: 0, fiable: true, intention: id, sujetIL: 2 });
    const t = [x.texte, r.explication, astuce(id), formatVitesse(r.couple), ...r.conseils, ...r.avertissements.map((a) => a.message)].join(' ');
    expect(t, `${f.id} ${ev} ${id} ${mode}`).not.toMatch(/undefined|NaN|null|Infinity/);
    expect(x.texte.length).toBeLessThan(115);
    // une pose longue n'est jamais présentée comme faisable en A, en manuel ou à main levée
    if (r.couple.etat === 'poseB' && (main || mode !== 'B')) expect(x.grave, `${f.id} ${ev} ${id} ${mode}`).toBe(true);
  }
});

describe('mode B', () => {
  const b = (ev: number, main = false) => calculer({ evScene: ev, film: film('fuji100'), push: 0, intentions: [], mainLevee: main, mode: 'B' });
  const t = (ev: number, main = false) => synthese(b(ev, main), { film: film('fuji100'), mainLevee: main, nbVues: 0, fiable: true });
  it('chambre sombre : pose de quelques secondes, sur trépied', () => {
    expect(b(-0.1).couple.etat).toBe('poseB');
    expect(b(-0.1).couple.pose!.mesuree).toBeGreaterThan(2);
    expect(t(-0.1).grave).toBe(false);
    expect(t(-0.1, true).action?.type).toBe('trepied');
  });
  it('plein jour : trop de lumière, retour au manuel', () => {
    expect(t(13).action?.type).toBe('manuel');
  });
  it('la même scène en A, à main levée, ne propose plus un ISO inutile', () => {
    const r = calculer({ evScene: -0.1, film: film('fuji100'), push: 0, intentions: [], mainLevee: true, mode: 'A' });
    expect(synthese(r, { film: film('fuji100'), mainLevee: true, nbVues: 0, fiable: true }).action?.type).toBe('trepied');
  });
});

describe('lightpainting', () => {
  const lp = (id: string, ev: number, n = 0) =>
    calculer({ evScene: ev, film: film(id), push: 0, intentions: ['lightpainting'], mainLevee: false, mode: 'B', compensation: 2, impose: n ? { type: 'ouverture', n } : null });
  it('CineStill 800T : f/11 ou f/16, de 5 à 15 s', () => {
    for (const ev of [-3, 0, 1, 2]) {
      const c = lp('cinestill800t', ev).couple;
      expect([11, 16], `${ev}`).toContain(c.ouverture.n);
      expect(c.pose!.corrigee).toBeGreaterThanOrEqual(5);
      expect(c.pose!.corrigee).toBeLessThanOrEqual(15);
    }
  });
  it('film lent : ouverture plus grande', () => {
    expect(lp('fuji100', -1).couple.ouverture.n).toBe(5.6);
  });
  it('lieu plus clair : on ferme ; trop clair : signalé', () => {
    expect(lp('cinestill800t', 3).couple.ouverture.n).toBe(22);
    expect(lp('cinestill800t', 7).avertissements.map((a) => a.code)).toContain('peintTropClair');
    expect(lp('cinestill800t', 0).avertissements).toEqual([]);
  });
  it('ni compensation ni biais ; se fait en mode B', () => {
    expect(lp('portra400', 0).biais.total).toBe(0);
    expect(s(calc('hp5', 0, 'lightpainting', { main: false }), 'hp5', 'lightpainting', false).action?.type).toBe('modeB');
    expect(formatVitesse(lp('cinestill800t', -2).couple)).toBe('B 10 s');
  });
});

describe('CineStill 800T', () => {
  const c = film('cinestill800t');
  it('ISO : 500 conseillé, 800 en secours, 1600 et 3200 poussés, au-delà déconseillé', () => {
    expect(avisIso(c, 500)).toMatchObject({ niveau: 'ok', message: expect.stringContaining('noirs propres et profonds') });
    expect(avisIso(c, 800).message).toContain('rues trop sombres');
    expect(avisIso(c, 1600).message).toContain('push +1');
    expect(avisIso(c, 3200).message).toContain('push +2');
  });
  it('la nuit : pas de filtre, halos ; le jour : filtre 85B', () => {
    const nuit = calculer({ evScene: 7, film: c, push: Math.log2(500 / 800), intentions: ['neons'], mainLevee: true });
    expect(materielNuit(c, 500).join(' ')).toContain('Aucun filtre la nuit');
    expect(surPlace(c).join(' ')).toContain('Halos rouges');
    expect(nuit.conseils.join(' ')).not.toMatch(/équilibré pour la lumière du jour|plein jour/);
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

describe('effets de lightpainting, CineStill 800T', () => {
  const c = film('cinestill800t');
  const reglage = (id: Intention, ev: number) => reglageSituation(id, { evScene: ev, film: c, push: 0, intentions: [], mainLevee: true, mode: 'A' });
  it('chaque effet a son texte, sa méthode et ses réglages', () => {
    expect(EFFETS).toHaveLength(7);
    for (const x of EFFETS) {
      expect(x.comment).toBeTruthy();
      expect(x.etapes!.length, x.id).toBeGreaterThanOrEqual(4);
      expect(astuce(x.id)).toBe(x.comment);
      for (const ev of [-2, 1, 5]) expect(reglage(x.id, ev).reglage, `${x.id} ${ev}`).toMatch(/^f\/[\d.]+ · (1\/\d+|1|B [\d,]+ s)$/);
    }
  });
  it('phares et manège : pose de quelques secondes sur trépied', () => {
    expect(reglage('lpPhares', 3)).toEqual(reglageSituation('trainees', { evScene: 3, film: c, push: 0, intentions: [], mainLevee: true, mode: 'A' }));
    const m = calculer({ evScene: 4, film: c, push: 0, intentions: ['lpManege'], mainLevee: false, mode: 'B' });
    expect(m.couple.pose!.mesuree).toBeGreaterThan(2);
    expect(m.couple.pose!.mesuree).toBeLessThan(8);
    expect(s(m, 'cinestill800t', 'lpManege', false).grave).toBe(false);
  });
  it('décor éclairé : un cran plus ouvert, plus de temps', () => {
    const lp = (i: Intention) => calculer({ evScene: -2, film: c, push: 0, intentions: [i], mainLevee: false, mode: 'B' }).couple;
    expect([lp('lightpainting').ouverture.n, lp('lpDecor').ouverture.n]).toEqual([16, 11]);
    expect([lp('lightpainting').pose!.corrigee, lp('lpDecor').pose!.corrigee]).toEqual([10, 15]);
  });
  it('lumières qui dansent : 1/2 s à 1 s, à la main, sans alerte de bougé', () => {
    const d = reglage('lpDanse', 5);
    expect(d.trepied).toBe(false);
    expect(d.reglage).toMatch(/ · (1\/2|1)$/);
    const r = calculer({ evScene: 5, film: c, push: 0, intentions: ['lpDanse'], mainLevee: true, mode: 'M' });
    expect(r.avertissements.map((a) => a.code)).not.toContain('bouge');
    expect(s(r, 'cinestill800t', 'lpDanse').grave).toBe(false);
    expect(s(calc('cinestill800t', 12, 'lpDanse'), 'cinestill800t', 'lpDanse').texte).toContain('ND');
  });
});

describe('situations « Nuit et lumière », CineStill 800T', () => {
  const c = film('cinestill800t');
  const reglage = (id: Intention, ev: number, f = c) => reglageSituation(id, { evScene: ev, film: f, push: 0, intentions: [], mainLevee: true, mode: 'M' }).reglage;
  it('mêmes repères que le tableau du photographe', () => {
    expect([9, 10].map((ev) => reglage('neonGros', ev))).toEqual(['f/4 · 1/250', 'f/4 · 1/500']);
    // rue sombre autour : le tube, lui, reste aussi clair
    expect(reglage('neonGros', 4)).toBe('f/4 · 1/250');
    expect([6, 7].map((ev) => reglage('ruelle', ev))).toEqual(['f/2.8 · 1/60', 'f/2.8 · 1/125']);
    for (const ev of [4, 5, 6]) expect(reglage('mouvement', ev), `${ev}`).toMatch(/^f\/(8|11) · (1\/4|1\/2|1)$/);
    expect(reglage('trainees', 3)).toMatch(/^f\/(11|16) · B ([4-9]|10)(,\d)? s$/);
  });
  it('chaque film a des réglages et des textes complets', () => {
    for (const f of FILMS) for (const ev of [-1, 5, 9]) for (const x of SITUATIONS) {
      expect(x.comment).toBeTruthy();
      expect(reglage(x.id, ev, f), `${f.id} ${x.id}`).toMatch(/^f\/[\d.]+ · (1\/\d+|1|B [\d,]+ s|B \d+ min.*)$/);
    }
    for (const f of FILMS) expect([...materielNuit(f, f.iso), ...surPlace(f), ...astucesLightpainting(f, true), ...astucesLightpainting(f, false)].join(' ')).not.toMatch(/undefined|false|null/);
    expect(materielNuit(film('gold200'), 200).join(' ')).toContain('lent pour la nuit');
    expect(materielNuit(c, 800).join(' ')).not.toContain('lent pour la nuit');
  });
});
