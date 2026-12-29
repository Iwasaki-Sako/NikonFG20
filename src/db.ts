import Dexie, { type EntityTable } from 'dexie';
import type { ObjectifId } from './domain/lens';
import type { PhotoAnalysee } from './lib/image';

export interface KV {
  key: string;
  value: string;
}

/** Un album = une pellicule. */
export interface Pellicule {
  id?: number;
  /** absent sur les pellicules créées avant les albums */
  nom?: string;
  filmId: string;
  filmNom: string;
  iso: number;
  poses: number;
  debut: string;
}

export interface Vue {
  id?: number;
  pelliculeId: number;
  numero: number;
  date: string;
  filmNom: string;
  isoEff: number;
  ouverture: string;
  vitesse: string;
  /** absents sur les vues notées avant le mode A */
  mode?: 'A' | 'M' | 'B';
  compensation?: number;
  /** absent sur les vues notées avant le choix de l'objectif : 50 mm */
  objectif?: ObjectifId;
  evScene: number;
  intentions: string[];
  texte: string;
  filtre: string;
  note: string;
  lieu?: string;
  miniature?: string;
  lat?: number;
  lon?: number;
  /** réservé à la synchronisation (hors v1) */
  synchronise: boolean;
}

/** Fichier d'origine, octet pour octet : c'est lui qui est affiché (la miniature ne sert qu'aux listes). */
export interface Original {
  id: string;
  blob: Blob;
}

export const db = new Dexie('posemetre-fg20') as Dexie & {
  kv: EntityTable<KV, 'key'>;
  photos: EntityTable<PhotoAnalysee, 'id'>;
  originaux: EntityTable<Original, 'id'>;
  pellicules: EntityTable<Pellicule, 'id'>;
  vues: EntityTable<Vue, 'id'>;
};

db.version(1).stores({
  kv: 'key',
  photos: 'id, ajoutee',
  pellicules: '++id',
  vues: '++id, pelliculeId, date',
});

db.version(2).stores({ originaux: 'id' });

/** Interface de synchronisation prévue (non implémentée en v1). */
export interface SynchroCarnet {
  envoyer(vues: Vue[]): Promise<void>;
}
