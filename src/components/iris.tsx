import { useRef, useState, type CSSProperties } from 'react';
import { FileButton } from './ui';

const LAMES = 8;
/** durée de l'ouverture avant que l'appareil photo ne prenne la place */
const OUVERTURE = 620;
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Le logo de l'appli, en diaphragme : le disque ambre est fait de lames qui s'écartent en tournant.
 * Chaque lame est un secteur rigide ; écarter sa pointe du centre dessine une ouverture à huit côtés.
 */
export function BoutonIris({ busy, onFile }: { busy: boolean; onFile: (f: File | undefined) => void }) {
  const dessin = useRef<SVGSVGElement>(null);
  const [eclat, setEclat] = useState<CSSProperties | null>(null);
  const ouvrir = async () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = dessin.current!.getBoundingClientRect();
    setEclat({ '--x': `${b.left + b.width / 2}px`, '--y': `${b.top + b.height / 2}px`, '--r': `${b.width * 0.33}px` } as CSSProperties);
    await attendre(OUVERTURE);
    // l'appareil photo s'affiche par-dessus ; au retour, l'iris est refermé
    void attendre(900).then(() => setEclat(null));
  };
  return (
    <>
      <FileButton capture className={eclat ? 'iris ouvert' : 'iris'} label="Prendre une photo" avant={ouvrir} onFile={onFile}>
        <svg ref={dessin} viewBox="-100 -100 200 200" aria-hidden="true">
          <defs>
            <radialGradient id="iris-lumiere">
              <stop offset="0" stopColor="#fffdf5" />
              <stop offset=".55" stopColor="#ffe6b0" />
              <stop offset="1" stopColor="#f5c16c" />
            </radialGradient>
            <linearGradient id="iris-lame" gradientUnits="userSpaceOnUse" x1="-30" x2="34">
              <stop offset="0" stopColor="#ffca70" />
              <stop offset=".5" stopColor="#e8a33d" />
              <stop offset="1" stopColor="#a9651a" />
            </linearGradient>
            <clipPath id="iris-fenetre">
              <circle r="66" />
            </clipPath>
          </defs>
          <circle className="bague" r="90" />
          <circle r="66" fill="url(#iris-lumiere)" />
          <g clipPath="url(#iris-fenetre)">
            <g className="lames">
              {Array.from({ length: LAMES }, (_, k) => (
                <g key={k} transform={`rotate(${(360 / LAMES) * k})`}>
                  <path d="M0 0L-83 200L83 200z" fill="url(#iris-lame)" />
                </g>
              ))}
            </g>
          </g>
        </svg>
        <span>{busy ? 'Lecture de la photo…' : 'Prendre une photo'}</span>
      </FileButton>
      {eclat && <div className="eclat" style={eclat} aria-hidden="true" />}
    </>
  );
}
