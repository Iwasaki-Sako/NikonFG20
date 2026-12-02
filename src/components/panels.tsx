import { useState } from 'react';
import { LIBELLES_INTENTION, ORDRE_INTENTIONS } from '../domain/exposure';
import { filmPersonnalise, LIBELLES_TYPE, type TypeFilm } from '../domain/films';
import { OBJECTIF } from '../domain/lens';
import { LIBELLES_LUMIERE, PRESETS_IL, type Lumiere } from '../domain/presets';
import { formatEV, tousLesFilms, useApp, useScene } from '../store';
import { Icon, Seg, Warn } from './ui';

// ---------- Film ----------

const PUSHS = [
  { v: -1, label: 'Pull −1' },
  { v: 0, label: 'Normal' },
  { v: 1, label: 'Push +1' },
  { v: 2, label: 'Push +2' },
];

type Filtre = 'tous' | TypeFilm;

export function FilmPanel({ compact = false }: { compact?: boolean }) {
  const { filmId, setFilm, push, setPush, filmsPerso, ajouterFilm } = useApp();
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [iso, setIso] = useState('400');
  const [type, setType] = useState<TypeFilm>('nb');
  const films = tousLesFilms(filmsPerso);
  const film = films.find((f) => f.id === filmId) ?? films[0];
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
          {liste.map((f) => (
            <button key={f.id} type="button" className="film" aria-pressed={f.id === filmId} onClick={() => setFilm(f.id)}>
              <span className={`iso-pill ${f.type}`}>{f.iso}</span>
              <span className="meta">
                <div className="nom">{f.nom}</div>
                <div className="lat">
                  {LIBELLES_TYPE[f.type]} · latitude {f.latitude}
                </div>
              </span>
            </button>
          ))}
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

      <span className="label">Développement prévu</span>
      <Seg<number>
        label="Développement prévu"
        value={push}
        onChange={setPush}
        options={PUSHS.map((p) => ({ ...p, disabled: p.v > film.pushMax }))}
      />
      <span className="muted" style={{ fontSize: 13 }}>
        ISO effectif : <span className="mono" style={{ color: 'var(--text)' }}>{film.iso * Math.pow(2, push)}</span>
        {push !== 0 && ' — signalez-le au laboratoire'}
      </span>
    </div>
  );
}

// ---------- Rendu souhaité ----------

export function IntentionPanel() {
  const { texte, setTexte, intentions, basculer, auto, mainLevee, setMainLevee } = useApp();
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
  const { photo, filmId, filmsPerso, push, aller } = useApp();
  const scene = useScene();
  const film = tousLesFilms(filmsPerso).find((f) => f.id === filmId);
  return (
    <div className="recap">
      {photo ? <img src={photo.miniature} alt="" /> : <Icon name="camera" size={40} color="var(--text-muted)" />}
      <div className="txt">
        <div style={{ fontWeight: 600 }}>
          {film?.nom}
          {push ? ` (push ${push > 0 ? '+' : ''}${push})` : ''}
        </div>
        <div className="mono muted">{scene ? `${formatEV(scene.ev)} mesuré` : 'Lumière à choisir'}</div>
      </div>
      <button type="button" className="link" onClick={() => aller('capture')}>Refaire</button>
    </div>
  );
}
