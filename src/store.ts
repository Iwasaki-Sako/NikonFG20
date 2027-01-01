import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { db, type Pellicule } from './db';
import type { Compensation, Mode } from './domain/compensation';
import { calculer, type Entree, type Impose, type Intention, type Resultat } from './domain/exposure';
import { FILMS, FILM_DEFAUT_ID, type Film } from './domain/films';
import { ecartIso, isoConseille } from './domain/iso';
import { objectifPar, type Objectif, type ObjectifId } from './domain/lens';
import { deFile } from './domain/file';
import { aLaLampe, deLightpainting, deNuit, estNuit, LUMIERES_NUIT, poseVoulue, SITUATIONS_NUIT, trepiedVoulu } from './domain/nuit';
import { FILTRES, PRESETS_IL, type Lumiere } from './domain/presets';
import { glisser } from './lib/glisse';
import type { PhotoAnalysee } from './lib/image';

export type Etape = 'albums' | 'nom' | 'film' | 'album' | 'photo' | 'reglages';
export type Feuille = '' | 'iso' | 'conseils' | 'lumiere' | 'image' | 'vue' | 'renommer';

interface Etat {
  etape: Etape;
  feuille: Feuille;
  /** nom saisi pour l'album en cours de création, null hors création */
  nomNeuf: string | null;
  photo: PhotoAnalysee | null;
  lumiere: Lumiere;
  /** film et ISO de l'album ouvert */
  filmId: string;
  iso: number | null;
  filmsPerso: Film[];
  intentions: Intention[];
  mainLevee: boolean;
  /** objectif monté, gardé d'une photo et d'un album à l'autre */
  objectifId: ObjectifId;
  impose: Impose;
  mode: Mode;
  /** mode à reprendre en quittant le mode B */
  modeAvant: Mode;
  /** remise à zéro à chaque nouvelle photo */
  compensation: Compensation;
  filtreId: string;
  /** album ouvert */
  pelliculeId: number | null;
  vueId: number | null;

  aller: (e: Etape) => void;
  ouvrirFeuille: (f: Feuille) => void;
  retour: () => void;
  /** depuis les réglages : directement aux vues de l'album */
  retourAlbum: () => void;
  setNomNeuf: (n: string | null) => void;
  setPhoto: (p: PhotoAnalysee | null) => void;
  setLumiere: (l: Lumiere) => void;
  setIso: (iso: number) => void;
  ajouterFilm: (f: Film) => void;
  choisirIntention: (i: Intention | null) => void;
  setMainLevee: (v: boolean) => void;
  setObjectif: (id: ObjectifId) => void;
  imposer: (i: Impose) => void;
  setMode: (m: Mode) => void;
  setCompensation: (c: Compensation) => void;
  setFiltre: (id: string) => void;
  ouvrirAlbum: (p: Pellicule | null) => void;
  setVue: (id: number) => void;
}

/** Entrée d'historique : le bouton retour d'Android suit les écrans et ferme les feuilles. */
export interface EtatHistorique {
  etape: Etape;
  feuille: Feuille;
  prof: number;
}

const PARENT: Record<Etape, Etape> = { albums: 'albums', nom: 'albums', film: 'nom', album: 'albums', photo: 'album', reglages: 'photo' };
/** Place dans le parcours : aller vers un rang plus grand, c'est avancer. */
const RANG: Record<Etape, number> = { albums: 0, nom: 1, film: 2, album: 2, photo: 3, reglages: 4 };
const profondeur = () => (history.state as EtatHistorique | null)?.prof ?? 0;

const kvStorage: StateStorage = {
  getItem: async (name) => (await db.kv.get(name))?.value ?? null,
  setItem: async (name, value) => {
    await db.kv.put({ key: name, value });
  },
  removeItem: async (name) => {
    await db.kv.delete(name);
  },
};

