import { useState } from 'react';
import { FILMS, filmPersonnalise, type Film, type TypeFilm } from '../domain/films';
import { FILTRES, LIBELLES_LUMIERE, PRESETS_IL, type Lumiere } from '../domain/presets';
import { avisIso, borneIso, isosPour } from '../domain/iso';
import { developpement } from '../domain/films';
import { deFile } from '../domain/file';
import { OBJECTIFS, type ObjectifId } from '../domain/lens';
import { deLightpainting, deNuit, SITUATIONS_NUIT } from '../domain/nuit';
import { CHOIX_INTENTION } from '../domain/synthese';
import { formatEV, useApp, useFilm, useIso } from '../store';
import { usePellicule } from './carnet';
import { Seg, useWide, Viewfinder, Warn } from './ui';

export function Pastille({ film, iso }: { film?: Film; iso?: number }) {
  const texte = iso ?? (film?.plage ? `${film.plage.min}–${film.plage.max}` : film?.iso);
  return <span className={`iso-pill ${film?.type ?? 'nb'}`}>{texte}</span>;
}

// ---------- Choix de la pellicule ----------

const GROUPES: [TypeFilm, string][] = [
  ['couleur', 'Couleur'],
  ['nb', 'Noir et blanc'],
  ['diapo', 'Diapositive'],
];

export function ListeFilms({ onChoisir }: { onChoisir: (f: Film) => void }) {
  const { filmsPerso, ajouterFilm } = useApp();
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [iso, setIso] = useState('400');
  const [type, setType] = useState<TypeFilm>('nb');
  const films = [...FILMS, ...filmsPerso];
  return (
    <>
      {GROUPES.map(([t, titre]) => (
        <section key={t} className="groupe">
          <h2 className="label">{titre}</h2>
          <div className="film-list">
            {films
              .filter((f) => f.type === t)
              .map((f) => (
                <button key={f.id} type="button" className="film" onClick={() => onChoisir(f)}>
                  <Pastille film={f} />
                  <span className="meta">
                    <span className="nom">{f.plage ? f.nom.replace(/ \d+–\d+$/, '') : f.nom}</span>
                    <span className="lat">{f.caractere ?? 'Film personnalisé'}</span>
                  </span>
                </button>
              ))}
          </div>
        </section>
      ))}
      {ajout ? (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            const n = parseInt(iso, 10);
            if (!nom.trim() || !(n >= 6 && n <= 6400)) return;
            const f = filmPersonnalise(nom.trim(), n, type);
            ajouterFilm(f);
            onChoisir(f);
          }}
        >
          <label className="label" htmlFor="film-nom">Nom du film</label>
          <input id="film-nom" className="field" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Kentmere 400" required />
          <div className="grid2">
            <div className="col serre">
              <label className="label" htmlFor="film-iso">ISO</label>
              <input id="film-iso" className="field mono" type="number" min={6} max={6400} required value={iso} onChange={(e) => setIso(e.target.value)} />
            </div>
            <div className="col serre">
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
            <button type="submit" className="btn small primary">Choisir ce film</button>
          </div>
        </form>
      ) : (
        <button type="button" className="link gauche" onClick={() => setAjout(true)}>
          + Ajouter une autre pellicule
        </button>
      )}
    </>
  );
}

// ---------- ISO ----------

