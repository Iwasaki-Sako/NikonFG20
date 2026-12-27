import { texteGeste, type Compensation, type Mode } from '../domain/compensation';
import { formatIL, formatVitesse, type Resultat } from '../domain/exposure';
import { conseilFilm } from '../domain/films';
import { OBJECTIF } from '../domain/lens';
import { departIdee, IDEES, preparation, surPlace } from '../domain/shooting';
import { astuce, synthese, type ActionReglage } from '../domain/synthese';
import { formatEV, useApp, useFilm, useIso, useScene } from '../store';
import { usePellicule } from './carnet';
import { Icon, Seg, Warn } from './ui';

const OUVERTURES = [...OBJECTIF.ouvertures].sort((a, b) => a.av - b.av);

export function Reglage({ r }: { r: Resultat }) {
  const film = useFilm();
  const iso = useIso();
  const scene = useScene();
  const { nb } = usePellicule();
  const { photo, nuit, mainLevee, intentions, mode, compensation, imposer, setIso, setMainLevee, setMode, setCompensation, ouvrirFeuille } = useApp();
  const auto = mode === 'A';
  const silhouette = intentions[0] === 'silhouette';
  const cause = { silhouette: 'Silhouette', ombres: 'Ombres', neons: 'Néons' }[intentions[0] as string];
  const c = r.couple;
  const i = OUVERTURES.findIndex((o) => o.n === c.ouverture.n);
  const aller = (k: number) => imposer({ type: 'ouverture', n: OUVERTURES[k].n });
  const s = synthese(r, { film, mainLevee, nbVues: nb, fiable: scene?.fiable ?? true, intention: intentions[0], sujetIL: photo?.sujetIL, nuit });
  const agir = (a: ActionReglage) => {
    if (a.type === 'ouverture') imposer({ type: 'ouverture', n: a.n });
    else if (a.type === 'iso') setIso(a.iso);
    else if (a.type === 'trepied') setMainLevee(false);
    else if (a.type === 'compensation') setCompensation(a.il);
    else if (a.type === 'manuel') setMode('M');
    else imposer(null);
  };
  const vitesse = c.etat === 'tropRapide' ? `1/${1000 * Math.pow(2, c.tv - 10)}` : formatVitesse(c);
  return (
    <section className="reglage" aria-label="Réglages du FG-20">
      <header>
        <h2>Réglages</h2>
        <Seg<Mode>
          label="Mode du FG-20"
          value={mode}
          onChange={setMode}
          options={[
            { v: 'A', label: 'Mode A' },
            { v: 'M', label: 'Manuel' },
          ]}
        />
        <button type="button" className="pilule mono" onClick={() => ouvrirFeuille('iso')}>ISO {iso}</button>
      </header>
      <div className={s.grave ? 'tuiles grave' : 'tuiles'}>
        <div>
          <span>Ouverture</span>
          <output aria-label="Ouverture">{c.ouverture.label}</output>
          <div>
            <button type="button" aria-label="Ouvrir d’un cran" disabled={i <= 0} onClick={() => aller(i - 1)}>−</button>
            <button type="button" aria-label="Fermer d’un cran" disabled={i >= OUVERTURES.length - 1} onClick={() => aller(i + 1)}>+</button>
          </div>
        </div>
        <div>
          <span>Vitesse</span>
          <output aria-label="Vitesse">{auto && c.etat === 'ok' ? `≈${vitesse}` : vitesse}</output>
          {auto ? (
            <p>Choisie par le FG-20</p>
          ) : (
            <div>
              <button type="button" aria-label="Vitesse plus lente" disabled={i >= OUVERTURES.length - 1} onClick={() => aller(i + 1)}>−</button>
              <button type="button" aria-label="Vitesse plus rapide" disabled={i <= 0} onClick={() => aller(i - 1)}>+</button>
            </div>
          )}
        </div>
      </div>
      <div className="compensation">
        <span>Compensation</span>
        <Seg<Compensation>
          label="Compensation d’exposition"
          value={compensation}
          onChange={setCompensation}
          options={([0, 1, 2] as const).map((v) => ({ v, label: v ? `+${v} IL` : '0', disabled: silhouette }))}
        />
      </div>
      {r.geste.type !== 'aucun' && (
        <p className="geste">
          <Icon name="dial" size={20} />
          {texteGeste(r.geste, iso, r.biais.compensation ? undefined : cause)}
        </p>
      )}
      <div className="synthese">
        <p role="status" className={s.grave ? 'grave' : undefined}>{s.texte}</p>
        {s.action && (
          <button type="button" className={s.grave ? 'btn small alerte' : 'btn small'} onClick={() => agir(s.action!)}>{s.action.label}</button>
        )}
      </div>
    </section>
  );
}

