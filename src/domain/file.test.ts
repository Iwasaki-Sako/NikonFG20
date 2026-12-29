import { describe, expect, it } from 'vitest';
import { calculer, formatVitesse, type Entree, type Intention } from './exposure';
import { fileDeNuit, SUJETS_FILE } from './file';
import { FILMS } from './films';
import { zoneNette } from './lens';
import { gesteFile, momentsFile, pointFile, reglerFile, sujets } from './shooting';
import { astuce, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const entree = (id: string, evScene: number, i: Intention, o: Partial<Entree> = {}): Entree => ({ evScene, film: film(id), push: 0, intentions: [i], mainLevee: true, mode: 'M', ...o });
const lire = (e: Entree) => {
  const r = calculer(e);
  return { r, v: formatVitesse(r.couple), n: r.couple.ouverture.n, codes: r.avertissements.map((a) => a.code), s: synthese(r, { film: e.film, mainLevee: e.mainLevee, nbVues: 0, fiable: true, intention: e.intentions[0] }) };
};

describe('filé', () => {
  it('chaque sujet a sa vitesse, de nuit comme par temps couvert', () => {
    for (const ev of [7, 11]) expect(SUJETS_FILE.map((i) => lire(entree('hp5', ev, i)).v), String(ev)).toEqual(ev === 7 ? ['1/30', '1/15', '1/60'] : ['1/30', '1/15', '1/60']);
    const x = lire(entree('cinestill800t', 7, 'file'));
    expect([x.n, x.v]).toEqual([5.6, '1/30']);
    expect(x.s).toMatchObject({ grave: false });
    expect(x.codes).not.toContain('bouge');
  });
  it('plein soleil : f/22 et filtre ND utile, un cran d’écart reste accepté', () => {
    const x = lire(entree('hp5', 15, 'file'));
    expect(x.n).toBe(22);
    expect(x.s.grave).toBe(true);
    expect(x.s.texte).toMatch(/filtre ND8/);
    const y = lire(entree('fuji100', 14, 'file'));
    expect([y.n, y.v]).toEqual([22, '1/30']);
    const z = lire(entree('fuji100', 15, 'file'));
    expect([z.v, z.s.grave]).toEqual(['1/60', false]);
    expect(z.s.texte).toContain('un peu moins');
  });
  it('trop sombre, mode B, ouverture changée à la main : prévenu', () => {
    expect(lire(entree('fuji100', 5, 'file')).s).toMatchObject({ grave: true, texte: expect.stringContaining('Trop sombre') });
    expect(lire(entree('hp5', 7, 'file', { mode: 'B' })).s.action?.type).toBe('manuel');
    expect(lire(entree('hp5', 11, 'file', { impose: { type: 'ouverture', n: 2.8 } })).codes).toContain('fileTropRapide');
    // un cran plus lent, voulu : pas d'alerte de bougé
    expect(lire(entree('hp5', 7, 'file', { impose: { type: 'ouverture', n: 5.6 } })).s.grave).toBe(false);
  });
  it('jour ou nuit selon la lumière', () => {
    expect([fileDeNuit(7, 'auto'), fileDeNuit(9, 'neons'), fileDeNuit(11, 'ombre'), fileDeNuit(15, 'auto')]).toEqual([true, true, false, false]);
    expect(momentsFile('file', entree('hp5', 7, 'file'), true).map((m) => m.titre)).toEqual(['De nuit', 'De jour']);
    expect(momentsFile('file', entree('hp5', 15, 'file'), false).map((m) => m.titre)).toEqual(['De jour', 'De nuit']);
  });
  it('en plein soleil, les étapes partent quand même de la vitesse visée', () => {
    expect(reglerFile('file', lire(entree('cinestill800t', 15, 'file')).r, false)[0]).toBe('Molette des vitesses sur 30.');
    expect(reglerFile('fileRapide', lire(entree('hp5', 7, 'fileRapide', { mode: 'A' })).r, true)[0]).toMatch(/^Molette sur A\..*arrive sur 60/);
  });
  it('zone nette du 50 mm', () => {
    const z = zoneNette(8, 7);
    expect(z.pres).toBeCloseTo(4.2, 1);
    expect(z.loin).toBeCloseTo(21, 0);
    expect(zoneNette(22, 8).loin).toBe(Infinity);
  });
  it('textes lisibles pour toutes les pellicules, lumières et modes', () => {
    for (const f of FILMS)
      for (const x of sujets())
        for (const mode of ['A', 'M', 'B'] as const)
          for (const ev of [2, 5, 7, 9, 12, 15]) {
            const e = entree(f.id, ev, x.id, { mode });
            const { r, s } = lire(e);
            const t = [s.texte, astuce(x.id), r.explication, ...r.avertissements.map((a) => a.message), ...reglerFile(x.id, r, ev < 9), ...pointFile(x.id, r), ...gesteFile(x.id), ...momentsFile(x.id, e, ev < 9).flatMap((m) => [...m.points, ...m.reperes.flatMap((q) => [q.lumiere, q.reglage, q.note ?? ''])])].join(' ');
            expect(t).not.toMatch(/undefined|null|NaN|Infinity|false/);
          }
  });
});
