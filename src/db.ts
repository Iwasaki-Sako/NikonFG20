import Dexie, { type EntityTable } from 'dexie';
import type { PhotoAnalysee } from './lib/image';

export interface KV {
  key: string;
  value: string;
}

export interface Pellicule {
  id?: number;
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
  evScene: number;
  intentions: string[];
  texte: string;
  filtre: string;
  note: string;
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
