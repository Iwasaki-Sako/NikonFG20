import { useState } from 'react';
import { useLive } from './components/carnet';
import { db } from './db';
import { OBJECTIF } from './domain/lens';
import { formatEV, useApp, useFilm, useIso, useResultat, useScene } from './store';
import { exporter, CarnetForm, ListeVues, nouvellePellicule, usePellicule } from './components/carnet';
import { FilmPanel, IntentionPanel, IsoPanel, LightPanel, PriseDeVue, Recap, SceneChips } from './components/panels';
import { Avertissements, Bagues, Conseils, Equivalences, Pourquoi, Valeurs } from './components/reglages';
import { Brand, FileButton, Icon, InstallBanner, NetBadge, NetHint, Viewfinder, Warn, useImport, useWide } from './components/ui';
import type { PhotoAnalysee } from './lib/image';

function Back({ label }: { label: string }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} onClick={() => history.back()}>
      <Icon name="back" size={24} sw={2} />
    </button>
  );
}

function ShutterBar({ apres }: { apres: (p: PhotoAnalysee) => void }) {
  const aller = useApp((s) => s.aller);
  const { busy, traiter } = useImport();
  return (
    <div className="shutter-bar">
      <button type="button" className="tile" onClick={() => aller('galerie')}>
        <Icon name="gallery" />
        <span>Galerie</span>
      </button>
      <FileButton capture className="shutter" label="Prendre la photo" onFile={(f) => traiter(f, apres)}>
        <span style={busy ? { opacity: 0.5 } : undefined} />
      </FileButton>
      <button type="button" className="tile" onClick={() => aller('carnet')}>
        <Icon name="notebook" />
        <span>Carnet</span>
      </button>
    </div>
  );
}

const videViseur = (
  <>
    <Icon name="camera" size={40} />
    <span>Touchez le déclencheur pour photographier la scène, ou importez une photo.</span>
  </>
);

// ======================= PLIÉ =======================

export function Capture() {
  const { photo, aller } = useApp();
  const scene = useScene();
  return (
    <main className="screen">
      <header className="topbar">
        <Brand />
        <NetBadge />
      </header>
      <InstallBanner />
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h1">Cadrez la scène</h1>
        <p className="lead">Prenez la photo ou importez-la depuis la galerie. Le centre du cadre compte le plus, comme sur le FG-20.</p>
      </div>
      <Viewfinder photo={photo} empty={videViseur}>
        <span className="zone-label">Zone pondérée centrale (60 %)</span>
        <SceneChips />
      </Viewfinder>
      <PriseDeVue />
      {photo && !scene && <LightPanel />}
      {photo && scene && (
        <button type="button" className="btn primary" onClick={() => aller('film')}>
          Continuer : choisir le film
        </button>
      )}
      {!photo && (
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={() => aller('film')}>
          Sans photo : choisir la lumière à la main
        </button>
      )}
      <div className="actions col" style={{ gap: 12 }}>
        <ShutterBar apres={(p) => p.ev100Exif !== null && aller('film')} />
        <NetHint />
      </div>
    </main>
  );
}

