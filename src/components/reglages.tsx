import { texteGeste, type Compensation, type Mode } from '../domain/compensation';
import { formatIL, formatVitesse, type Intention, type Resultat } from '../domain/exposure';
import { deFile, fileDeNuit } from '../domain/file';
import { conseilFilm } from '../domain/films';
import { ouverturesDe } from '../domain/lens';
import { aLaLampe, deLightpainting, deNuit, trepiedVoulu } from '../domain/nuit';
import { astucesLightpainting, conseilsAppui, EFFETS, gesteFile, insecable, materielNuit, momentsFile, pointFile, reglageSituation, reglerFile, SITUATIONS, sujets, surPlace, type Situation } from '../domain/shooting';
import { astuce, synthese, type ActionReglage } from '../domain/synthese';
import { formatEV, useApp, useEntree, useFilm, useIso, useObjectif, useScene } from '../store';
import { usePellicule } from './carnet';
import { Icon, Seg, Warn } from './ui';

export function Reglage({ r }: { r: Resultat }) {
  const film = useFilm();
  const iso = useIso();
  const scene = useScene();
  const { nb } = usePellicule();
  const { photo, mainLevee, intentions, mode, compensation, imposer, setIso, setMainLevee, setMode, setCompensation, ouvrirFeuille } = useApp();
  const auto = mode === 'A';
  const peint = aLaLampe(intentions[0]);
  const silhouette = intentions[0] === 'silhouette';
  const cause = { silhouette: 'Silhouette', ombres: 'Ombres', neons: 'Néons', vitrine: 'Vitrine', reflets: 'Reflets' }[intentions[0] as string];
  const c = r.couple;
  const ouvertures = ouverturesDe(r.objectif);
  const i = ouvertures.findIndex((o) => o.n === c.ouverture.n);
  const aller = (k: number) => imposer({ type: 'ouverture', n: ouvertures[k].n });
  const s = synthese(r, { film, mainLevee, nbVues: nb, fiable: scene?.fiable ?? true, intention: intentions[0], sujetIL: photo?.sujetIL });
  const agir = (a: ActionReglage) => {
    if (a.type === 'ouverture') imposer({ type: 'ouverture', n: a.n });
    else if (a.type === 'iso') setIso(a.iso);
    else if (a.type === 'trepied') setMainLevee(false);
    else if (a.type === 'compensation') setCompensation(a.il);
    else if (a.type === 'manuel') setMode('M');
    else if (a.type === 'modeB') setMode('B');
    else imposer(null);
  };
  const vitesse = c.etat === 'tropRapide' ? `1/${1000 * Math.pow(2, c.tv - 10)}` : formatVitesse(c);
  return (
    <section className="reglage" aria-label="Réglages du FG-20">
      <header>
        <h2 className="sr-only">Réglages</h2>
        <Seg<Mode>
          label="Mode du FG-20"
          value={mode}
          onChange={setMode}
          options={[
            { v: 'A', label: 'Mode A' },
            { v: 'M', label: 'Manuel' },
            { v: 'B', label: 'Mode B' },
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
            <button type="button" aria-label="Fermer d’un cran" disabled={i >= ouvertures.length - 1} onClick={() => aller(i + 1)}>+</button>
          </div>
        </div>
        <div>
          <span>{mode === 'B' ? 'Pose' : 'Vitesse'}</span>
          <output aria-label="Vitesse">{auto && c.etat === 'ok' ? `≈${vitesse}` : vitesse}</output>
          {peint ? (
            <p>{intentions[0] === 'lpDecor' ? 'Le temps d’éclairer' : 'Le temps de dessiner'}</p>
          ) : auto ? (
            <p>{c.etat === 'poseB' ? 'Trop long pour le mode A' : 'Choisie par le FG-20'}</p>
          ) : (
            <div>
              <button type="button" aria-label="Vitesse plus lente" disabled={i >= ouvertures.length - 1} onClick={() => aller(i + 1)}>−</button>
              <button type="button" aria-label="Vitesse plus rapide" disabled={i <= 0} onClick={() => aller(i - 1)}>+</button>
            </div>
          )}
        </div>
      </div>
      <div className="synthese">
        <p role="status" className={s.grave ? 'grave' : undefined}>{s.texte}</p>
        {s.action && (
          <button type="button" className={s.grave ? 'btn small alerte' : 'btn small'} onClick={() => agir(s.action!)}>{s.action.label}</button>
        )}
      </div>
      {!peint && (
        <div className="compensation">
          <span>Compensation</span>
          <Seg<Compensation>
            label="Compensation d’exposition"
            value={compensation}
            onChange={setCompensation}
            options={([0, 1, 2] as const).map((v) => ({ v, label: v ? `+${v} IL` : '0', disabled: silhouette }))}
          />
        </div>
      )}
      {r.geste.type !== 'aucun' && (
        <p className="geste">
          <Icon name="dial" size={20} />
          {texteGeste(r.geste, iso, r.biais.compensation ? undefined : cause)}
        </p>
      )}
    </section>
  );
}

const SOMBRE = 5;

/** Un filé se prépare autrement le jour et la nuit : lequel des deux, pour la lumière actuelle ? */
export function useFileDeNuit(): boolean {
  const scene = useScene();
  const lumiere = useApp((s) => s.lumiere);
  return !!scene && fileDeNuit(scene.ev, lumiere);
}

export function titreConseils(i: Intention | undefined, nuitFile: boolean): string {
  if (deFile(i)) return nuitFile ? 'Filé de nuit' : 'Filé de jour';
  return deNuit(i) ? 'Nuit et lumière' : deLightpainting(i) ? 'Lightpainting' : 'Conseils';
}

/** Le conseil du moment ; toucher ouvre tous les autres. */
export function Astuce() {
  const { intentions, ouvrirFeuille } = useApp();
  const scene = useScene();
  const nuitFile = useFileDeNuit();
  const objectif = useObjectif();
  const i = intentions[0];
  const situation = [...SITUATIONS, ...EFFETS, ...sujets(objectif)].find((x) => x.id === i);
  return (
    <button type="button" className="astuce" onClick={() => ouvrirFeuille('conseils')}>
      <span>
        <b>{deFile(i) ? titreConseils(i, nuitFile) : 'Pour une plus belle photo'}{deNuit(i) ? ` · ${SITUATIONS.length} situations` : deLightpainting(i) ? ` · ${EFFETS.length} effets` : ''}</b>
        {situation ? <strong>{situation.titre}. </strong> : null}
        {insecable(astuce(i, !!scene && scene.ev < SOMBRE, objectif))}
      </span>
      <Icon name="next" size={18} />
    </button>
  );
}

function Liste({ titre, points, ordre }: { titre: string; points: string[]; ordre?: boolean }) {
  const L = ordre ? 'ol' : 'ul';
  return (
    <div className="card">
      <h3>{titre}</h3>
      <L>{points.map((x) => <li key={x}>{insecable(x)}</li>)}</L>
    </div>
  );
}

/** Tout pour un filé : le sujet, puis les conseils du moment (jour ou nuit), le FG-20, la mise au point et le geste. */
function ConseilsFile({ r }: { r: Resultat }) {
  const e = useEntree();
  const nuit = useFileDeNuit();
  const i = useApp((s) => s.intentions[0]);
  if (!e || !i) return null;
  const [actuel, autre] = momentsFile(i, e, nuit).map((m, k) => (
    <div key={m.titre} className={k ? 'card moment' : 'card moment actuel'}>
      <h3>
        {m.titre}
        {!k && <span>Votre lumière</span>}
      </h3>
      <dl>
        {m.reperes.map((x) => (
          <div key={x.lumiere}>
            <dt>{x.lumiere}</dt>
            <dd>
              <span className="mono">{x.reglage}</span>
              {x.note && <small>{x.note}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <ul>{m.points.map((x) => <li key={x}>{insecable(x)}</li>)}</ul>
    </div>
  ));
  return (
    <>
      <Situations label="Sujet" liste={sujets(r.objectif)} />
      {actuel}
      <Liste titre="Réglez le FG-20" points={reglerFile(i, r, nuit)} ordre />
      <Liste titre="Placement et mise au point" points={pointFile(i, r)} />
      <Liste titre="Le geste" points={gesteFile(i)} ordre />
      {autre}
    </>
  );
}

/** Une situation s'applique d'un toucher, avec ses réglages pour la lumière mesurée ; un effet déplie sa méthode. */
function Situations({ label, liste, apres }: { label: string; liste: Situation[]; apres?: () => void }) {
  const e = useEntree();
  const { intentions, choisirIntention } = useApp();
  if (!e) return null;
  return (
    <div className="idees" role="group" aria-label={label}>
      {liste.map((x) => {
        const d = reglageSituation(x.id, e);
        const choisie = x.id === intentions[0];
        return (
          <div key={x.id} className={choisie ? 'idee-bloc choisie' : 'idee-bloc'}>
          <button
            type="button"
            className="idee"
            aria-pressed={choisie}
            onClick={() => {
              choisirIntention(x.id);
              apres?.();
            }}
          >
            <b>{x.titre}</b>
            <span>{insecable(x.comment)}</span>
            <span className="depart">
              <span className="mono">{d.reglage}</span>
              <span className="muted">{d.trepied ? 'Trépied' : 'Main levée'}</span>
            </span>
          </button>
          {choisie && x.etapes && <ol aria-label="La méthode">{x.etapes.map((t) => <li key={t}>{insecable(t)}</li>)}</ol>}
          </div>
        );
      })}
    </div>
  );
}

export function Conseils({ r, apres }: { r: Resultat; apres?: () => void }) {
  const film = useFilm();
  const iso = useIso();
  const scene = useScene();
  const { intentions, mainLevee } = useApp();
  const sombre = useFileDeNuit();
  const nuit = deNuit(intentions[0]);
  const peint = deLightpainting(intentions[0]);
  const suivi = deFile(intentions[0]);
  const appui = (nuit || (!peint && !suivi && sombre)) && r.mode !== 'B' && !trepiedVoulu(intentions[0]) ? conseilsAppui(film, iso, mainLevee, r.objectif, nuit) : null;
  const b = r.biais.total;
  const duFilm = conseilFilm(film, r.mode === 'A' ? 'A' : 'M');
  const autres = r.equivalences.filter((c) => c.ouverture.n !== r.couple.ouverture.n);
  return (
    <div className="col conseils">
      {appui && <Liste titre={appui.titre} points={appui.points} />}
      {nuit && <Situations label="Situation" liste={SITUATIONS} apres={apres} />}
      {peint && <Situations label="Effet" liste={EFFETS} />}
      {peint && <Liste titre="Pour une plus belle photo" points={astucesLightpainting(film, aLaLampe(intentions[0]))} />}
      {suivi && <ConseilsFile r={r} />}
      {!nuit && !peint && !suivi && (
        <div className="card">
          <h3>Pour une plus belle photo</h3>
          <p>{insecable(astuce(intentions[0], !!scene && scene.ev < SOMBRE, r.objectif))}</p>
        </div>
      )}
      {nuit && <Liste titre="Pour une plus belle photo" points={surPlace(film, r.objectif)} />}
      {nuit && <Liste titre="Matériel" points={materielNuit(film, iso)} />}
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
      {!aLaLampe(intentions[0]) && (
        <div className="card">
          <h3>{film.nom}</h3>
          <p>{duFilm}</p>
        </div>
      )}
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
