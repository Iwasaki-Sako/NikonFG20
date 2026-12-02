import { describe, expect, it } from 'vitest';
import {
  arrondirCran,
  calculer,
  calculerBiais,
  evDepuisExif,
  formatIL,
  formatVitesse,
  ndPour,
  type Entree,
} from './exposure';
import { FILMS, correctionReciprocite } from './films';
import { analyserTexte } from './text';
import { analyserLuminance, dansCercle, niveauContraste } from './metering';

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const sansBiais = (e: Omit<Entree, 'appliquerBiaisFilm'>) => calculer({ ...e, appliquerBiaisFilm: false });
const paire = (r: ReturnType<typeof calculer>) => `${r.couple.ouverture.label} · ${formatVitesse(r.couple)}`;

describe('6.6 cas obligatoires (avant biais de film)', () => {
  it('EV 12, HP5 400, fond flou → f/4 · 1/1000, f/2.8 hors plage ND2', () => {
    const r = sansBiais({ evScene: 12, film: film('hp5'), push: 0, intentions: ['fondFlou'], mainLevee: true });
    expect(paire(r)).toBe('f/4 · 1/1000');
    expect(r.horsPlage.find((h) => h.ouverture.n === 2.8)?.nd).toBe(2);
  });

  it('EV 15, HP5 400, tout net → f/11 · 1/1000, f/16 · 1/500 en équivalence', () => {
    const r = sansBiais({ evScene: 15, film: film('hp5'), push: 0, intentions: ['toutNet'], mainLevee: true });
    expect(paire(r)).toBe('f/11 · 1/1000');
    expect(r.equivalences.some((c) => c.ouverture.n === 16 && c.vitesse?.label === '1/500')).toBe(true);
  });

  it('EV 15, Fujicolor 100, fond flou → f/5.6 · 1/1000, ND4 pour f/2.8', () => {
    const r = sansBiais({ evScene: 15, film: film('fuji100'), push: 0, intentions: ['fondFlou'], mainLevee: true });
    expect(paire(r)).toBe('f/5.6 · 1/1000');
    expect(r.horsPlage.find((h) => h.ouverture.n === 2.8)?.nd).toBe(4);
  });

  it('EV 8, HP5 400, main levée, aucune → f/2.8 · 1/125 ; f/8 → flou de bougé', () => {
    const base = { evScene: 8, film: film('hp5'), push: 0, intentions: [], mainLevee: true };
    const r = sansBiais(base);
    expect(paire(r)).toBe('f/2.8 · 1/125');
    const f8 = sansBiais({ ...base, impose: { type: 'ouverture', n: 8 } });
    expect(f8.avertissements.some((a) => a.code === 'bouge')).toBe(true);
  });

  it('EV 5, HP5 400 push +1, aucune → f/1.8 · 1/60', () => {
    const r = sansBiais({ evScene: 5, film: film('hp5'), push: 1, intentions: [], mainLevee: true });
    expect(r.isoEff).toBe(800);
    expect(paire(r)).toBe('f/1.8 · 1/60');
  });

  it('EV 14, Velvia 50, ciel préservé → f/8 · 1/125 (biais −1/3 appliqué)', () => {
    const r = calculer({ evScene: 14, film: film('velvia50'), push: 0, intentions: ['ciel'], mainLevee: true });
    expect(r.biais.film).toBeCloseTo(-1 / 3, 3);
    expect(paire(r)).toBe('f/8 · 1/125');
  });

  it('EXIF f/1.8, 1/640, ISO 50 → EV100 ≈ 12,0', () => {
    const m = evDepuisExif({ fNumber: 1.8, exposureTime: 1 / 640, iso: 50 })!;
    expect(m.ev100).toBeCloseTo(12.0, 1);
    expect(m.fiable).toBe(true);
  });
});

describe('biais', () => {
  it('négatif N&B +1/3, Portra +2/3, diapo −1/3', () => {
    expect(calculerBiais(film('hp5'), []).total).toBeCloseTo(1 / 3, 3);
    expect(calculerBiais(film('portra400'), []).total).toBeCloseTo(2 / 3, 3);
    expect(calculerBiais(film('velvia50'), []).total).toBeCloseTo(-1 / 3, 3);
  });
  it('détail dans les ombres ajoute +2/3, silhouette −2', () => {
    expect(calculerBiais(film('hp5'), ['ombres']).total).toBeCloseTo(1, 3);
    expect(calculerBiais(film('hp5'), ['silhouette']).total).toBeCloseTo(1 / 3 - 2, 3);
  });
  it('le biais surexpose : EV cible plus bas', () => {
    const e = { evScene: 12, film: film('hp5'), push: 0, intentions: [], mainLevee: true };
    expect(calculer(e).evCible).toBeCloseTo(14 - 1 / 3, 3);
    expect(sansBiais(e).evCible).toBeCloseTo(14, 3);
  });
  it('filtre orange ×4 → −2 IL', () => {
    const r = sansBiais({ evScene: 15, film: film('hp5'), push: 0, intentions: [], mainLevee: true, facteurFiltre: 4 });
    expect(r.evCible).toBeCloseTo(15, 3);
  });
});

