import { useEffect, useRef, useState, type ReactNode } from 'react';
import { creerAlbum, exporterTableau, FicheVue, ListeVues, nomAlbum, noterVue, restaurerFichier, sauvegarder, supprimerAlbum, useLive, usePellicule } from './components/carnet';
import { ChoixIso, ChoixLumiere, ListeFilms, Pastille, PhotoEnGrand, PriseDeVue, ResultatSouhaite } from './components/panels';
import { Astuce, Conseils, GuideNeons, Reglage } from './components/reglages';
import { FileButton, HorsLigne, Icon, Panneau, toast, useImport, useWide, Viewfinder } from './components/ui';
import { db, type Pellicule } from './db';
import type { Film } from './domain/films';
import { FILTRES, lumiereCourte } from './domain/presets';
import { formatEV, tousLesFilms, useApp, useFilm, useIso, useResultat, useScene } from './store';

function Retour({ label, onClick }: { label: string; onClick?: () => void }) {
  const retour = useApp((s) => s.retour);
  return (
    <button type="button" className="icon-btn retour" aria-label={label} onClick={onClick ?? retour}>
      <Icon name="back" size={24} sw={2} />
    </button>
  );
}

/** children remplace le compteur, qui passe alors sous le titre */
function EnteteAlbum({ retour, versAlbum, children }: { retour: string; versAlbum?: () => void; children?: ReactNode }) {
  const film = useFilm();
  const iso = useIso();
  const { pellicule, nb } = usePellicule();
  return (
    <header className="topbar">
      <Retour label={retour} onClick={versAlbum} />
      <div className="titre-album">
        <h1>{pellicule ? nomAlbum(pellicule) : ' '}</h1>
        <span>
          {children ? `${nb} / ${pellicule?.poses ?? 36} · ` : ''}
          {film.nom.replace(' 100–400', '')} · ISO {iso}
        </span>
      </div>
      <HorsLigne />
      {children ?? (
      <span className="pilule fixe" aria-label={`${nb} ${nb > 1 ? 'vues' : 'vue'} sur ${pellicule?.poses ?? 36}`}>{nb} / {pellicule?.poses ?? 36}</span>
      )}
    </header>
  );
}

// ---------- 1. Mes albums ----------

const ETAPES = [
  ['film', 'Créez un album pour votre pellicule'],
  ['camera', 'Prenez la scène en photo'],
  ['dial', 'Recopiez les réglages sur le FG-20'],
] as const;

export function Albums() {
  const { aller, setNomNeuf, ouvrirAlbum, filmsPerso } = useApp();
  const albums = useLive<{ p: Pellicule; nb: number }[] | null>(
    async () => {
      const ps = await db.pellicules.reverse().toArray();
      return Promise.all(ps.map(async (p) => ({ p, nb: await db.vues.where('pelliculeId').equals(p.id!).count() })));
    },
    [],
    null,
  );
  const films = tousLesFilms(filmsPerso);
  return (
    <main className="screen accueil">
      <header className="heros">
        <HorsLigne />
        <h1>Posemètre <b>FG-20</b></h1>
        <p>La bonne lumière pour chaque vue.</p>
      </header>
      <ol className="etapes" aria-label="Mode d’emploi">
        {ETAPES.map(([icone, texte]) => (
          <li key={texte}>
            <Icon name={icone} size={24} color="var(--accent-hover)" />
            <span>{texte}</span>
          </li>
        ))}
      </ol>
      <h2 className="h2">Mes albums</h2>
      {albums && !albums.length && <p className="vide">Aucun album pour l’instant. Un album, c’est une pellicule : créez le premier.</p>}
      <div className="albums">
        {albums?.map(({ p, nb }) => (
          <div key={p.id} className="album">
            <button
              type="button"
              className="ouvrir"
              onClick={() => {
                ouvrirAlbum(p);
                aller('album');
              }}
            >
              <Pastille film={films.find((f) => f.id === p.filmId)} iso={p.iso} />
              <span className="meta">
                <span className="nom">{nomAlbum(p)}</span>
                <span className="lat">{p.filmNom}</span>
              </span>
              <span className="avancee">
                <span className="jauge" aria-hidden="true"><i style={{ width: `${Math.min(100, (nb / p.poses) * 100)}%` }} /></span>
                <span className="compte">{nb} / {p.poses}</span>
              </span>
            </button>
            <button type="button" className="icon-btn" aria-label={`Supprimer l’album ${nomAlbum(p)}`} onClick={() => supprimerAlbum(p, nb)}>
              <Icon name="trash" size={20} />
            </button>
          </div>
        ))}
      </div>
      <div className="ligne centre">
        {!!albums?.length && <button type="button" className="link" onClick={sauvegarder}>Sauvegarder</button>}
        <FileButton tout className="link" label="Restaurer une sauvegarde" onFile={restaurerFichier}>Restaurer</FileButton>
        {!!albums?.length && <button type="button" className="link" onClick={exporterTableau}>Tableau CSV</button>}
      </div>
      <div className="pied">
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setNomNeuf('');
            aller('nom');
          }}
        >
          <Icon name="plus" /> Nouvel album
        </button>
      </div>
    </main>
  );
}

