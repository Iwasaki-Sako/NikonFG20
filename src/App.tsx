import { useEffect, useState } from 'react';
import { useApp, type EtatHistorique } from './store';
import { Toaster } from './components/ui';
import { Album, Albums, ChoixFilm, NomAlbum, Photo, Reglages } from './screens';

const SESSION = 'fg20-session';

/** Au lancement on part des albums ; un simple rechargement garde l'écran en cours. */
function demarrer() {
  let reprise = false;
  try {
    reprise = sessionStorage.getItem(SESSION) === '1';
    sessionStorage.setItem(SESSION, '1');
  } catch {
    /* stockage de session indisponible */
  }
  const { etape, feuille, pelliculeId, nomNeuf } = useApp.getState();
  const orphelin = ((etape === 'album' || etape === 'photo' || etape === 'reglages') && !pelliculeId) || ((etape === 'nom' || etape === 'film') && nomNeuf === null);
  if (!reprise || orphelin) useApp.setState({ etape: 'albums', feuille: '', nomNeuf: null });
  else if (feuille) useApp.setState({ feuille: '' });
}

function useHydrate() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let fait = false;
    const f = () => {
      if (fait) return;
      fait = true;
      demarrer();
      setOk(true);
    };
    const off = useApp.persist.onFinishHydration(f);
    if (useApp.persist.hasHydrated()) f();
    return off;
  }, []);
  return ok;
}

function useHistorique() {
  useEffect(() => {
    const { etape } = useApp.getState();
    const prof = etape === 'albums' ? 0 : ((history.state as EtatHistorique | null)?.prof ?? 0);
    history.replaceState({ etape, feuille: '', prof } satisfies EtatHistorique, '');
    const f = (e: PopStateEvent) => {
      const s = e.state as EtatHistorique | null;
      const { nomNeuf, pelliculeId } = useApp.getState();
      if (!s?.etape || s.etape === 'albums') return useApp.setState({ etape: 'albums', feuille: '', nomNeuf: null });
      if (nomNeuf === null && s.etape === 'nom') return history.back();
      if (nomNeuf === null && s.etape === 'film') {
        // album déjà créé : revenir en arrière montre ses vues, pas le choix du film
        history.replaceState({ ...s, etape: 'album', feuille: '' }, '');
        return useApp.setState({ etape: 'album', feuille: '' });
      }
      if (!pelliculeId && s.etape !== 'nom' && s.etape !== 'film') return history.back();
      useApp.setState({ etape: s.etape, feuille: s.feuille ?? '' });
    };
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);
}

function Ecran() {
  const etape = useApp((s) => s.etape);
  useHistorique();
  switch (etape) {
    case 'nom':
      return <NomAlbum />;
    case 'film':
      return <ChoixFilm />;
    case 'album':
      return <Album />;
    case 'photo':
      return <Photo />;
    case 'reglages':
      return <Reglages />;
    default:
      return <Albums />;
  }
}

export default function App() {
  const pret = useHydrate();
  if (!pret) return null;
  return (
    <>
      <Ecran />
      <Toaster />
    </>
  );
}