describe('arrondi et hors plage', () => {
  it('égalité : négatif côté surexposition, diapo côté sous-exposition', () => {
    expect(arrondirCran(7.5, false)).toBe(7);
    expect(arrondirCran(7.5, true)).toBe(8);
    expect(arrondirCran(7.4, false)).toBe(7);
  });
  it('ND remonte d’un cran si l’écart restant dépasse 1/3', () => {
    expect(ndPour(11)).toBe(2);
    expect(ndPour(12)).toBe(4);
    expect(ndPour(11.3)).toBe(2);
    expect(ndPour(11.4)).toBe(4);
  });
  it('vitesse imposée → ouverture recalculée', () => {
    const r = sansBiais({
      evScene: 12, film: film('hp5'), push: 0, intentions: ['fondFlou'], mainLevee: true,
      impose: { type: 'vitesse', tv: 9 },
    });
    expect(paire(r)).toBe('f/5.6 · 1/500');
  });
  it('pose longue : HP5 corrigé Tc = Tm^1.31', () => {
    const r = sansBiais({ evScene: -3, film: film('hp5'), push: 0, intentions: ['toutNet'], mainLevee: false });
    expect(r.couple.etat).toBe('poseB');
    const { mesuree, corrigee } = r.couple.pose!;
    expect(corrigee).toBeCloseTo(Math.pow(mesuree, 1.31), 3);
  });
  it('réciprocité inconnue → null', () => {
    expect(correctionReciprocite(film('fuji100'), 8)).toBeNull();
    expect(correctionReciprocite(film('trix'), 10)).toBeCloseTo(50, 3);
  });
  it('formatIL', () => {
    expect(formatIL(1 / 3)).toBe('+1/3');
    expect(formatIL(-2 / 3)).toBe('−2/3');
    expect(formatIL(4 / 3)).toBe('+1 1/3');
  });
});

describe('BrightnessValue', () => {
  it('divergence > 1,5 IL → mesure peu fiable', () => {
    const m = evDepuisExif({ fNumber: 1.8, exposureTime: 1 / 640, iso: 50, brightnessValue: 4 })!;
    expect(m.fiable).toBe(false);
    expect(evDepuisExif({ fNumber: 1.8, exposureTime: 1 / 640, iso: 50, brightnessValue: 7 })!.fiable).toBe(true);
  });
});

describe('analyse du texte', () => {
  it('portrait, fond flou, ciel préservé', () => {
    const i = analyserTexte('Portrait, fond flou, ciel préservé');
    expect(i).toContain('fondFlou');
    expect(i).toContain('ciel');
  });
  it('paysage net / enfant qui court / cascade soyeuse / contre-jour / grain', () => {
    expect(analyserTexte('un paysage bien net')).toContain('toutNet');
    expect(analyserTexte('mon enfant qui court')).toContain('figer');
    expect(analyserTexte('cascade soyeuse')).toContain('file');
    expect(analyserTexte('silhouette en contre-jour')).toContain('silhouette');
    expect(analyserTexte('Très granuleux')).toContain('grain');
    expect(analyserTexte('les vagues')).toContain('figer');
    expect(analyserTexte('détails sombres du sous-bois')).toContain('ombres');
  });
  it('« flou de bougé » = filé, pas fond flou', () => {
    const i = analyserTexte('un flou de bougé');
    expect(i).toContain('file');
    expect(i).not.toContain('fondFlou');
  });
});

describe('luminance', () => {
  it('scène uniforme : correction nulle, contraste faible', () => {
    const lum = new Float32Array(64 * 48).fill(0.18);
    const a = analyserLuminance(lum, 64, 48);
    expect(a.correctionIL).toBeCloseTo(0, 5);
    expect(a.contraste).toBe('faible');
  });
  it('sujet sombre au centre, ciel clair : correction négative, contraste fort', () => {
    const w = 64, h = 48;
    const lum = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
      lum[y * w + x] = d < 12 ? 0.01 : 0.9;
    }
    const a = analyserLuminance(lum, w, h);
    expect(a.correctionIL).toBeLessThan(-0.3);
    expect(a.contraste).toBe('fort');
  });
  it('même cercle en cadrage horizontal et vertical : moitié du petit côté', () => {
    const compter = (w: number, h: number) => {
      let n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dansCercle(x, y, w, h)) n++;
      return n;
    };
    expect(compter(192, 256)).toBe(compter(256, 192));
    expect(compter(192, 256) / (Math.PI * 48 * 48)).toBeCloseTo(1, 1);
  });
  it('seuils de contraste', () => {
    expect(niveauContraste(2.9)).toBe('faible');
    expect(niveauContraste(4)).toBe('moyen');
    expect(niveauContraste(5.5)).toBe('fort');
  });
});
