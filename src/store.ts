import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { db } from './db';
import { calculer, type Impose, type Intention, type Resultat } from './domain/exposure';
import { FILMS, FILM_DEFAUT_ID, type Film } from './domain/films';
import { FILTRES, PRESETS_IL, type Lumiere } from './domain/presets';
import { analyserTexte } from './domain/text';
import type { PhotoAnalysee } from './lib/image';

export type Etape = 'capture' | 'galerie' | 'film' | 'intention' | 'resultat' | 'carnet';

interface Etat {
  etape: Etape;
  photo: PhotoAnalysee | null;
  lumiere: Lumiere;
  filmId: string;
  push: number;
  filmsPerso: Film[];
  texte: string;
  intentions: Intention[];
  /** intentions cochées par l'analyse du texte */
  auto: Intention[];
  /** intentions décochées à la main alors que le texte les suggère */
  decochees: Intention[];
  mainLevee: boolean;
  impose: Impose;
  filtreId: string;
  pelliculeId: number | null;
  gps: boolean;

  aller: (e: Etape, historique?: boolean) => void;
  setPhoto: (p: PhotoAnalysee | null) => void;
  setLumiere: (l: Lumiere) => void;
  setFilm: (id: string) => void;
  setPush: (p: number) => void;
  ajouterFilm: (f: Film) => void;
  setTexte: (t: string) => void;
  basculer: (i: Intention) => void;
  setMainLevee: (v: boolean) => void;
  imposer: (i: Impose) => void;
  setFiltre: (id: string) => void;
  setPellicule: (id: number | null) => void;
  setGps: (v: boolean) => void;
}

const kvStorage: StateStorage = {
  getItem: async (name) => (await db.kv.get(name))?.value ?? null,
  setItem: async (name, value) => {
    await db.kv.put({ key: name, value });
  },
  removeItem: async (name) => {
    await db.kv.delete(name);
  },
};

export const useApp = create<Etat>()(
  persist(
    (set, get) => ({
      etape: 'capture',
      photo: null,
      lumiere: 'auto',
      filmId: FILM_DEFAUT_ID,
      push: 0,
      filmsPerso: [],
      texte: '',
      intentions: [],
      auto: [],
      decochees: [],
      mainLevee: true,
      impose: null,
      filtreId: 'aucun',
      pelliculeId: null,
      gps: false,

      aller: (etape, historique = true) => {
        if (historique && etape !== get().etape) history.pushState({ etape }, '');
        set({ etape });
        window.scrollTo(0, 0);
      },
      setPhoto: (photo) =>
        set({
          photo,
          impose: null,
          // avec EXIF : « Auto » ; sans EXIF : la lumière reste à choisir (sélecteur obligatoire)
          lumiere: photo && photo.ev100Exif !== null ? 'auto' : get().lumiere,
        }),
      setLumiere: (lumiere) => set({ lumiere, impose: null }),
      setFilm: (filmId) => set({ filmId, impose: null, push: 0 }),
      setPush: (push) => set({ push, impose: null }),
      ajouterFilm: (f) => set({ filmsPerso: [...get().filmsPerso, f], filmId: f.id, push: 0 }),
      setTexte: (texte) => {
        const { intentions, auto, decochees } = get();
        const nouv = analyserTexte(texte);
        const manuelles = intentions.filter((i) => !auto.includes(i));
        const res = new Set<Intention>(manuelles);
        for (const i of nouv) if (!decochees.includes(i)) res.add(i);
        set({ texte, auto: nouv, intentions: [...res], decochees: decochees.filter((d) => nouv.includes(d)), impose: null });
      },
      basculer: (i) => {
        const { intentions, auto, decochees } = get();
        if (intentions.includes(i)) {
          set({
            intentions: intentions.filter((x) => x !== i),
            decochees: auto.includes(i) ? [...decochees, i] : decochees,
            impose: null,
          });
        } else {
          set({ intentions: [...intentions, i], decochees: decochees.filter((x) => x !== i), impose: null });
        }
      },
      setMainLevee: (mainLevee) => set({ mainLevee }),
      imposer: (impose) => set({ impose }),
      setFiltre: (filtreId) => set({ filtreId }),
      setPellicule: (pelliculeId) => set({ pelliculeId }),
      setGps: (gps) => set({ gps }),
    }),
    {
      name: 'parcours',
      storage: createJSONStorage(() => kvStorage),
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as Partial<Etat>,
    },
  ),
);

// ---------- Sélecteurs ----------

export function tousLesFilms(perso: Film[]): Film[] {
  return [...FILMS, ...perso];
}

export function useFilm(): Film {
  const filmId = useApp((s) => s.filmId);
  const perso = useApp((s) => s.filmsPerso);
  return tousLesFilms(perso).find((f) => f.id === filmId) ?? FILMS[0];
}

export interface Scene {
  ev: number;
  source: 'exif' | 'preset';
  fiable: boolean;
}

export function sceneDepuis(photo: PhotoAnalysee | null, lumiere: Lumiere): Scene | null {
  if (lumiere !== 'auto') return { ev: PRESETS_IL[lumiere], source: 'preset', fiable: true };
  if (photo && photo.ev100Exif !== null) {
    return { ev: photo.ev100Exif + photo.correctionIL, source: 'exif', fiable: photo.fiable };
  }
  return null;
}

export function useScene(): Scene | null {
  const photo = useApp((s) => s.photo);
  const lumiere = useApp((s) => s.lumiere);
  return sceneDepuis(photo, lumiere);
}

export function useResultat(): Resultat | null {
  const scene = useScene();
  const film = useFilm();
  const s = useApp();
  if (!scene) return null;
  const filtre = FILTRES.find((f) => f.id === s.filtreId) ?? FILTRES[0];
  return calculer({
    evScene: scene.ev,
    film,
    push: s.push,
    intentions: s.intentions,
    mainLevee: s.mainLevee,
    facteurFiltre: filtre.facteur,
    paysageLointain: /paysage|lointain|montagne|horizon/i.test(s.texte),
    impose: s.impose,
    contraste: s.photo?.contraste,
  });
}

export function formatEV(ev: number): string {
  return `IL ${(Math.round(ev * 10) / 10).toString().replace('.', ',')}`;
}
