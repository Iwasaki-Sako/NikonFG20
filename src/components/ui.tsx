import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '../store';
import { db } from '../db';
import { analyserFichier, type PhotoAnalysee } from '../lib/image';

// ---------- Icônes (SVG au trait) ----------

const paths = {
  logo: <><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="3.8" /><path d="M12 2.5v3.4M12 18.1v3.4M2.5 12h3.4M18.1 12h3.4" /></>,
  offline: <><path d="M3 3l18 18" /><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 4.2-2.4M14.8 10.2A10 10 0 0 1 19 12.6M2 8.8a15 15 0 0 1 4.4-2.7M12 20h.01" /></>,
  bars: <path d="M4 20v-3M9 20v-7M14 20v-11M19 20V5" />,
  gallery: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-5-5-9 8" /></>,
  notebook: <path d="M4 5h16M4 12h16M4 19h10" />,
  back: <path d="M15 5l-7 7 7 7" />,
  warn: <><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17v.5" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" /></>,
  filter: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  download: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
  film: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 3v18M16 3v18M4 8h4M4 13h4M16 8h4M16 13h4" /></>,
} as const;

export type NomIcone = keyof typeof paths;

export function Icon({ name, size = 22, color = 'currentColor', sw = 1.8 }: { name: NomIcone; size?: number; color?: string; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

// ---------- Hooks ----------

export function useWide(): boolean {
  const q = '(min-width: 600px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setWide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return wide;
}

export function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

let toastSetter: ((m: string | null) => void) | null = null;
export function toast(m: string) {
  toastSetter?.(m);
}
export function Toaster() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => {
    toastSetter = setM;
    return () => {
      toastSetter = null;
    };
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(null), 2600);
    return () => clearTimeout(t);
  }, [m]);
  return m ? <div className="toast" role="status">{m}</div> : null;
}

/** Import d'une photo (appareil ou galerie) → analyse → store + historique local. */
export function useImport() {
  const setPhoto = useApp((s) => s.setPhoto);
  const [busy, setBusy] = useState(false);
  const traiter = async (file: File | undefined, apres?: (p: PhotoAnalysee) => void) => {
    if (!file) return;
    setBusy(true);
    try {
      const p = await analyserFichier(file);
      try {
        // copie en mémoire : le fichier temporaire de l'appareil photo peut disparaître
        await db.originaux.put({ id: p.id, blob: new Blob([await file.arrayBuffer()], { type: file.type }) });
        void navigator.storage?.persist?.();
      } catch (e) {
        console.error(e);
        toast('Stockage plein : photo affichée en qualité réduite');
      }
      setPhoto(p);
      await db.photos.put(p);
      const vieilles = await db.photos.orderBy('ajoutee').reverse().offset(30).primaryKeys();
      if (vieilles.length) {
        await db.photos.bulkDelete(vieilles);
        await db.originaux.bulkDelete(vieilles);
      }
      apres?.(p);
    } catch (e) {
      console.error(e);
      toast('Impossible de lire cette image');
    } finally {
      setBusy(false);
    }
  };
  return { busy, traiter };
}

export function FileButton({
  capture,
  onFile,
  className,
  label,
  children,
}: {
  capture?: boolean;
  onFile: (f: File | undefined) => void;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={() => ref.current?.click()}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        {...(capture ? { capture: 'environment' as const } : {})}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </>
  );
}

// ---------- Éléments partagés ----------

export function NetBadge() {
  const online = useOnline();
  return (
    <span className="badge" role="status">
      {online ? <Icon name="bars" size={14} color="var(--ok)" sw={2} /> : <Icon name="offline" size={14} color="var(--accent)" sw={2} />}
      {online ? 'Réseau mobile' : 'Hors ligne'}
    </span>
  );
}

export function NetHint() {
  const online = useOnline();
  return (
    <p className="hint">
      {online ? 'Réseau mobile : carnet synchronisé, calcul toujours local' : 'Hors ligne : tout est calculé sur le téléphone'}
    </p>
  );
}

// ---------- Installation (PWA) ----------

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installEvent: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as BeforeInstallPromptEvent;
    installListeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    installListeners.forEach((f) => f());
  });
}

