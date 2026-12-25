// Sauvegarde complète des albums (miniatures comprises) et restauration sans doublon.
import { db, type Pellicule, type Vue } from '../db';
import type { Film } from '../domain/films';
import { useApp } from '../store';

interface Sauvegarde {
  pellicules: Pellicule[];
  vues: Vue[];
  filmsPerso?: Film[];
}

export async function creerSauvegarde(): Promise<string> {
  const s: Sauvegarde = {
    pellicules: await db.pellicules.toArray(),
    vues: await db.vues.orderBy('date').toArray(),
    filmsPerso: useApp.getState().filmsPerso,
  };
  return JSON.stringify(s);
}

function lire(texte: string): Sauvegarde {
  const s = JSON.parse(texte) as Sauvegarde;
  const ok =
    Array.isArray(s?.pellicules) &&
    Array.isArray(s.vues) &&
    s.pellicules.every((p) => typeof p?.id === 'number' && typeof p.filmId === 'string' && typeof p.debut === 'string' && p.iso > 0 && p.poses > 0) &&
    s.vues.every((v) => typeof v?.pelliculeId === 'number' && typeof v.numero === 'number' && typeof v.date === 'string' && Array.isArray(v.intentions));
  if (!ok) throw new Error('format');
  return s;
}

/** Ajoute ce qui manque ; ne modifie ni ne supprime rien d'existant. */
export async function restaurer(texte: string): Promise<{ albums: number; vues: number }> {
  const s = lire(texte);
  const films = useApp.getState().filmsPerso;
  const nouveaux = (Array.isArray(s.filmsPerso) ? s.filmsPerso : []).filter((f) => !films.some((x) => x.id === f.id));
  const bilan = await db.transaction('rw', db.pellicules, db.vues, async () => {
    let albums = 0;
    let vues = 0;
    const presents = await db.pellicules.toArray();
    for (const { id, ...p } of s.pellicules) {
      let cible = presents.find((x) => x.debut === p.debut && x.filmId === p.filmId)?.id;
      if (cible === undefined) {
        cible = (await db.pellicules.add(p)) as number;
        albums++;
      }
      const dates = new Set((await db.vues.where('pelliculeId').equals(cible).toArray()).map((v) => v.date));
      for (const { id: _, ...v } of s.vues.filter((x) => x.pelliculeId === id && !dates.has(x.date))) {
        await db.vues.add({ ...v, pelliculeId: cible, evScene: v.evScene ?? NaN });
        vues++;
      }
    }
    return { albums, vues };
  });
  if (nouveaux.length) useApp.setState({ filmsPerso: [...films, ...nouveaux] });
  return bilan;
}