// ---------- 2. Nom ----------

export function NomAlbum() {
  const { nomNeuf, setNomNeuf, aller } = useApp();
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => champ.current?.focus(), []);
  return (
    <main className="screen etroit">
      <header className="topbar">
        <Retour label="Retour aux albums" />
        <h1 className="h1">Nouvel album</h1>
      </header>
      <form
        className="col"
        onSubmit={(e) => {
          e.preventDefault();
          aller('film');
        }}
      >
        <label htmlFor="nom-album" className="fort">Nom de l’album</label>
        <input ref={champ} id="nom-album" className="field grand" autoComplete="off" maxLength={40} value={nomNeuf ?? ''} onChange={(e) => setNomNeuf(e.target.value)} placeholder="Ex. Week-end au lac" enterKeyHint="next" />
        <p className="lead">Un album regroupe les vues d’une pellicule, 36 en général. Sans nom, il portera la date du jour.</p>
        <button type="submit" className="btn primary">Choisir la pellicule</button>
      </form>
    </main>
  );
}

// ---------- 3. Pellicule ----------

export function ChoixFilm() {
  const { nomNeuf, setNomNeuf, ouvrirAlbum, aller, ouvrirFeuille } = useApp();
  const enCours = useRef(false);
  const choisir = async (f: Film) => {
    if (enCours.current) return;
    enCours.current = true;
    try {
      const p = await creerAlbum(nomNeuf ?? '', f);
      setNomNeuf(null);
      ouvrirAlbum(p);
      aller('photo');
      if (f.plage) ouvrirFeuille('iso');
    } catch (e) {
      console.error(e);
      toast('Album non créé : stockage indisponible');
      enCours.current = false;
    }
  };
  return (
    <main className="screen">
      <header className="topbar">
        <Retour label="Retour au nom" />
        <h1 className="h1">Pellicule 35 mm</h1>
      </header>
      <ListeFilms onChoisir={choisir} />
    </main>
  );
}

// ---------- Album : ses vues ----------

export function Album() {
  const { aller, feuille, ouvrirFeuille, retour } = useApp();
  const { pellicule, nb } = usePellicule();
  return (
    <main className="screen">
      <EnteteAlbum retour="Retour aux albums" />
      <ListeVues />
      {pellicule && (
        <div className="ligne centre">
          <button type="button" className="link" onClick={() => ouvrirFeuille('renommer')}>Renommer l’album</button>
          <button
            type="button"
            className="link danger"
            onClick={async () => {
              if (await supprimerAlbum(pellicule, nb)) retour();
            }}
          >
            Supprimer l’album
          </button>
        </div>
      )}
      <div className="pied">
        <button type="button" className="btn primary" onClick={() => aller('photo')}>
          <Icon name="camera" /> Nouvelle vue
        </button>
      </div>
      {feuille === 'vue' && <Panneau titre="Vue"><FicheVue /></Panneau>}
      {feuille === 'renommer' && pellicule && <Panneau titre="Renommer l’album"><Renommer p={pellicule} /></Panneau>}
    </main>
  );
}

function Renommer({ p }: { p: Pellicule }) {
  const retour = useApp((s) => s.retour);
  const [nom, setNom] = useState(nomAlbum(p));
  return (
    <form
      className="col"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!nom.trim()) return;
        await db.pellicules.update(p.id!, { nom: nom.trim() });
        retour();
      }}
    >
      <label className="label" htmlFor="renommer">Nom de l’album</label>
      <input id="renommer" className="field grand" maxLength={40} required value={nom} onChange={(e) => setNom(e.target.value)} />
      <button type="submit" className="btn primary">Enregistrer</button>
    </form>
  );
}

// ---------- 4. Prendre la photo ----------