const estInstallee = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function InstallBanner() {
  const [, maj] = useState(0);
  const [masque, setMasque] = useState(() => {
    try {
      return localStorage.getItem('install-masque') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const f = () => maj((n) => n + 1);
    installListeners.add(f);
    return () => {
      installListeners.delete(f);
    };
  }, []);
  if (estInstallee() || masque) return null;
  const masquer = () => {
    setMasque(true);
    try {
      localStorage.setItem('install-masque', '1');
    } catch {
      /* stockage indisponible */
    }
  };
  // navigateur intégré (lien ouvert depuis Gmail, WhatsApp…) : pas d'installation possible
  const integre = /; wv\)|FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent);
  return (
    <div className="card info">
      <div className="row">
        <Icon name="download" size={18} color="var(--accent)" sw={2} />
        <div className="col" style={{ gap: 4, flex: 1 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Installer l’application</span>
          <span className="muted" style={{ fontSize: 13 }}>
            {installEvent
              ? 'Ajoute le Posemètre à l’écran d’accueil : il s’ouvre en plein écran et fonctionne hors ligne.'
              : integre
                ? 'Ouvrez cette page dans Chrome (menu ⋮ → « Ouvrir dans Chrome »), puis installez-la.'
                : 'Dans Chrome : menu ⋮ en haut à droite → « Installer l’application » (ou « Ajouter à l’écran d’accueil »).'}
          </span>
        </div>
      </div>
      <div className="grid2">
        <button type="button" className="btn small" onClick={masquer}>Plus tard</button>
        {installEvent ? (
          <button
            type="button"
            className="btn small primary"
            onClick={async () => {
              const ev = installEvent;
              if (!ev) return;
              await ev.prompt();
              await ev.userChoice;
              installEvent = null;
              maj((n) => n + 1);
            }}
          >
            Installer
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <Icon name="logo" size={28} color="var(--accent)" />
      <span>Posemètre FG-20</span>
    </div>
  );
}

export function Seg<T extends string | number | boolean>({
  options,
  value,
  onChange,
  label,
}: {
  options: { v: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={o.v === value} disabled={o.disabled} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** URL du fichier d'origine ; la miniature ne sert que le temps du chargement (ou pour les anciennes photos). */
function useSource(photo: PhotoAnalysee | null): string | undefined {
  const id = photo?.id;
  const [orig, setOrig] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let url: string | null = null;
    let actif = true;
    db.originaux.get(id).then((o) => {
      if (!actif || !o) return;
      url = URL.createObjectURL(o.blob);
      setOrig({ id, url });
    }, console.error);
    return () => {
      actif = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return orig && orig.id === id ? orig.url : photo?.miniature;
}

export function Viewfinder({
  photo,
  zones,
  children,
  empty,
}: {
  photo: PhotoAnalysee | null;
  zones?: boolean;
  children?: ReactNode;
  empty?: ReactNode;
}) {
  const src = useSource(photo);
  const [ratio, setRatio] = useState(3 / 4);
  return (
    <div className={photo ? 'viewfinder photo' : 'viewfinder'} style={{ '--ar': ratio } as CSSProperties}>
      {photo ? (
        <img
          src={src}
          alt="Photo de la scène"
          // cadre aux proportions de la photo : rien n'est rogné
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
        />
      ) : <div className="empty">{empty}</div>}
      {photo && zones && <img className="zones" src={photo.zones} alt="" aria-hidden="true" />}
      <div className="metering" aria-hidden="true" />
      <span className="corner tl" aria-hidden="true" />
      <span className="corner tr" aria-hidden="true" />
      <span className="corner bl" aria-hidden="true" />
      <span className="corner br" aria-hidden="true" />
      {children}
    </div>
  );
}

export function Warn({ children, niveau = 'warn' }: { children: ReactNode; niveau?: 'warn' | 'info' }) {
  return (
    <div className={`card ${niveau}`} role={niveau === 'warn' ? 'alert' : undefined}>
      <div className="row">
        <Icon name={niveau === 'warn' ? 'warn' : 'info'} size={18} color={niveau === 'warn' ? 'var(--warn-text)' : 'var(--accent)'} sw={2} />
        <span style={{ fontSize: 13 }}>{children}</span>
      </div>
    </div>
  );
}
