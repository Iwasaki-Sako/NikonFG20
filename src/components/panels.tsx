import { useState } from 'react';
import { LIBELLES_INTENTION, ORDRE_INTENTIONS } from '../domain/exposure';
import { adequation, filmPersonnalise, LIBELLES_TYPE, type TypeFilm } from '../domain/films';
import { OBJECTIF } from '../domain/lens';
import { LIBELLES_LUMIERE, PRESETS_IL, type Lumiere } from '../domain/presets';
import { avisIso, borneIso, isosPour } from '../domain/iso';
import { formatEV, tousLesFilms, useApp, useFilm, useIso, useScene } from '../store';
import { Icon, Seg, Warn } from './ui';

// ---------- Film ----------

/** Molette ASA : ISO libre, avec retour sur l'écart à la pellicule. */
export function IsoPanel() {
  const film = useFilm();
  const iso = useIso();
  const setIso = useApp((s) => s.setIso);
  const conseille = borneIso(film.iso);
  // un ISO migré d'une ancienne version peut être hors échelle : on l'affiche quand même
  const valeurs = [...new Set([...isosPour(film), iso])].sort((x, y) => x - y);
  const i = valeurs.indexOf(iso);
  const avis = avisIso(film, iso);
  const choisir = (v: number) => setIso(v === conseille ? null : v);
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
        <label className="label" htmlFor="iso-molette">ISO (molette ASA)</label>
        {iso !== conseille && (
          <button type="button" className="link" onClick={() => setIso(null)}>Revenir à {conseille}</button>
        )}
      </div>
      <div className="iso-row">
        <button type="button" className="btn small" aria-label="ISO inférieur" disabled={i <= 0} onClick={() => choisir(valeurs[i - 1])}>−</button>
        <select id="iso-molette" className="field mono" value={iso} onChange={(e) => choisir(Number(e.target.value))}>
          {valeurs.map((v) => (
            <option key={v} value={v}>{v === conseille ? `${v} (conseillé)` : v}</option>
          ))}
        </select>
        <button type="button" className="btn small" aria-label="ISO supérieur" disabled={i >= valeurs.length - 1} onClick={() => choisir(valeurs[i + 1])}>+</button>
      </div>
      <p className={`iso-avis ${avis.niveau}`} role="status">{avis.message}</p>
    </div>
  );
}

type Filtre = 'tous' | TypeFilm;

export function FilmPanel({ compact = false }: { compact?: boolean }) {
  const { filmId, setFilm, filmsPerso, ajouterFilm } = useApp();
  const { mainLevee, photo } = useApp();
  const scene = useScene();
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [iso, setIso] = useState('400');
  const [type, setType] = useState<TypeFilm>('nb');
  const films = tousLesFilms(filmsPerso);
  const liste = films.filter((f) => filtre === 'tous' || f.type === filtre);

  return (
    <div className="col" style={{ gap: 12 }}>
      {!compact && (
        <Seg<Filtre>
          label="Filtrer les films"
          value={filtre}
          onChange={setFiltre}
          options={[
            { v: 'tous', label: 'Tous' },
            { v: 'nb', label: 'N&B' },
            { v: 'couleur', label: 'Couleur' },
            { v: 'diapo', label: 'Diapo' },
          ]}
        />
      )}
      {compact ? (
        <div className="chips" role="group" aria-label="Film chargé">
          {films.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={f.id === filmId} onClick={() => setFilm(f.id)}>
              {f.nom}
            </button>
          ))}
        </div>
      ) : (
        <div className="film-list" role="group" aria-label="Film chargé">
          {liste.map((f) => {
            const a = scene ? adequation(f, scene.ev, mainLevee, photo?.contraste) : null;
            return (
            <button key={f.id} type="button" className="film" aria-pressed={f.id === filmId} onClick={() => setFilm(f.id)}>
              <span className={`iso-pill ${f.type}`}>{f.plage ? `${f.plage.min}–${f.plage.max}` : f.iso}</span>
              <span className="meta">
                <div className="nom">{f.nom}</div>
                <div className="lat">
                  {LIBELLES_TYPE[f.type]} · {f.caractere ?? `latitude ${f.latitude}`}
                </div>
                {a && a.niveau !== 'ok' && <div className="lat" style={{ color: 'var(--warn-text)' }}>{a.message}</div>}
              </span>
            </button>
            );
          })}
        </div>
      )}

      {ajout ? (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            const n = parseInt(iso, 10);
            if (!nom.trim() || !(n >= 6 && n <= 6400)) return;
            ajouterFilm(filmPersonnalise(nom.trim(), n, type));
            setAjout(false);
            setNom('');
          }}
        >
          <label className="label" htmlFor="film-nom">Nom du film</label>
          <input id="film-nom" className="field" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Kentmere 400" required />
          <div className="grid2">
            <div className="col" style={{ gap: 6 }}>
              <label className="label" htmlFor="film-iso">ISO</label>
              <input id="film-iso" className="field mono" inputMode="numeric" value={iso} onChange={(e) => setIso(e.target.value)} />
            </div>
            <div className="col" style={{ gap: 6 }}>
              <label className="label" htmlFor="film-type">Type</label>
              <select id="film-type" className="field" value={type} onChange={(e) => setType(e.target.value as TypeFilm)}>
                <option value="nb">N&B</option>
                <option value="couleur">Couleur</option>
                <option value="diapo">Diapo</option>
              </select>
            </div>
          </div>
          <div className="grid2">
            <button type="button" className="btn small" onClick={() => setAjout(false)}>Annuler</button>
            <button type="submit" className="btn small primary">Ajouter</button>
          </div>
        </form>
      ) : (
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setAjout(true)}>
          + Ajouter un film personnalisé
        </button>
      )}

      <IsoPanel />
    </div>
  );
}

