import { VITESSES } from '../domain/camera';
import { couplePourOuverture, formatIL, formatVitesse, type Resultat } from '../domain/exposure';
import { useFilm, useApp } from '../store';
import { OBJECTIF } from '../domain/lens';
import { Icon, Warn } from './ui';

/** Vitesses affichées sur la molette : 1/8 → 1/1000 */
const MOLETTE = VITESSES.filter((v) => v.tv >= 3);

export function Valeurs({ r }: { r: Resultat }) {
  const c = r.couple;
  const horsPlage = c.etat === 'tropRapide';
  const imposeO = r.impose?.type === 'ouverture';
  const imposeV = r.impose?.type === 'vitesse';
  return (
    <div className="values">
      <div className="val">
        <span className="caps">ISO</span>
        <span className="num">{r.isoEff}</span>
        <span className="sub">molette ASA</span>
      </div>
      <div className="val acc">
        <span className="caps">Ouverture</span>
        <span className="num">{c.ouverture.label}</span>
        <span className="sub">{imposeO ? 'imposée' : imposeV ? 'recalculée' : 'recommandée'}</span>
      </div>
      <div className={`val ${horsPlage ? 'bad' : 'acc'}`}>
        <span className="caps">Vitesse</span>
        <span className="num">{horsPlage ? `1/${1000 * Math.pow(2, c.tv - 10)}` : formatVitesse(c)}</span>
        <span className="sub">{horsPlage ? 'hors plage' : c.etat === 'poseB' ? 'pose B' : imposeV ? 'imposée · mode M' : 'mode M'}</span>
      </div>
    </div>
  );
}

export function Bagues({ r }: { r: Resultat }) {
  const film = useFilm();
  const imposer = useApp((s) => s.imposer);
  const c = r.couple;
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 12 }} className="muted">Touchez une valeur pour l’imposer : l’autre se recalcule.</span>
        {r.impose && (
          <button type="button" className="link" onClick={() => imposer(null)}>Recommandé</button>
        )}
      </div>
      <span className="caps" style={{ textTransform: 'none', letterSpacing: 0 }}>Bague des ouvertures ({OBJECTIF.nom})</span>
      <div className="ring" role="group" aria-label="Ouverture">
        {OBJECTIF.ouvertures.map((o) => {
          const k = couplePourOuverture(o, r.evCible, film);
          const on = o.n === c.ouverture.n;
          return (
            <button
              key={o.n}
              type="button"
              aria-pressed={on}
              data-bad={on && c.etat === 'tropRapide'}
              aria-label={`f/${o.n}${k.etat === 'tropRapide' ? ' (hors plage)' : ''}`}
              onClick={() => imposer({ type: 'ouverture', n: o.n })}
            >
              {o.n}
            </button>
          );
        })}
      </div>
      <span className="caps" style={{ textTransform: 'none', letterSpacing: 0, marginTop: 4 }}>Molette des vitesses (1/s)</span>
      <div className="ring" role="group" aria-label="Vitesse">
        {MOLETTE.map((v) => {
          const on = c.etat === 'ok' && c.tv === v.tv;
          const avIdeal = r.evCible - v.tv;
          const possible = avIdeal >= OBJECTIF.ouvertures[0].av - 0.5 && avIdeal <= OBJECTIF.ouvertures[OBJECTIF.ouvertures.length - 1].av + 0.5;
          return (
            <button
              key={v.tv}
              type="button"
              aria-pressed={on}
              className={possible ? '' : 'dim'}
              aria-label={`${v.label} seconde`}
              onClick={() => imposer({ type: 'vitesse', tv: v.tv })}
            >
              {v.label.replace('1/', '')}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Avertissements({ r }: { r: Resultat }) {
  return (
    <>
      {r.avertissements.map((a) => (
        <Warn key={a.code} niveau={a.niveau}>{a.message}</Warn>
      ))}
    </>
  );
}

export function Equivalences({ r }: { r: Resultat }) {
  const autres = r.equivalences.filter((c) => c.ouverture.n !== r.couple.ouverture.n);
  const nd = r.horsPlage.filter((h) => h.ouverture.av < r.couple.ouverture.av);
  if (!autres.length && !nd.length) return null;
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="label">Même exposition</span>
      <div className="equiv">
        {autres.map((c) => (
          <span key={c.ouverture.n}>
            {c.ouverture.label} · {formatVitesse(c)}
          </span>
        ))}
        {nd.map((h) => (
          <span key={h.ouverture.n} style={{ borderColor: 'var(--warn)', color: 'var(--warn-text)' }}>
            {h.ouverture.label} · 1/1000 + ND{h.nd}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Conseils({ r }: { r: Resultat }) {
  return (
    <div className="card">
      {r.conseils.map((c, i) => (
        <div key={i} className="row">
          <Icon name={i === 0 && c.startsWith('Mesure') ? 'target' : 'filter'} size={18} color="var(--accent)" sw={2} />
          <span style={{ fontSize: 13 }}>{c}</span>
        </div>
      ))}
    </div>
  );
}

export function Pourquoi({ r, ev }: { r: Resultat; ev: number }) {
  const b = r.biais.total;
  return (
    <div className="card">
      <span className="label">Pourquoi ces réglages</span>
      <p style={{ margin: 0, fontSize: 14 }}>
        Scène à <span className="mono">IL {fmt(ev)}</span> (ISO 100) → <span className="mono">IL {fmt(r.evCible)}</span> pour ISO {r.isoEff}
        {Math.abs(b) > 0.01 && <> avec un biais de <span className="mono">{formatIL(b)} IL</span></>}.
      </p>
      <p style={{ margin: 0, fontSize: 14 }}>{r.explication}</p>
    </div>
  );
}

const fmt = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',');
