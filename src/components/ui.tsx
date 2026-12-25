import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { NATIF } from '../lib/natif';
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
  close: <path d="M6 6l12 12M18 6L6 18" />,
  next: <path d="M9 6l6 6-6 6" />,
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

interface Message {
  texte: string;
  action?: { label: string; faire: () => void };
}
let toastSetter: ((m: Message | null) => void) | null = null;
export function toast(texte: string, action?: Message['action']) {
  toastSetter?.({ texte, action });
}
export function Toaster() {
  const [m, setM] = useState<Message | null>(null);
  useEffect(() => {
    toastSetter = setM;
    return () => {
      toastSetter = null;
    };
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(null), m.action ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [m]);
  if (!m) return null;
  return (
    <div className="toast">
      <span role="status">{m.texte}</span>
      {m.action && (
        <button
          type="button"
          onClick={() => {
            m.action!.faire();
            setM(null);
          }}
        >
          {m.action.label}
        </button>
      )}
    </div>
  );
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
  tout,
  children,
}: {
  capture?: boolean;
  /** accepte tout fichier, pas seulement les images */
  tout?: boolean;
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
        accept={tout ? undefined : 'image/*'}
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

/** Rien à signaler en ligne : l'appli calcule tout sur le téléphone. */
export function HorsLigne() {
  const online = useOnline();
  if (online) return null;
  return (
    <span className="badge" role="status">
      <Icon name="offline" size={14} color="var(--accent)" sw={2} /> Hors ligne
    </span>
  );
}

/** Panneau qui monte du bas ; le bouton retour d'Android le ferme. */
export function Panneau({ titre, children }: { titre: string; children: ReactNode }) {
  const retour = useApp((s) => s.retour);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    document.body.style.overflow = 'hidden';
    const f = (e: KeyboardEvent) => e.key === 'Escape' && useApp.getState().retour();
    window.addEventListener('keydown', f);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', f);
      avant?.focus?.();
    };
  }, []);
  return (
    <div className="voile" onClick={(e) => e.target === e.currentTarget && retour()}>
      <div className="panneau" role="dialog" aria-modal="true" aria-label={titre} ref={ref} tabIndex={-1}>
        <header>
          <h2>{titre}</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={retour}>
            <Icon name="close" />
          </button>
        </header>
        <div className="corps">{children}</div>
      </div>
    </div>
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
  NATIF ||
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

/** Photo entière, jamais rognée, avec le cercle de mesure du FG-20. */
export function Viewfinder({ photo, zones, children }: { photo: PhotoAnalysee; zones?: boolean; children?: ReactNode }) {
  const src = useSource(photo);
  const [ratio, setRatio] = useState(3 / 4);
  return (
    <div className="viewfinder" style={{ '--ar': ratio } as CSSProperties}>
      <img src={src} alt="Photo de la scène" onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
      {zones && <img className="zones" src={photo.zones} alt="" aria-hidden="true" />}
      <div className="metering" aria-hidden="true" />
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
