import { useEffect, useState } from 'react';
import { useApp, type Etape } from './store';
import { Toaster, useWide } from './components/ui';
import { Capture, CaptureDeplie, Carnet, Film, Galerie, Intention, Resultat, ResultatDeplie } from './screens';

function useHydrate() {
  const [ok, setOk] = useState(useApp.persist.hasHydrated());
  useEffect(() => {
    const off = useApp.persist.onFinishHydration(() => setOk(true));
    if (useApp.persist.hasHydrated()) setOk(true);
    return off;
  }, []);
  return ok;
}

/** Bouton retour Android : chaque étape est une entrée d'historique. */
function useHistorique() {
  useEffect(() => {
    history.replaceState({ etape: useApp.getState().etape }, '');
    const f = (e: PopStateEvent) => {
      const etape = (e.state?.etape as Etape | undefined) ?? 'capture';
      useApp.getState().aller(etape, false);
    };
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);
}

function Ecran() {
  const etape = useApp((s) => s.etape);
  const wide = useWide();
  useHistorique();
  if (wide) {
    switch (etape) {
      case 'galerie':
        return <Galerie />;
      case 'carnet':
        return <Carnet />;
      case 'resultat':
        return <ResultatDeplie />;
      default:
        return <CaptureDeplie />;
    }
  }
  switch (etape) {
    case 'galerie':
      return <Galerie />;
    case 'film':
      return <Film />;
    case 'intention':
      return <Intention />;
    case 'resultat':
      return <Resultat />;
    case 'carnet':
      return <Carnet />;
    default:
      return <Capture />;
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