// ---------- Rendu souhaité ----------

export function IntentionPanel() {
  const { texte, setTexte, intentions, basculer, auto } = useApp();
  return (
    <div className="col">
      <div className="col" style={{ gap: 8 }}>
        <label className="label" htmlFor="desc">Décrivez le résultat souhaité</label>
        <textarea
          id="desc"
          className="field"
          rows={3}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Ex. portrait, fond flou, ciel préservé"
        />
      </div>
      <div className="col" style={{ gap: 8 }}>
        <span className="label">Intentions rapides</span>
        <div className="chips">
          {ORDRE_INTENTIONS.map((i) => (
            <button key={i} type="button" className="chip" aria-pressed={intentions.includes(i)} onClick={() => basculer(i)}>
              {LIBELLES_INTENTION[i]}
              {auto.includes(i) && intentions.includes(i) && <span className="sr-only"> (détecté dans le texte)</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="col" style={{ gap: 8 }}>
        <span className="label">Objectif</span>
        <span className="badge plain" style={{ alignSelf: 'flex-start', minHeight: 40 }}>
          {OBJECTIF.nom}
        </span>
      </div>
    </div>
  );
}

// ---------- Prise de vue (affichée sous la photo) ----------

export function PriseDeVue() {
  const { mainLevee, setMainLevee } = useApp();
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="label">Prise de vue</span>
      <Seg<boolean>
        label="Prise de vue"
        value={mainLevee}
        onChange={setMainLevee}
        options={[
          { v: true, label: 'Main levée' },
          { v: false, label: 'Trépied' },
        ]}
      />
    </div>
  );
}

// ---------- Lumière sur place ----------

export function LightPanel() {
  const { photo, lumiere, setLumiere } = useApp();
  const scene = useScene();
  const sansExif = !!photo && photo.ev100Exif === null;
  return (
    <div className="col" style={{ gap: 8 }}>
      {sansExif && (
        <Warn>
          Pas d’EXIF dans cette image (capture d’écran ou photo partagée par messagerie). Choisissez la lumière sur place.
        </Warn>
      )}
      <span className="label">Lumière sur place</span>
      <Seg<Lumiere>
        label="Lumière sur place"
        value={lumiere}
        onChange={setLumiere}
        options={(['auto', 'soleil', 'nuages', 'ombre'] as Lumiere[]).map((l) => ({
          v: l,
          label: LIBELLES_LUMIERE[l],
          disabled: l === 'auto' && (!photo || photo.ev100Exif === null),
        }))}
      />
      <span className="muted" style={{ fontSize: 12 }}>
        {lumiere === 'auto'
          ? scene
            ? `Auto : lumière lue dans l’EXIF (${formatEV(scene.ev)}).`
            : 'Auto indisponible : choisissez une lumière.'
          : `${LIBELLES_LUMIERE[lumiere]} : IL ${PRESETS_IL[lumiere]} à ISO 100, remplace l’EXIF.`}
      </span>
    </div>
  );
}

export function SceneChips() {
  const photo = useApp((s) => s.photo);
  const scene = useScene();
  if (!photo && !scene) return null;
  return (
    <div className="overlay-chips">
      <span className="ochip">{scene ? `Lumière ≈ ${formatEV(scene.ev)}` : 'Lumière : à choisir'}</span>
      {photo && <span className="ochip">Contraste : {photo.contraste}</span>}
    </div>
  );
}

export function Recap() {
  const { photo, aller } = useApp();
  const film = useFilm();
  const iso = useIso();
  const scene = useScene();
  return (
    <div className="recap">
      {photo ? <img src={photo.miniature} alt="" /> : <Icon name="camera" size={40} color="var(--text-muted)" />}
      <div className="txt">
        <div style={{ fontWeight: 600 }}>
          {film.nom}
          {iso !== film.iso ? ` · réglé à ISO ${iso}` : ''}
        </div>
        <div className="mono muted">{scene ? `${formatEV(scene.ev)} mesuré` : 'Lumière à choisir'}</div>
      </div>
      <button type="button" className="link" onClick={() => aller('capture')}>Refaire</button>
    </div>
  );
}