/** Le conseil du moment ; toucher ouvre tous les autres. */
export function Astuce() {
  const { intentions, nuit, ouvrirFeuille } = useApp();
  return (
    <button type="button" className="astuce" onClick={() => ouvrirFeuille('conseils')}>
      <span>
        <b>Pour une plus belle photo</b>
        {astuce(intentions[0], nuit)}
      </span>
      <Icon name="next" size={18} />
    </button>
  );
}

export function Conseils({ r }: { r: Resultat }) {
  const film = useFilm();
  const scene = useScene();
  const { intentions, nuit, ouvrirFeuille } = useApp();
  const b = r.biais.total;
  const duFilm = conseilFilm(film, r.mode);
  const autres = r.equivalences.filter((c) => c.ouverture.n !== r.couple.ouverture.n);
  return (
    <div className="col conseils">
      {nuit && (
        <button type="button" className="astuce" onClick={() => ouvrirFeuille('guide')}>
          <Icon name="lune" size={22} color="var(--accent-hover)" />
          <span>
            <b>Guide du shooting néons</b>
            {IDEES.length} photos à faire, matériel et astuces
          </span>
          <Icon name="next" size={18} />
        </button>
      )}
      <div className="card">
        <h3>Pour une plus belle photo</h3>
        <p>{astuce(intentions[0], nuit)}</p>
      </div>
      {r.avertissements.map((a) => (
        <Warn key={a.code} niveau={a.niveau}>{a.message}</Warn>
      ))}
      <div className="card">
        <h3>Pourquoi ces réglages</h3>
        <p>
          {r.explication}
          {scene && ` Lumière ${formatEV(scene.ev)}, film réglé à ISO ${r.isoEff}`}
          {Math.abs(b) > 0.01 && `, exposition ajustée de ${formatIL(b)} IL`}.
        </p>
      </div>
      <div className="card">
        <h3>{film.nom}</h3>
        <p>{duFilm}</p>
      </div>
      {r.conseils
        .filter((x) => x !== duFilm)
        .map((x) => (
          <div key={x} className="card">
            <p>{x}</p>
          </div>
        ))}
      {autres.length > 0 && (
        <div className="card">
          <h3>Même exposition</h3>
          <div className="equiv">
            {autres.map((c) => (
              <span key={c.ouverture.n}>
                {c.ouverture.label} · {formatVitesse(c)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Shooting de nuit : avant la photo, des points de départ ; dans les réglages, chaque idée s'applique d'un toucher. */
export function GuideNeons({ applicable }: { applicable?: boolean }) {
  const film = useFilm();
  const iso = useIso();
  const { mode, choisirIntention, setMainLevee, retour } = useApp();
  const liste = (titre: string, points: string[]) => (
    <div className="card">
      <h3>{titre}</h3>
      <ul>{points.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  );
  return (
    <div className="col conseils guide">
      <p className="muted">
        {applicable ? 'Touchez une idée pour l’appliquer à votre photo.' : `Points de départ pour ${film.nom} à ISO ${iso}. La photo de la scène les affinera.`}
      </p>
      <div className="idees">
        {IDEES.map((i) => {
          const d = departIdee(i, film, iso, mode);
          const texte = (
            <>
              <b>{i.titre}</b>
              <span>{i.comment}</span>
              <span className="depart">
                {!applicable && <span className="mono">{d.reglage}</span>}
                {d.trepied && <span className="muted">Trépied</span>}
              </span>
            </>
          );
          return applicable ? (
            <button
              key={i.titre}
              type="button"
              className="idee"
              onClick={() => {
                choisirIntention(i.intention);
                setMainLevee(i.mainLevee);
                retour();
              }}
            >
              {texte}
            </button>
          ) : (
            <div key={i.titre} className="idee">{texte}</div>
          );
        })}
      </div>
      {liste('Avant de partir', preparation(film, iso))}
      {liste('Sur place', surPlace(film))}
    </div>
  );
}