function photoDeNuit(p: PhotoAnalysee | null): boolean {
  if (!p || p.ev100Exif === null) return false;
  return estNuit({ ev: p.ev100Exif + p.correctionIL, heure: new Date(p.date).getHours(), hautes: p.hautesLumieres, ombres: p.ombres });
}

/** Un résultat souhaité entraîne le mode B et le trépied s'il en a besoin, et les rend en partant. */
function choisir(i: Intention | null, s: Etat) {
  const avant = s.intentions[0];
  // « Lumières qui dansent » se fait à la main, jamais en B ; un filé non plus
  const danse = i === 'lpDanse';
  const mode = poseVoulue(i) ? 'B' : (danse || deFile(i) || poseVoulue(avant)) && s.mode === 'B' ? s.modeAvant : s.mode;
  return {
    intentions: i ? [i] : [],
    mode,
    modeAvant: s.mode === 'B' ? s.modeAvant : s.mode,
    mainLevee: trepiedVoulu(i) ? false : danse || trepiedVoulu(avant) ? true : s.mainLevee,
  };
}

/** Nuit reconnue : « Nuit et lumière » se choisit seul, sauf si un effet possible la nuit est déjà choisi. En pleine lumière, il s'efface. */
function apresLumiere(ev: number | null, nuit: boolean, s: Etat) {
  const i = s.intentions[0];
  if (nuit && !deNuit(i) && !deLightpainting(i) && !deFile(i)) return choisir(SITUATIONS_NUIT[0], s);
  if (ev !== null && ev >= 11 && deNuit(i)) return choisir(null, s);
  return {};
}

export const useApp = create<Etat>()(
  persist(
    (set, get) => ({
      etape: 'albums',
      feuille: '',
      nomNeuf: null,
      photo: null,
      lumiere: 'auto',
      filmId: FILM_DEFAUT_ID,
      iso: null,
      filmsPerso: [],
      intentions: [],
      mainLevee: true,
      objectifId: '50',
      impose: null,
      mode: 'M',
      modeAvant: 'M',
      compensation: 0,
      filtreId: 'aucun',
      pelliculeId: null,
      vueId: null,

      aller: (etape) => {
        history.pushState({ etape, feuille: '', prof: profondeur() + 1 } satisfies EtatHistorique, '');
        montrer({ etape, feuille: '' });
        window.scrollTo(0, 0);
      },
      ouvrirFeuille: (feuille) => {
        // d'une feuille à l'autre : le retour ferme tout d'un coup
        if (get().feuille) history.replaceState({ etape: get().etape, feuille, prof: profondeur() } satisfies EtatHistorique, '');
        else history.pushState({ etape: get().etape, feuille, prof: profondeur() + 1 } satisfies EtatHistorique, '');
        set({ feuille });
      },
      retour: () => {
        if (profondeur() > 0) return history.back();
        const etape = get().feuille ? get().etape : PARENT[get().etape];
        history.replaceState({ etape, feuille: '', prof: 0 } satisfies EtatHistorique, '');
        montrer({ etape, feuille: '' });
      },
      // historique : … album (ou choix du film, converti en album), photo, réglages
      retourAlbum: () => {
        if (profondeur() > 1) return history.go(-2);
        history.replaceState({ etape: 'album', feuille: '', prof: 0 } satisfies EtatHistorique, '');
        montrer({ etape: 'album', feuille: '' });
      },
      setNomNeuf: (nomNeuf) => set({ nomNeuf }),
      // sans EXIF, « auto » ne donne aucune lumière : l'écran demande de la choisir
      setPhoto: (photo) => set({ photo, impose: null, compensation: 0, lumiere: 'auto', ...apresLumiere(photo?.ev100Exif == null ? null : photo.ev100Exif + photo.correctionIL, photoDeNuit(photo), get()) }),
      setLumiere: (lumiere) =>
        set({ lumiere, impose: null, ...apresLumiere(sceneDepuis(get().photo, lumiere)?.ev ?? null, lumiere === 'auto' ? photoDeNuit(get().photo) : LUMIERES_NUIT.includes(lumiere), get()) }),
      setIso: (iso) => {
        set({ iso, impose: null });
        const id = get().pelliculeId;
        if (id) void db.pellicules.update(id, { iso });
      },
      ajouterFilm: (f) => set({ filmsPerso: [...get().filmsPerso, f] }),
      choisirIntention: (i) => set({ impose: null, ...choisir(i, get()), ...((i === 'silhouette' || aLaLampe(i)) && { compensation: 0 as const }) }),
      setMainLevee: (mainLevee) => set({ mainLevee, impose: null }),
      setObjectif: (objectifId) => set({ objectifId, impose: null }),
      imposer: (impose) => set({ impose }),
      setMode: (mode) => {
        const avant = get().mode;
        if (mode === avant) return;
        const enB = mode === 'B';
        set({ mode, ...(enB && { modeAvant: avant, mainLevee: false }), ...((enB || avant === 'B') && { impose: null }) });
      },
      setCompensation: (compensation) => set({ compensation }),
      setFiltre: (filtreId) => set({ filtreId, impose: null }),
      ouvrirAlbum: (p) =>
        set(p ? { pelliculeId: p.id!, filmId: p.filmId, iso: p.iso, impose: null } : { pelliculeId: null, photo: null }),
      setVue: (vueId) => set({ vueId }),
    }),
    {
      name: 'parcours',
      version: 2,
      // v0 : push → v1 : ISO manuel → v2 : albums, une seule intention, plus de texte libre
      migrate: (ancien) => {
        const a = ancien as Partial<Etat>;
        return {
          filmsPerso: a.filmsPerso ?? [],
          mainLevee: a.mainLevee ?? true,
          filtreId: a.filtreId ?? 'aucun',
          photo: a.photo ?? null,
          etape: 'albums',
        } as unknown as Etat;
      },
      storage: createJSONStorage(() => kvStorage),
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as Partial<Etat>,
    },
  ),
);

