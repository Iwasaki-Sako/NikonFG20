import { describe, expect, it } from 'vitest';
import { calculer, formatPose, formatVitesse, poseComptable, type Entree, type Intention } from './exposure';
import { FILMS } from './films';
import { ecartIso, isoConseille } from './iso';
import { NIKKOR_28_28, NIKKOR_50_18, OBJECTIFS } from './lens';
import { conseilsAppui, reglageSituation, SITUATIONS } from './shooting';
import { astuce, synthese } from './synthese';

const c = FILMS.find((f) => f.id === 'cinestill800t')!;
const lire = (ev: number, i: Intention | null, o: Partial<Entree> & { iso?: number; film?: typeof c; nbVues?: number } = {}) => {
  const { iso = 500, film = c, nbVues = 3, ...e } = o;
  const r = calculer({ evScene: ev, film, push: ecartIso(film, iso), intentions: i ? [i] : [], mainLevee: true, mode: 'M', ...e });
  return { r, n: r.couple.ouverture.n, v: formatVitesse(r.couple), s: synthese(r, { film, mainLevee: e.mainLevee ?? true, nbVues, fiable: true, intention: i ?? undefined }) };
};

describe('poses B comptables', () => {
  it('secondes entières, 1,5 s à part, à 1/3 IL près', () => {
    expect([0.8, 1.2, 1.3, 1.8, 2.4, 4.5, 6.3, 11.2, 75].map((s) => formatPose(s).replace(/\s/g, ' '))).toEqual(['1 s', '1 s', '1,5 s', '2 s', '2 s', '5 s', '6 s', '11 s', '1 min 15 s']);
    for (let s = 0.794; s < 400; s *= 1.003) expect(Math.abs(Math.log2(poseComptable(s) / s)), `${s}`).toBeLessThan(0.34);
  });
  it('tous les films : la pose affichée reste à 1/3 IL de la pose calculée, et la phrase dit la même durée', () => {
    for (const film of FILMS) for (const objectif of OBJECTIFS) for (const i of [null, 'trainees'] as const) for (let ev = -3; ev <= 9; ev += 0.25) {
      const { r, v, s } = lire(ev, i, { film, iso: film.iso, mode: 'B', mainLevee: false, objectif });
      const p = r.couple.pose;
      if (!p) continue;
      const d = p.corrigee ?? p.mesuree;
      expect(Math.abs(Math.log2(poseComptable(d) / d)), `${film.id} ${i} ${ev}`).toBeLessThan(0.34);
      expect(v).toMatch(/^B (\d+|1,5)\s(s|min)/);
      if (/^Posez \d/.test(s.texte)) expect(s.texte).toContain(v.slice(2));
    }
  });
});

