import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db, type Pellicule, type Vue } from '../db';
import { formatIL, formatVitesse, LIBELLES_INTENTION, type Resultat } from '../domain/exposure';
import type { Film } from '../domain/films';
import { isoConseille } from '../domain/iso';
import { objectifPar } from '../domain/lens';
import { FILTRES } from '../domain/presets';
import { enregistrerFichier } from '../lib/natif';
import { creerSauvegarde, restaurer } from '../lib/sauvegarde';
import { sceneDepuis, useApp } from '../store';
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
  const prochain = useLive(
    async () => (pelliculeId ? Math.max(0, ...(await db.vues.where('pelliculeId').equals(pelliculeId).toArray()).map((v) => v.numero)) + 1 : 1),
    [pelliculeId],
    1,
  );
  return { pellicule, nb, prochain };
}

export const nomAlbum = (p: Pellicule) => p.nom ?? `${p.filmNom}, ${new Date(p.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;

export async function creerAlbum(nom: string, film: Film): Promise<Pellicule> {
  const debut = new Date();
  const p: Pellicule = {
    nom: nom.trim() || `Album du ${debut.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`,
    filmId: film.id,
    filmNom: film.nom,
    iso: isoConseille(film),
    poses: 36,
    debut: debut.toISOString(),
  };
  return { ...p, id: (await db.pellicules.add(p)) as number };
}

/** Ajoute le réglage affiché à l'album ouvert ; renvoie le numéro et de quoi annuler. */
export async function noterVue(r: Resultat): Promise<{ numero: number; annuler: () => void } | null> {
  const { pelliculeId, photo, lumiere, intentions, filtreId } = useApp.getState();
  if (!pelliculeId) return null;
  const scene = sceneDepuis(photo, lumiere);
  return db.transaction('rw', db.pellicules, db.vues, async () => {
    const p = await db.pellicules.get(pelliculeId);
    if (!p) return null;
    const deja = await db.vues.where('pelliculeId').equals(pelliculeId).toArray();
    const numero = Math.max(0, ...deja.map((v) => v.numero)) + 1;
    const id = await db.vues.add({
      pelliculeId,
      numero,
      date: new Date().toISOString(),
      filmNom: p.filmNom,
      isoEff: r.isoEff,
      ouverture: r.couple.ouverture.label,
      vitesse: formatVitesse(r.couple),
      mode: r.mode,
      compensation: r.compensation,
      objectif: r.objectif.id,
      evScene: scene ? Math.round(scene.ev * 10) / 10 : NaN,
      intentions: intentions.map((i) => LIBELLES_INTENTION[i]),
      texte: '',
      filtre: (FILTRES.find((f) => f.id === filtreId) ?? FILTRES[0]).nom,
      note: '',
      miniature: photo?.miniature,
      synchronise: false,
    });
    return { numero, annuler: () => void db.vues.delete(id as number) };
  });
}

function position(): Promise<GeolocationPosition | null> {
  return new Promise((res) => {
    if (!('geolocation' in navigator)) return res(null);
    navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 8000, maximumAge: 60000 });
  });
}

/** Commentaire, lieu et numéro d'une vue déjà notée. */
export function FicheVue() {
  const { vueId, retour } = useApp();
  const vue = useLive(async () => (vueId ? db.vues.get(vueId) : undefined), [vueId], undefined as Vue | undefined);
  return vue ? <FormulaireVue key={vue.id} vue={vue} fermer={retour} /> : null;
}

function FormulaireVue({ vue, fermer }: { vue: Vue; fermer: () => void }) {
  const [numero, setNumero] = useState(String(vue.numero));
  const [note, setNote] = useState(vue.note);
  const [lieu, setLieu] = useState(vue.lieu ?? '');
  const [gps, setGps] = useState(vue.lat !== undefined && vue.lon !== undefined ? { lat: vue.lat, lon: vue.lon } : null);
  const [cherche, setCherche] = useState(false);
  return (
    <form
      className="col"
      onSubmit={async (e) => {
        e.preventDefault();
        await db.vues.update(vue.id!, {
          numero: parseInt(numero, 10) || vue.numero,
          note: note.trim(),
          lieu: lieu.trim() || undefined,
          lat: gps?.lat,
          lon: gps?.lon,
        });
        toast('Vue enregistrée');
        fermer();
      }}
    >
      <div className="entry nue">
        {vue.miniature ? <img src={vue.miniature} alt="" /> : <Icon name="film" size={32} color="var(--text-muted)" />}
        <Details v={vue} complet />
      </div>
      <label className="label" htmlFor="vue-note">Commentaire</label>
      <textarea id="vue-note" className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sujet, idée, remarque…" />
      <label className="label" htmlFor="vue-lieu">Lieu</label>
      <input id="vue-lieu" className="field" value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Ex. Bord du lac" />
      {gps ? (
        <div className="ligne">
          <span className="mono muted">{gps.lat.toFixed(4)}, {gps.lon.toFixed(4)}</span>
          <button type="button" className="link" onClick={() => setGps(null)}>Retirer la position</button>
        </div>
      ) : (
        <button
          type="button"
          className="btn small"
          disabled={cherche}
          onClick={async () => {
            setCherche(true);
            const p = await position();
            setCherche(false);
            if (p) setGps({ lat: p.coords.latitude, lon: p.coords.longitude });
            else toast('Position indisponible : écrivez le lieu');
          }}
        >
          {cherche ? 'Recherche…' : 'Ajouter ma position GPS'}
        </button>
      )}
      <div className="ligne">
        <label className="label" htmlFor="vue-numero">Vue n°</label>
        <input id="vue-numero" className="field mono court" inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))} />
      </div>
      <button type="submit" className="btn primary">Enregistrer</button>
    </form>
  );
}

// ---------- Export ----------

const COLONNES: (keyof Vue)[] = ['pelliculeId', 'numero', 'date', 'filmNom', 'isoEff', 'ouverture', 'vitesse', 'mode', 'compensation', 'objectif', 'evScene', 'filtre', 'intentions', 'texte', 'note', 'lieu', 'lat', 'lon'];

const jour = () => new Date().toISOString().slice(0, 10);

export async function sauvegarder() {
  await enregistrerFichier(`posemetre-sauvegarde-${jour()}.json`, await creerSauvegarde(), 'application/json');
}

export async function restaurerFichier(f: File | undefined) {
  if (!f) return;
  try {
    const { albums, vues } = await restaurer(await f.text());
    const s = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
    toast(albums || vues ? `Restauré : ${s(albums, 'album')}, ${s(vues, 'vue')}` : 'Tout est déjà là');
  } catch (e) {
    console.error(e);
    toast('Ce fichier n’est pas une sauvegarde du Posemètre');
  }
}

export async function exporterTableau() {
  const vues = await db.vues.orderBy('date').toArray();
  const esc = (x: unknown) => {
    const s = Array.isArray(x) ? x.join(' | ') : x === undefined || (typeof x === 'number' && isNaN(x)) ? '' : String(x);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lignes = [COLONNES.join(';'), ...vues.map((v) => COLONNES.map((c) => esc(v[c])).join(';'))];
  await enregistrerFichier(`posemetre-vues-${jour()}.csv`, '\uFEFF' + lignes.join('\n'), 'text/csv');
}

async function supprimerVue(v: Vue) {
  if (!window.confirm(`Supprimer la vue ${v.numero} de l’album ? Cette action est définitive.`)) return;
  await db.vues.delete(v.id!);
  toast(`Vue ${v.numero} supprimée`);
}

export async function supprimerAlbum(p: Pellicule, nb: number) {
  const detail = nb ? (nb > 1 ? ` et ses ${nb} vues` : ' et sa vue') : '';
  if (!window.confirm(`Supprimer l’album « ${nomAlbum(p)} »${detail} ? Cette action est définitive.`)) return false;
  await db.transaction('rw', db.vues, db.pellicules, async () => {
    await db.vues.where('pelliculeId').equals(p.id!).delete();
    await db.pellicules.delete(p.id!);
  });
  toast('Album supprimé');
  return true;
}

function Details({ v, complet }: { v: Vue; complet?: boolean }) {
  const infos = [
    complet && `ISO ${v.isoEff}`,
    new Date(v.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }),
    v.objectif && `${objectifPar(v.objectif).focale} mm`,
    (v.mode === 'A' || v.mode === 'B') && `Mode ${v.mode}`,
    v.compensation && `${formatIL(v.compensation)} IL`,
    ...v.intentions,
    v.filtre !== 'Aucun' && v.filtre,
  ].filter(Boolean);
  return (
    <span className="d">
      <span className="mono reglage-vue">{v.ouverture} · {v.vitesse}</span>
      {!complet && (v.note || v.lieu) && <span className="note">{[v.note, v.lieu].filter(Boolean).join(' · ')}</span>}
      <span className="muted">{infos.join(' · ')}</span>
    </span>
  );
}

/** Vues de l'album ouvert ; toucher une vue ouvre sa fiche. */
export function ListeVues() {
  const { pelliculeId, setVue, ouvrirFeuille } = useApp();
  const vues = useLive<Vue[] | null>(
    async () => (pelliculeId ? db.vues.where('pelliculeId').equals(pelliculeId).reverse().sortBy('numero') : []),
    [pelliculeId],
    null,
  );
  if (!vues) return null;
  if (!vues.length) return <p className="vide">Aucune vue pour l’instant. Prenez une photo de la scène pour obtenir vos réglages.</p>;
  return (
    <div className="entries">
      {vues.map((v) => (
        <div key={v.id} className="entry">
          <button
            type="button"
            className="ouvrir"
            aria-label={`Vue ${v.numero} : ${v.ouverture}, ${v.vitesse}`}
            onClick={() => {
              setVue(v.id!);
              ouvrirFeuille('vue');
            }}
          >
            <span className="n">{v.numero}</span>
            {v.miniature ? <img src={v.miniature} alt="" /> : <Icon name="film" size={32} color="var(--text-muted)" />}
            <Details v={v} />
          </button>
          <button type="button" className="icon-btn" aria-label={`Supprimer la vue ${v.numero}`} onClick={() => supprimerVue(v)}>
            <Icon name="trash" size={20} />
          </button>
        </div>
      ))}
    </div>
  );
}