/** Change d'écran avec la transition glissée. */
export function montrer(maj: Partial<Etat> & { etape: Etape }) {
  glisser(RANG[maj.etape] - RANG[useApp.getState().etape], () => useApp.setState(maj));
}

// ---------- Sélecteurs ----------

export function tousLesFilms(perso: Film[]): Film[] {
  return [...FILMS, ...perso];
}

export function useFilm(): Film {
  const filmId = useApp((s) => s.filmId);
  const perso = useApp((s) => s.filmsPerso);
  return tousLesFilms(perso).find((f) => f.id === filmId) ?? FILMS[0];
}

/** Objectif monté sur le FG-20. */
export function useObjectif(): Objectif {
  return objectifPar(useApp((s) => s.objectifId));
}

/** ISO à régler sur la molette : choix manuel, sinon celui conseillé pour la pellicule. */
export function useIso(): number {
  const film = useFilm();
  const iso = useApp((s) => s.iso);
  return iso ?? isoConseille(film);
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

/** Tout ce que le moteur doit savoir, null tant que la lumière est inconnue. */
export function useEntree(): Entree | null {
  const scene = useScene();
  const film = useFilm();
  const iso = useIso();
  const s = useApp();
  if (!scene) return null;
  const filtre = FILTRES.find((f) => f.id === s.filtreId) ?? FILTRES[0];
  return {
    evScene: scene.ev,
    film,
    push: ecartIso(film, iso),
    intentions: s.intentions,
    mainLevee: s.mainLevee,
    objectif: objectifPar(s.objectifId),
    facteurFiltre: filtre.facteur,
    impose: s.impose,
    contraste: s.photo?.contraste,
    mode: s.mode,
    compensation: s.compensation,
  };
}

export function useResultat(): Resultat | null {
  const e = useEntree();
  return e && calculer(e);
}

export function formatEV(ev: number): string {
  return `IL ${(Math.round(ev * 10) / 10).toString().replace('.', ',')}`;
}