describe('CineStill 800T réglée à 500, de nuit', () => {
  it('500 au départ, sans correction ajoutée ; les autres films gardent leur ISO', () => {
    expect(isoConseille(c)).toBe(500);
    expect(lire(7, 'ruelle').r.biais.total).toBe(0);
    expect(lire(7, 'ruelle').r.evCible).toBeCloseTo(7 + Math.log2(5), 6);
    for (const f of FILMS) if (f !== c) expect(isoConseille(f), f.id).toBe(f.iso);
  });
  it('main levée : 1/60 tant que possible, 1/30 calé, puis 800, puis trépied', () => {
    const x = lire(7, 'ruelle');
    expect([x.n, x.v, x.s.grave]).toEqual([2.8, '1/60', false]);
    const suite = [5, 4.6, 3.7, 3, 2].map((ev) => [ev, lire(ev, 'ruelle').v, lire(ev, 'ruelle').s] as const);
    expect(suite.map(([, v, s]) => [v, s.action?.label])).toEqual([
      ['1/60', undefined],
      ['1/30', 'Trépied'],
      ['1/15', 'ISO 800'],
      ['1/15', 'Trépied'],
      ['1/8', 'Trépied'],
    ]);
    expect(suite[1][2].texte).toMatch(/calez-vous.*fin d’expiration/);
    expect(suite[2][2].texte).toBe('Trop lent à ISO 500 : passez à 800, même développement.');
    expect(suite[3][2].texte).toContain('même à ISO 800');
  });
  it('au 28 mm : 1/30 sans alerte, 800 en dessous', () => {
    expect(lire(6, 'ruelle', { objectif: NIKKOR_28_28 }).s.grave).toBe(false);
    expect(lire(5, 'ruelle', { objectif: NIKKOR_28_28 }).s.action).toMatchObject({ iso: 800 });
  });
  it('à 800, retour à 500 proposé dès que la lumière suffit, et sans aller-retour', () => {
    for (const objectif of OBJECTIFS) for (let ev = 2; ev <= 10; ev += 0.25) {
      const a = lire(ev, 'ruelle', { objectif }).s.action;
      const b = lire(ev, 'ruelle', { objectif, iso: 800 }).s.action;
      expect(a?.type === 'iso' && b?.type === 'iso' && b.iso === 500, `${objectif.id} ${ev}`).toBe(false);
    }
    expect(lire(7, 'ruelle', { iso: 800 }).s.action).toMatchObject({ iso: 500 });
  });
  it('trépied : jamais à pleine ouverture, f/8 ou f/5.6 dès que la pose tient en une seconde', () => {
    for (const objectif of OBJECTIFS) for (const i of ['ruelle', null] as const) {
      expect([9, 7, 6, 5, 4, 3].map((ev) => { const x = lire(ev, i, { mainLevee: false, objectif }); return `${x.n} ${x.v}`; })).toEqual(['8 1/30', '8 1/8', '8 1/4', '5.6 1/4', '5.6 1/2', '5.6 1']);
      for (let ev = -3; ev <= 15; ev += 0.5) expect(lire(ev, i, { mainLevee: false, objectif }).n).toBeGreaterThanOrEqual(2.8);
    }
    expect(lire(7, 'ruelle', { mainLevee: false }).s.texte).toContain('Netteté maximale');
  });
  it('les situations suivent l’appui choisi', () => {
    const e: Entree = { evScene: 7, film: c, push: ecartIso(c, 500), intentions: ['ruelle'], mainLevee: false, mode: 'M' };
    expect(reglageSituation('ruelle', e)).toEqual({ reglage: 'f/8 · 1/8', trepied: true });
    expect(reglageSituation('ruelle', { ...e, mainLevee: true })).toEqual({ reglage: 'f/2.8 · 1/60', trepied: false });
    // le trépied demandé par « Traînées de phares » se range en la quittant
    expect(reglageSituation('ruelle', { ...e, intentions: ['trainees'] }).trepied).toBe(false);
    for (const x of SITUATIONS) expect(reglageSituation(x.id, e).reglage).toBe(reglageSituation(x.id, e).reglage);
  });
  it('conseils : lisibles pour chaque film, objectif et appui', () => {
    for (const f of FILMS) for (const o of OBJECTIFS) for (const main of [true, false]) {
      const t = conseilsAppui(f, isoConseille(f), main, o).points.join(' ');
      expect(t, `${f.id} ${o.id} ${main}`).not.toMatch(/undefined|NaN|null|Infinity/);
      if (o === NIKKOR_28_28) expect(t).not.toContain('f/1.8');
      if (f !== c) expect(t).not.toMatch(/ISO (500|800)/);
    }
    expect(conseilsAppui(c, 500, true).points.join(' ')).toContain('Sous 1/30 à f/1.8, passez à ISO 800');
    expect(conseilsAppui(c, 800, true).points.join(' ')).toContain('revenez à 500');
    expect(astuce('toutNet', false, NIKKOR_50_18)).toBe('À f/8, faites le point vers 10 m : tout sera net de 5,1 m à l’infini, sans y retoucher.');
  });
});
