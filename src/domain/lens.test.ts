import { describe, expect, it } from 'vitest';
import { calculer, formatVitesse, ORDRE_INTENTIONS, type Entree, type Intention } from './exposure';
import { distanceFile } from './file';
import { FILMS } from './films';
import { NIKKOR_28_28, NIKKOR_50_18, objectifPar, plusOuverte } from './lens';
import { momentsFile, pointFile, reglerFile, sujets, surPlace } from './shooting';
import { astuce, synthese } from './synthese';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const lire = (id: string, evScene: number, i: Intention | null, o: Partial<Entree> = {}) => {
  const r = calculer({ evScene, film: film(id), push: 0, intentions: i ? [i] : [], mainLevee: true, mode: 'M', objectif: NIKKOR_28_28, ...o });
  return { r, n: r.couple.ouverture.n, v: formatVitesse(r.couple), codes: r.avertissements.map((a) => a.code), s: synthese(r, { film: film(id), mainLevee: true, nbVues: 0, fiable: true, intention: i ?? undefined }) };
};

describe('28 mm f/2.8', () => {
  it('sans précision : le 50 mm', () => {
    expect(objectifPar(undefined)).toBe(NIKKOR_50_18);
    expect(calculer({ evScene: 5, film: film('hp5'), push: 0, intentions: [], mainLevee: true }).objectif.id).toBe('50');
  });
  it('jamais plus ouvert que f/2.8, 1/30 à main levée sans alerte', () => {
    expect(plusOuverte(NIKKOR_28_28).n).toBe(2.8);
    const x = lire('hp5', 6, 'ruelle');
    expect([x.n, x.v]).toEqual([2.8, '1/30']);
    expect(x.codes).not.toContain('bouge');
    // la même scène au 50 mm : f/1.8
    expect(lire('hp5', 6, 'ruelle', { objectif: NIKKOR_50_18 }).n).toBe(1.8);
    const y = lire('hp5', 4, 'ruelle');
    expect(y.v).toBe('1/8');
    expect(y.r.avertissements.find((a) => a.code === 'bouge')!.message).toContain('1/30 avec le 28 mm');
  });
  it('une ouverture que l’objectif n’a pas devient sa plus grande', () => {
    expect(lire('hp5', 8, null, { impose: { type: 'ouverture', n: 1.8 } }).n).toBe(2.8);
  });
  it('filé : plus près, zone nette plus large', () => {
    expect((['filePassant', 'file', 'fileRapide'] as const).map((i) => [distanceFile(i), distanceFile(i, 28)])).toEqual([[5, 3], [8, 5], [12, 7]]);
    const { r } = lire('hp5', 7, 'file');
    expect(pointFile('file', r).join(' ')).toContain('à 5 m environ');
    expect(reglerFile('file', r, true).join(' ')).not.toContain('f/1.8');
  });
  it('conseils propres au grand-angle', () => {
    expect(astuce('fondFlou', false, NIKKOR_28_28)).toContain('50 cm');
    expect(astuce('toutNet', false, NIKKOR_28_28)).toBe('À f/8, faites le point à 3,5 m : tout sera net de 1,7 m à l’infini, sans y retoucher.');
    expect(surPlace(film('hp5'), NIKKOR_28_28).join(' ')).toContain('21 cm');
    expect(surPlace(film('hp5')).join(' ')).toContain('6 cm');
  });
  it('tous les films, choix, lumières et modes : textes lisibles, aucun f/1.8', () => {
    for (const f of FILMS)
      for (const i of [null, ...ORDRE_INTENTIONS])
        for (const mode of ['A', 'M', 'B'] as const)
          for (const mainLevee of [true, false])
            for (const ev of [-2, 1, 5, 7, 9, 12, 15]) {
              const { r, s } = lire(f.id, ev, i, { mode, mainLevee });
              const t = [s.texte, s.action?.label ?? '', astuce(i ?? undefined, false, NIKKOR_28_28), r.explication, ...r.conseils, ...r.avertissements.map((a) => a.message), ...sujets(NIKKOR_28_28).map((x) => x.comment), ...(i === 'file' ? momentsFile(i, { evScene: ev, film: f, push: 0, intentions: [i], mainLevee, objectif: NIKKOR_28_28 }, true).flatMap((m) => m.reperes.map((q) => q.reglage)) : [])].join(' ');
              expect(t, `${f.id} ${i} ${mode} ${ev}`).not.toMatch(/undefined|null|NaN|f\/1\.8|50 mm/);
            }
  });
});
