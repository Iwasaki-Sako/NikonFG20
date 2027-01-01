import { describe, expect, it } from 'vitest';
import { avisIso, isoConseille, isosPour } from './iso';
import { calculer } from './exposure';
import { FILMS, filmPersonnalise } from './films';

const film = (id: string) => FILMS.find((f) => f.id === id)!;

describe('ISO manuel', () => {
  it('ISO du film : conseillé', () => {
    for (const f of FILMS) expect(avisIso(f, isoConseille(f)).niveau).toBe('ok');
  });
  it('ISO plus haut : sous-exposition, push à demander', () => {
    expect(avisIso(film('hp5'), 500).niveau).toBe('info');
    expect(avisIso(film('hp5'), 800).message).toContain('push +1');
    expect(avisIso(film('hp5'), 1600).message).toContain('push +2');
    expect(avisIso(film('hp5'), 3200).message).toContain('dépannage');
    expect(avisIso(film('fp4'), 400).message).toContain('Déconseillé');
  });
  it('ISO plus bas : toléré en négatif, risqué en diapo', () => {
    expect(avisIso(film('hp5'), 200).niveau).toBe('info');
    expect(avisIso(film('hp5'), 200).message).toContain('Surexposition de 1 IL');
    expect(avisIso(film('hp5'), 50).niveau).toBe('warn');
    expect(avisIso(film('velvia50'), 40).message).toContain('Risqué');
  });
  it('tous les ISO proposés sont rendus exactement par le moteur', () => {
    for (const f of [...FILMS, filmPersonnalise('Test', 180, 'nb')]) {
      for (const iso of isosPour(f)) {
        const r = calculer({ evScene: 12, film: f, push: Math.log2(iso / f.iso), intentions: [], mainLevee: true });
        expect(r.isoEff).toBe(iso);
      }
    }
  });
  it('un ISO doublé décale l’exposition d’un cran', () => {
    const ev = (push: number) => calculer({ evScene: 10, film: film('hp5'), push, intentions: [], mainLevee: true }).evCible;
    expect(ev(1) - ev(0)).toBeCloseTo(1, 6);
  });
});
