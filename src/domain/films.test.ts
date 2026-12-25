import { describe, expect, it } from 'vitest';
import { calculer, type Intention } from './exposure';
import { adequation, correctionReciprocite, developpement, FILMS } from './films';
import { avisIso } from './iso';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const calc = (id: string, evScene: number, intentions: Intention[] = [], push = 0, contraste?: 'fort') =>
  calculer({ evScene, film: film(id), push, intentions, mainLevee: true, contraste });
const code = (r: ReturnType<typeof calc>, c: string) => r.avertissements.find((a) => a.code === c);

describe('catalogue', () => {
  it('chaque film est complet et cohérent', () => {
    expect(new Set(FILMS.map((f) => f.id)).size).toBe(FILMS.length);
    for (const f of FILMS) {
      expect(f.caractere, f.id).toBeTruthy();
      expect(Math.sign(f.biaisIL), f.id).toBe(f.type === 'diapo' ? -1 : f.plage ? 0 : 1);
      expect(developpement(f, f.iso).type, f.id).toBe('normal');
    }
  });
});

describe('LomoChrome Metropolis 100–400', () => {
  const m = () => film('metropolis');
  it('100, 200 et 400 sont tous valables, sans développement poussé', () => {
    for (const iso of [100, 200, 400]) {
      expect(avisIso(m(), iso).niveau).toBe('ok');
      expect(avisIso(m(), iso).message).toContain('C-41 normal');
    }
    expect(avisIso(m(), 100).message).toContain('délavé');
    expect(avisIso(m(), 400).message).toContain('contrasté');
    expect(avisIso(m(), 800).niveau).toBe('warn');
    expect(avisIso(m(), 50).niveau).toBe('warn');
  });
  it('manque de lumière : propose ISO 400, jamais un push ni plus de 400', () => {
    expect(code(calc('metropolis', 5), 'bouge')!.message).toContain('ISO 400, développement normal');
    const a320 = code(calc('metropolis', 5, [], Math.log2(320 / 200)), 'bouge')!.message;
    expect(a320).toContain('ISO 400');
    expect(code(calc('metropolis', 4, [], 1), 'bouge')!.message).not.toContain('réglez ISO');
  });
});

describe('ce que chaque film accepte', () => {
  it('Tri-X : 800 en développement normal, 1600 +2, 3200 +3 (Kodak F-4017)', () => {
    expect(developpement(film('trix'), 800)).toEqual({ type: 'normal' });
    expect(developpement(film('trix'), 1600)).toEqual({ type: 'pousse', crans: 2 });
    expect(developpement(film('trix'), 3200)).toEqual({ type: 'pousse', crans: 3 });
  });
  it('Velvia : +1 au maximum, ombres limitées à +1/3, contraste signalé', () => {
    expect(developpement(film('velvia50'), 100)).toEqual({ type: 'pousse', crans: 1 });
    expect(developpement(film('velvia50'), 200).type).toBe('impossible');
    const r = calc('velvia50', 14, ['ombres'], 0, 'fort');
    expect(r.biais.ombres).toBeCloseTo(1 / 3);
    expect(code(r, 'diapoContraste')).toBeTruthy();
    expect(r.conseils.join(' ')).not.toContain('négatif rattrapera');
  });
  it('réciprocité C200 et Velvia (fiches Fujifilm)', () => {
    expect(correctionReciprocite(film('c200'), 2)).toBeCloseTo(2, 2);
    expect(correctionReciprocite(film('c200'), 64)).toBeCloseTo(128, 1);
    expect(correctionReciprocite(film('velvia50'), 32)).toBeCloseTo(64, 1);
  });
  it('Tri-X à 1 s et Velvia au-delà de 32 s : avertissement', () => {
    const t = calculer({ evScene: 7 - 2 + 1 / 3, film: film('trix'), push: 0, intentions: [], mainLevee: false, impose: { type: 'ouverture', n: 11 } });
    expect(t.couple.tv).toBe(0);
    expect(code(t, 'uneSeconde')).toBeTruthy();
    const v = calculer({ evScene: 0, film: film('velvia50'), push: 0, intentions: [], mainLevee: false, impose: { type: 'ouverture', n: 11 } });
    expect(code(v, 'poseMax')).toBeTruthy();
  });
  it('adéquation à la lumière', () => {
    expect(adequation(film('hp5'), 11, true).niveau).toBe('ok');
    expect(adequation(film('velvia50'), 7, true).niveau).toBe('non');
    expect(adequation(film('velvia50'), 7, false).niveau).toBe('ok');
    expect(adequation(film('velvia50'), 15, true, 'fort').niveau).toBe('limite');
    expect(adequation(film('fp4'), 8.2, true).niveau).toBe('limite');
  });
});
