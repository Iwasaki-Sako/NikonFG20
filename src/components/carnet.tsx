import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db, type Pellicule, type Vue } from '../db';
import { formatVitesse, LIBELLES_INTENTION, type Resultat } from '../domain/exposure';
import { FILTRES } from '../domain/presets';
import { useApp, useFilm, useScene } from '../store';
import { Icon, toast } from './ui';

export function useLive<T>(q: () => Promise<T>, deps: unknown[], init: T): T {
  const [v, setV] = useState<T>(init);
  useEffect(() => {
    const sub = liveQuery(q).subscribe({ next: setV, error: console.error });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}

export function usePellicule() {
  const pelliculeId = useApp((s) => s.pelliculeId);
  const pellicule = useLive<Pellicule | undefined>(
    async () => (pelliculeId ? db.pellicules.get(pelliculeId) : undefined),
    [pelliculeId],
    undefined,
  );
  const nb = useLive(async () => (pelliculeId ? db.vues.where('pelliculeId').equals(pelliculeId).count() : 0), [pelliculeId], 0);
  return { pellicule, nb };
}

export async function nouvellePellicule(filmId: string, filmNom: string, iso: number): Promise<number> {
  const id = await db.pellicules.add({ filmId, filmNom, iso, poses: 36, debut: new Date().toISOString() });
  useApp.getState().setPellicule(id as number);
  return id as number;
}

function position(): Promise<GeolocationPosition | null> {
  return new Promise((res) => {
    if (!('geolocation' in navigator)) return res(null);
    navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 6000, maximumAge: 60000 });
  });
}

/** Formulaire « Noter la vue » (vue n°, filtre, note). */
export function CarnetForm({ r, onSaved }: { r: Resultat; onSaved?: () => void }) {
  const film = useFilm();
  const scene = useScene();
  const { photo, texte, intentions, filtreId, setFiltre, gps, setGps, push } = useApp();
  const { pellicule, nb } = usePellicule();
  const [numero, setNumero] = useState<string>('');
  const [note, setNote] = useState('');
  const prochain = nb + 1;
  const autreFilm = pellicule && pellicule.filmId !== film.id;

  const enregistrer = async () => {
    let pid = pellicule?.id;
    if (!pid || autreFilm) pid = await nouvellePellicule(film.id, film.nom, film.iso * Math.pow(2, push));
    const pos = gps ? await position() : null;
    const filtre = FILTRES.find((f) => f.id === filtreId) ?? FILTRES[0];
    const vue: Vue = {
      pelliculeId: pid,
      numero: parseInt(numero, 10) || prochain,
      date: new Date().toISOString(),
      filmNom: film.nom,
      isoEff: r.isoEff,
      ouverture: r.couple.ouverture.label,
      vitesse: formatVitesse(r.couple),
      evScene: scene ? Math.round(scene.ev * 10) / 10 : NaN,
      intentions: intentions.map((i) => LIBELLES_INTENTION[i]),
      texte,
      filtre: filtre.nom,
      note,
      miniature: photo?.miniature,
      lat: pos?.coords.latitude,
      lon: pos?.coords.longitude,
      synchronise: false,
    };
    await db.vues.add(vue);
    setNumero('');
    setNote('');
    toast(`Vue ${vue.numero} notée`);
    onSaved?.();
  };

  return (
    <div className="card">
      <span className="label">Carnet de prise de vue</span>
      <div className="grid2">
        <div className="col" style={{ gap: 6 }}>
          <label htmlFor="vue" className="muted" style={{ fontSize: 12 }}>Vue n°</label>
          <input
            id="vue"
            className="field mono"
            inputMode="numeric"
            value={numero}
            placeholder={`${prochain} / ${pellicule?.poses ?? 36}`}
            onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div className="col" style={{ gap: 6 }}>
          <label htmlFor="filtre" className="muted" style={{ fontSize: 12 }}>Filtre</label>
          <select id="filtre" className="field" value={filtreId} onChange={(e) => setFiltre(e.target.value)}>
            {FILTRES.map((f) => (
              <option key={f.id} value={f.id}>{f.nom}</option>
            ))}
          </select>
        </div>
      </div>
      <label htmlFor="note" className="muted" style={{ fontSize: 12 }}>Note</label>
      <input id="note" className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lieu, sujet, remarque…" />
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 13 }}>
        <input type="checkbox" checked={gps} onChange={(e) => setGps(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} />
        Ajouter la position GPS
      </label>
      {autreFilm && (
        <span style={{ fontSize: 12, color: 'var(--warn-text)' }}>
          Film différent de la pellicule en cours : une nouvelle pellicule sera ouverte.
        </span>
      )}
      <span className="muted" style={{ fontSize: 12 }}>Enregistré sur le téléphone, synchronisé dès que le réseau revient.</span>
      <button type="button" className="btn primary" onClick={enregistrer}>
        Noter la vue
      </button>
    </div>
  );
}

// ---------- Export ----------

function telecharger(nom: string, contenu: string, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const COLONNES: (keyof Vue)[] = ['pelliculeId', 'numero', 'date', 'filmNom', 'isoEff', 'ouverture', 'vitesse', 'evScene', 'filtre', 'intentions', 'texte', 'note', 'lat', 'lon'];

export async function exporter(format: 'json' | 'csv') {
  const vues = await db.vues.orderBy('date').toArray();
  const pellicules = await db.pellicules.toArray();
  const jour = new Date().toISOString().slice(0, 10);
  if (format === 'json') {
    const sansImages = vues.map(({ miniature, ...v }) => (void miniature, v));
    telecharger(`carnet-fg20-${jour}.json`, JSON.stringify({ pellicules, vues: sansImages }, null, 2), 'application/json');
  } else {
    const esc = (x: unknown) => {
      const s = Array.isArray(x) ? x.join(' | ') : x === undefined || (typeof x === 'number' && isNaN(x)) ? '' : String(x);
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lignes = [COLONNES.join(';'), ...vues.map((v) => COLONNES.map((c) => esc(v[c])).join(';'))];
    telecharger(`carnet-fg20-${jour}.csv`, '﻿' + lignes.join('\n'), 'text/csv');
  }
}

export function ListeVues() {
  const pelliculeId = useApp((s) => s.pelliculeId);
  const vues = useLive(
    async () => (pelliculeId ? db.vues.where('pelliculeId').equals(pelliculeId).reverse().sortBy('numero') : []),
    [pelliculeId],
    [] as Vue[],
  );
  if (!vues.length) return <p className="muted" style={{ margin: 0, fontSize: 14 }}>Aucune vue notée sur cette pellicule.</p>;
  return (
    <div className="entries">
      {vues.map((v) => (
        <div key={v.id} className="entry">
          <span className="n">{v.numero}</span>
          {v.miniature ? <img src={v.miniature} alt="" /> : <Icon name="film" size={32} color="var(--text-muted)" />}
          <div className="d">
            <div className="mono">
              {v.ouverture} · {v.vitesse} · ISO {v.isoEff}
            </div>
            <div className="muted">
              {new Date(v.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
              {v.filtre !== 'Aucun' ? ` · ${v.filtre}` : ''}
              {v.note ? ` · ${v.note}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