export function Galerie() {
  const wide = useWide();
  const { photo, setPhoto, aller } = useApp();
  const scene = useScene();
  const { busy, traiter } = useImport();
  const recentes = useLive(() => db.photos.orderBy('ajoutee').reverse().toArray(), [], [] as PhotoAnalysee[]);

  const grille = (
    <div className="col">
      <FileButton className="btn" label="Choisir une photo dans la galerie" onFile={(f) => traiter(f)}>
        <Icon name="gallery" /> {busy ? 'Analyse…' : 'Importer depuis la galerie'}
      </FileButton>
      <span className="label">Récentes</span>
      {recentes.length ? (
        <div className="thumbs" role="group" aria-label="Photos récentes">
          {recentes.map((p) => (
            <button key={p.id} type="button" aria-pressed={photo?.id === p.id} aria-label={`Photo du ${new Date(p.date).toLocaleDateString('fr-FR')}`} onClick={() => setPhoto(p)}>
              <img src={p.miniature} alt="" />
            </button>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Aucune photo importée pour l’instant.</p>
      )}
    </div>
  );

  const details = photo ? (
    <div className="col">
      <Viewfinder photo={photo}>
        <SceneChips />
      </Viewfinder>
      <div className="card">
        <span className="muted" style={{ fontSize: 13 }}>
          {new Date(photo.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
        </span>
        {photo.exif ? (
          <span className="mono" style={{ fontSize: 14 }}>
            {photo.exif.exposureTime! >= 1 ? `${photo.exif.exposureTime} s` : `1/${Math.round(1 / photo.exif.exposureTime!)}`} · f/{photo.exif.fNumber} · ISO {photo.exif.iso}
          </span>
        ) : (
          <span className="muted" style={{ fontSize: 14 }}>EXIF absents</span>
        )}
        {photo.ev100Exif !== null && (
          <span style={{ fontSize: 14 }}>
            Lumière mesurée ≈ <span className="mono">{formatEV(photo.ev100Exif + photo.correctionIL)}</span>
            {!photo.fiable && <span style={{ color: 'var(--warn-text)' }}> · mesure peu fiable (HDR ou mode nuit ?)</span>}
          </span>
        )}
      </div>
      <LightPanel />
      <button type="button" className="btn primary" disabled={!scene} onClick={() => aller(wide ? 'capture' : 'film')}>
        Utiliser cette photo
      </button>
    </div>
  ) : null;

  return (
    <main className={wide ? 'wide' : 'screen'}>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Back label="Retour" />
          <h1 className="h1" style={{ fontSize: wide ? 20 : 22 }}>Galerie</h1>
        </div>
        <NetBadge />
      </header>
      {wide ? (
        <div className="cols">
          {grille}
          {details ?? <p className="muted">Choisissez une photo pour voir ses EXIF et la lumière mesurée.</p>}
        </div>
      ) : (
        <>
          {details}
          {grille}
        </>
      )}
    </main>
  );
}

export function Film() {
  const aller = useApp((s) => s.aller);
  return (
    <main className="screen">
      <header className="topbar">
        <Back label="Retour à la capture" />
        <NetBadge />
      </header>
      <h1 className="h1">Film chargé</h1>
      <FilmPanel />
      <div className="actions">
        <button type="button" className="btn primary" style={{ width: '100%' }} onClick={() => aller('intention')}>
          Continuer : rendu souhaité
        </button>
      </div>
    </main>
  );
}

export function Intention() {
  const aller = useApp((s) => s.aller);
  const scene = useScene();
  return (
    <main className="screen">
      <header className="topbar">
        <Back label="Retour au film" />
        <NetBadge />
      </header>
      <Recap />
      <h1 className="h1">Rendu souhaité</h1>
      <IntentionPanel />
      {!scene && <LightPanel />}
      <div className="actions">
        <button type="button" className="btn primary" style={{ width: '100%' }} disabled={!scene} onClick={() => aller('resultat')}>
          <Icon name="target" size={20} sw={2} /> Calculer les réglages
        </button>
      </div>
    </main>
  );
}

export function Resultat() {
  const r = useResultat();
  const scene = useScene();
  const film = useFilm();
  const aller = useApp((s) => s.aller);
  if (!r || !scene) return <SansMesure />;
  return (
    <main className="screen">
      <header className="topbar">
        <Back label="Modifier le rendu souhaité" />
        <span className="mono muted" style={{ fontSize: 12 }}>{film.nom.replace(/^(Ilford|Kodak|Fujicolor|Fujichrome) /, '')} · {OBJECTIF.nom}</span>
      </header>
      <h1 className="h1">Réglez votre FG-20</h1>
      <Valeurs r={r} />
      <Bagues r={r} />
      <IsoPanel />
      <Avertissements r={r} />
      {!scene.fiable && <Warn niveau="info">Mesure peu fiable : l’EXIF et la luminosité divergent (HDR, mode nuit). Bracketez.</Warn>}
      <p style={{ margin: 0, fontSize: 13, color: 'var(--text-2)' }}>{r.explication}</p>
      <Equivalences r={r} />
      <Conseils r={r} />
      <div className="grid2 actions">
        <button type="button" className="btn" onClick={() => aller('capture')}>Nouvelle mesure</button>
        <button type="button" className="btn primary" onClick={() => aller('carnet')}>Noter la vue</button>
      </div>
    </main>
  );
}

function SansMesure() {
  const aller = useApp((s) => s.aller);
  return (
    <main className="screen">
      <header className="topbar">
        <Back label="Retour" />
        <NetBadge />
      </header>
      <h1 className="h1">Lumière inconnue</h1>
      <p className="lead">Prenez une photo de la scène ou choisissez la lumière sur place pour obtenir des réglages.</p>
      <LightPanel />
      <button type="button" className="btn primary" onClick={() => aller('capture')}>Mesurer la scène</button>
    </main>
  );
}

export function Carnet() {
  const wide = useWide();
  const r = useResultat();
  const film = useFilm();
  const iso = useIso();
  const { pellicule, nb } = usePellicule();
  return (
    <main className={wide ? 'wide' : 'screen'}>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Back label="Retour" />
          <h1 className="h1" style={{ fontSize: wide ? 20 : 22 }}>Carnet</h1>
        </div>
        <NetBadge />
      </header>
      <div className={wide ? 'cols' : 'col'}>
        <div className="col">
          <div className="card">
            <span className="label">Pellicule en cours</span>
            {pellicule ? (
              <span style={{ fontSize: 14 }}>
                {pellicule.filmNom} · ISO {pellicule.iso} — <span className="mono">{nb} / {pellicule.poses}</span> vues
              </span>
            ) : (
              <span className="muted" style={{ fontSize: 14 }}>Aucune pellicule ouverte.</span>
            )}
            <button type="button" className="btn small" onClick={() => nouvellePellicule(film.id, film.nom, iso)}>
              <Icon name="plus" size={18} /> Nouvelle pellicule ({film.nom})
            </button>
          </div>
          {r ? <CarnetForm r={r} /> : <p className="muted" style={{ margin: 0 }}>Faites une mesure pour noter une vue.</p>}
          <div className="grid2">
            <button type="button" className="btn small" onClick={() => exporter('json')}><Icon name="download" size={18} /> JSON</button>
            <button type="button" className="btn small" onClick={() => exporter('csv')}><Icon name="download" size={18} /> CSV</button>
          </div>
        </div>
        <div className="col">
          <span className="label">Vues de la pellicule</span>
          <ListeVues />
        </div>
      </div>
    </main>
  );
}

// ======================= DÉPLIÉ =======================

function WideHeader({ filmNom }: { filmNom?: string }) {
  return (
    <header className="topbar">
      <Brand />
      <div className="right">
        {filmNom && <span className="badge plain">{filmNom}</span>}
        <span className="badge plain">Nikkor 50 mm f/1.8</span>
        <NetBadge />
      </div>
    </header>
  );
}

export function CaptureDeplie() {
  const { photo, aller } = useApp();
  const scene = useScene();
  return (
    <main className="wide capture-wide">
      <WideHeader />
      <InstallBanner />
      <div className="cols">
        <div className="col">
          <Viewfinder photo={photo} empty={videViseur}>
            <span className="zone-label">Zone pondérée centrale (60 %)</span>
            <SceneChips />
          </Viewfinder>
          <PriseDeVue />
          <ShutterBar apres={() => undefined} />
          <IntentionPanel />
          <NetHint />
        </div>
        <div className="col" style={{ gap: 20 }}>
          <LightPanel />
          <div className="col" style={{ gap: 10 }}>
            <span className="label">Film chargé</span>
            <FilmPanel compact />
          </div>
          <button type="button" className="btn primary actions" disabled={!scene} onClick={() => aller('resultat')}>
            <Icon name="target" size={20} sw={2} /> Calculer les réglages
          </button>
        </div>
      </div>
    </main>
  );
}

export function ResultatDeplie() {
  const r = useResultat();
  const scene = useScene();
  const film = useFilm();
  const { photo, texte, aller } = useApp();
  // calque masqué par défaut : la photo reste telle quelle
  const [zones, setZones] = useState(false);
  if (!r || !scene) return <CaptureDeplie />;
  return (
    <main className="wide">
      <WideHeader filmNom={film.nom} />
      <div className="cols">
        <div className="col">
          <Viewfinder photo={photo} zones={zones} empty={<span>Lumière choisie à la main</span>}>
            {photo && zones && <span className="ochip top">Zones : hautes lumières / ombres</span>}
          </Viewfinder>
          {photo && (
            <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} aria-pressed={zones} onClick={() => setZones(!zones)}>
              Afficher les zones claires et sombres
            </button>
          )}
          {photo && zones && (
            <div className="legend">
              <span><i style={{ background: 'var(--accent)' }} />Hautes lumières {photo.hautesLumieres.toFixed(0)} %</span>
              <span><i style={{ background: 'var(--slide)' }} />Ombres bouchées {photo.ombres.toFixed(0)} %</span>
            </div>
          )}
          <div className="card">
            <span className="label">Analyse de la scène</span>
            <div className="stats">
              <div className="col" style={{ gap: 2 }}>
                <span className="big">{formatEV(scene.ev)}</span>
                <span className="muted" style={{ fontSize: 12 }}>lumière (ISO 100)</span>
              </div>
              <div className="col" style={{ gap: 2 }}>
                <span className="big">{photo ? `${photo.contrasteIL.toFixed(1).replace('.', ',')} IL` : '—'}</span>
                <span className="muted" style={{ fontSize: 12 }}>écart ombres / lumières</span>
              </div>
              <div className="col" style={{ gap: 2 }}>
                <span className="big" style={{ textTransform: 'capitalize' }}>{photo?.contraste ?? '—'}</span>
                <span className="muted" style={{ fontSize: 12 }}>contraste</span>
              </div>
            </div>
            {!scene.fiable && <span style={{ fontSize: 12, color: 'var(--warn-text)' }}>Mesure peu fiable (HDR, mode nuit) : bracketez.</span>}
          </div>
        </div>
        <div className="col">
          {texte && (
            <div className="col" style={{ gap: 6 }}>
              <span className="label">Votre intention</span>
              <p style={{ margin: 0, fontSize: 15 }}>« {texte} »</p>
            </div>
          )}
          <Valeurs r={r} />
          <Bagues r={r} />
          <IsoPanel />
          <Avertissements r={r} />
          <Pourquoi r={r} ev={scene.ev} />
          <Equivalences r={r} />
          <Conseils r={r} />
          <CarnetForm r={r} />
          <div className="grid2 actions">
            <button type="button" className="btn" onClick={() => aller('capture')}>Nouvelle mesure</button>
            <button type="button" className="btn" onClick={() => aller('carnet')}>Ouvrir le carnet</button>
          </div>
        </div>
      </div>
    </main>
  );
}