/** Repères du film en un geste, et toute la molette ASA en dessous. */
export function ChoixIso() {
  const film = useFilm();
  const iso = useIso();
  const { setIso, retour } = useApp();
  const { nb } = usePellicule();
  const conseille = borneIso(film.iso);
  const reperes = film.plage ? film.plage.reperes.map((r) => r.iso) : [film.iso / 2, film.iso, film.iso * 2, film.iso * 4].map((v) => borneIso(Math.round(v)));
  const valeurs = [...new Set([...isosPour(film), iso])].sort((x, y) => x - y);
  const avis = avisIso(film, iso);
  const note = (v: number) => {
    if (film.plage) return ({ 100: 'doux', 200: 'équilibré', 400: 'contrasté' } as Record<number, string>)[v] ?? '';
    if (v === conseille) return 'conseillé';
    if (v < conseille) return 'plus de lumière';
    const d = developpement(film, v);
    return d.type === 'normal' ? 'dév. normal' : d.type === 'pousse' ? `poussé +${d.crans}` : 'déconseillé';
  };
  const uniques = [...new Set(reperes)];
  return (
    <div className="col">
      <div className="iso-tuiles" role="group" aria-label="ISO conseillés" style={{ gridTemplateColumns: `repeat(${uniques.length === 4 ? 2 : uniques.length}, minmax(0, 1fr))` }}>
        {uniques.map((v) => (
          <button key={v} type="button" aria-pressed={v === iso} onClick={() => setIso(v)}>
            <b>{v}</b>
            <span>{note(v)}</span>
          </button>
        ))}
      </div>
      <p className={`iso-avis ${avis.niveau}`} role="status">{avis.message}</p>
      {nb > 0 && (
        <p className="iso-avis">
          {nb === 1 ? 'Une vue est déjà notée' : `${nb} vues sont déjà notées`} sur cette pellicule : elle se développe en une seule fois, gardez le même ISO si possible.
        </p>
      )}
      <div className="ligne">
        <label className="label" htmlFor="iso-molette">Autre valeur (molette ASA)</label>
        <select id="iso-molette" className="field mono court" value={iso} onChange={(e) => setIso(Number(e.target.value))}>
          {valeurs.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
      </div>
      <button type="button" className="btn primary" onClick={retour}>Valider</button>
    </div>
  );
}

// ---------- Prise de vue et résultat souhaité ----------

export function ChoixObjectif() {
  const { objectifId, setObjectif } = useApp();
  return <Seg<ObjectifId> label="Objectif" value={objectifId} onChange={setObjectif} options={OBJECTIFS.map((o) => ({ v: o.id, label: o.nom }))} />;
}

export function PriseDeVue() {
  const { mainLevee, setMainLevee } = useApp();
  return (
    <Seg<boolean>
      label="Prise de vue"
      value={mainLevee}
      onChange={setMainLevee}
      options={[
        { v: true, label: 'Main levée' },
        { v: false, label: 'Trépied' },
      ]}
    />
  );
}

export function ResultatSouhaite() {
  const { intentions, choisirIntention, ouvrirFeuille } = useApp();
  const wide = useWide();
  const actuelle = deNuit(intentions[0]) ? 'nuit' : deLightpainting(intentions[0]) ? 'lightpainting' : deFile(intentions[0]) ? 'file' : (intentions[0] ?? null);
  const choisir = (id: (typeof CHOIX_INTENTION)[number]['id']) => {
    // toucher de nouveau « Nuit et lumière », « Lightpainting » ou « Filé » garde la situation choisie
    if (id !== actuelle) choisirIntention(id === 'nuit' ? SITUATIONS_NUIT[0] : id);
    // déplié, les situations sont déjà affichées à droite
    if ((id === 'nuit' || id === 'lightpainting' || id === 'file') && !wide) ouvrirFeuille('conseils');
  };
  return (
    <div className="chips resultat" role="group" aria-label="Résultat souhaité">
      {CHOIX_INTENTION.map(({ id, nom }) => (
        <button key={nom} type="button" className="chip" aria-pressed={id === actuelle} onClick={() => choisir(id)}>
          {nom}
        </button>
      ))}
    </div>
  );
}

// ---------- Lumière ----------

export function ChoixLumiere({ apres }: { apres?: () => void }) {
  const { photo, lumiere, setLumiere, filtreId, setFiltre } = useApp();
  const lue = photo && photo.ev100Exif !== null ? photo.ev100Exif + photo.correctionIL : null;
  const choix = (['auto', 'soleil', 'nuages', 'ombre', 'interieur', 'neons', 'rueVive', 'rue'] as Lumiere[]).filter((l) => l !== 'auto' || lue !== null);
  return (
    <div className="col">
      <div className="col serre" role="group" aria-label="Lumière sur place">
        {choix.map((l) => (
          <button
            key={l}
            type="button"
            className="option"
            aria-pressed={l === lumiere}
            onClick={() => {
              setLumiere(l);
              apres?.();
            }}
          >
            <span>{LIBELLES_LUMIERE[l]}</span>
            <span className="muted">{formatEV(l === 'auto' ? lue! : PRESETS_IL[l])}</span>
          </button>
        ))}
      </div>
      <div className="ligne">
        <label className="label" htmlFor="filtre">Filtre vissé sur l’objectif</label>
        <select id="filtre" className="field court" value={filtreId} onChange={(e) => setFiltre(e.target.value)}>
          {FILTRES.map((f) => (
            <option key={f.id} value={f.id}>{f.nom}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

// ---------- Photo en grand ----------

export function PhotoEnGrand() {
  const photo = useApp((s) => s.photo);
  const [zones, setZones] = useState(false);
  if (!photo) return null;
  return (
    <div className="col">
      <Viewfinder photo={photo} zones={zones} />
      <button type="button" className="chip gauche" aria-pressed={zones} onClick={() => setZones(!zones)}>
        Zones claires et sombres
      </button>
      {zones && (
        <div className="legend">
          <span><i style={{ background: 'var(--accent)' }} />Hautes lumières {photo.hautesLumieres.toFixed(0)} %</span>
          <span><i style={{ background: 'var(--slide)' }} />Ombres bouchées {photo.ombres.toFixed(0)} %</span>
        </div>
      )}
      <p className="iso-avis">
        Contraste {photo.contraste} ({photo.contrasteIL.toFixed(1).replace('.', ',')} IL entre ombres et lumières).
        {photo.exif && ` Téléphone : ${photo.exif.exposureTime! >= 1 ? `${photo.exif.exposureTime} s` : `1/${Math.round(1 / photo.exif.exposureTime!)}`}, f/${photo.exif.fNumber}, ISO ${photo.exif.iso}.`}
      </p>
      {!photo.fiable && <Warn niveau="info">Mesure peu fiable : la photo a été prise en HDR ou en mode nuit.</Warn>}
    </div>
  );
}