export function Photo() {
  const { aller, feuille, ouvrirFeuille } = useApp();
  const { busy, traiter } = useImport();
  const ok = () => aller('reglages');
  return (
    <main className="screen plein">
      <EnteteAlbum retour="Retour aux vues de l’album" />
      <div className="sources" aria-busy={busy}>
        <FileButton capture className="source" label="Prendre une photo" onFile={(f) => !busy && traiter(f, ok)}>
          <Icon name="camera" size={48} sw={1.4} />
          <span>{busy ? 'Lecture de la photo…' : 'Prendre une photo'}</span>
        </FileButton>
        <button type="button" className="astuce" onClick={() => ouvrirFeuille('guide')}>
          <Icon name="lune" size={22} color="var(--accent-hover)" />
          <span>
            <b>Shooting de nuit avec néons</b>
            Idées, matériel et réglages de départ
          </span>
          <Icon name="next" size={18} />
        </button>
      </div>
      {feuille === 'guide' && <Panneau titre="Shooting néons"><GuideNeons /></Panneau>}
      {feuille === 'iso' && <Panneau titre="ISO pour toute la pellicule"><ChoixIso /></Panneau>}
    </main>
  );
}

// ---------- 5. Conseils et réglages ----------

export function Reglages() {
  const wide = useWide();
  const r = useResultat();
  const scene = useScene();
  const { photo, lumiere, nuit, setNuit, filtreId, feuille, ouvrirFeuille, retour, retourAlbum } = useApp();
  const { prochain } = usePellicule();
  const enCours = useRef(false);
  const filtre = FILTRES.find((f) => f.id === filtreId);

  const noter = async () => {
    if (!r || enCours.current) return;
    enCours.current = true;
    try {
      const v = await noterVue(r);
      if (!v) return;
      toast(`Vue ${v.numero} notée`, { label: 'Annuler', faire: v.annuler });
    } catch (e) {
      console.error(e);
      toast('Vue non enregistrée : stockage indisponible');
    } finally {
      enCours.current = false;
    }
  };

  return (
    <main className="screen reglages">
      <EnteteAlbum retour="Retour aux vues de l’album" versAlbum={retourAlbum}>
        <button type="button" className="pilule ambre" onClick={retour}>Nouvelle photo</button>
      </EnteteAlbum>
      <div className="colonnes">
        <div className="col principal">
          <div className="scene">
            {photo && (
              <button type="button" className="voir" aria-label="Voir la photo en grand" onClick={() => ouvrirFeuille('image')}>
                <Viewfinder photo={photo} />
              </button>
            )}
            {scene && (
              <button type="button" className="sur-photo" onClick={() => ouvrirFeuille('lumiere')}>
                {lumiereCourte(lumiere)} · {formatEV(scene.ev)}
                {filtre && filtre.facteur > 1 ? ` · ${filtre.nom}` : ''}
              </button>
            )}
            {scene && (
              <button type="button" className="sur-photo nuit" aria-pressed={nuit} onClick={() => setNuit(!nuit)}>
                <Icon name="lune" size={18} />
                Nuit
              </button>
            )}
          </div>
          {r ? (
            <>
              <PriseDeVue />
              <ResultatSouhaite />
              {!wide && <Astuce />}
              <Reglage r={r} />
              <button type="button" className="btn primary" onClick={noter}>Noter la vue {prochain}</button>
            </>
          ) : (
            <div className="col">
              <h2 className="h2">Quelle lumière sur place ?</h2>
              <p className="lead">Cette photo ne contient pas ses données de prise de vue : indiquez la lumière pour obtenir vos réglages.</p>
              <ChoixLumiere />
            </div>
          )}
        </div>
        {wide && (
          <div className="col">
            {r && (
              <>
                <h2 className="h2">Conseils</h2>
                <Conseils r={r} />
              </>
            )}
          </div>
        )}
      </div>
      {feuille === 'iso' && <Panneau titre="ISO pour toute la pellicule"><ChoixIso /></Panneau>}
      {feuille === 'guide' && <Panneau titre="Shooting néons"><GuideNeons applicable /></Panneau>}
      {feuille === 'conseils' && r && <Panneau titre="Conseils"><Conseils r={r} /></Panneau>}
      {feuille === 'lumiere' && <Panneau titre="Lumière sur place"><ChoixLumiere apres={retour} /></Panneau>}
      {feuille === 'image' && <Panneau titre="Photo"><PhotoEnGrand /></Panneau>}
    </main>
  );
}
