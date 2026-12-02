// 6.5 Analyse locale du texte libre → intentions.
import type { Intention } from './exposure';

export function normaliser(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MOTS: [Intention, string[]][] = [
  ['fondFlou', ['flou', 'bokeh', 'detacher', 'detache', 'portrait']],
  ['toutNet', ['net', 'nette', 'nettete', 'paysage', 'profondeur de champ']],
  ['figer', ['figer', 'fige', 'mouvement', 'sport', 'vague', 'enfant qui court', 'course']],
  ['file', ['file', 'bouge', 'cascade soyeuse', 'soyeux', 'soyeuse']],
  ['silhouette', ['contre-jour', 'contre jour', 'silhouette']],
  ['ombres', ['ombres', 'sous-bois', 'sous bois', 'details sombres', 'detail sombre']],
  ['ciel', ['ciel', 'nuage', 'ne pas bruler', 'pas cramer']],
  ['grain', ['grain', 'granuleux']],
];

/** Mots qui annulent « flou » (ex. « flou de bougé » = filé, pas fond flou). */
const EXCEPTIONS: [RegExp, Intention][] = [[/flou de bouge/, 'fondFlou']];

export function analyserTexte(texte: string): Intention[] {
  const t = ` ${normaliser(texte)} `;
  const out = new Set<Intention>();
  for (const [intention, mots] of MOTS) {
    for (const m of mots) {
      // début de mot, préfixe autorisé (vague → vagues, nuage → nuages)
      const re = new RegExp(`(^|[^a-z])${m.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}`);
      if (re.test(t)) {
        out.add(intention);
        break;
      }
    }
  }
  for (const [re, retirer] of EXCEPTIONS) {
    if (re.test(t)) {
      const sansException = t.replace(re, ' ');
      if (!/(^|[^a-z])(flou|bokeh|detach|portrait)/.test(sansException)) out.delete(retirer);
      out.add('file');
    }
  }
  return [...out];
}
