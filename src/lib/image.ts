// Traitement d'une photo dans le navigateur : EXIF, miniature, luminance, zones.
import exifr from 'exifr';
import { evDepuisExif, type ExifExpo } from '../domain/exposure';
import { analyserLuminance, carteZones, luminanceDepuisRGBA, type NiveauContraste } from '../domain/metering';

export interface PhotoAnalysee {
  id: string;
  nom: string;
  ajoutee: number;
  /** date de prise de vue (EXIF) ou date du fichier */
  date: string;
  miniature: string;
  /** calque des zones (PNG) : ambre = hautes lumières, bleu = ombres bouchées */
  zones: string;
  exif: ExifExpo | null;
  ev100Exif: number | null;
  fiable: boolean;
  correctionIL: number;
  /** absent sur les photos analysées avant la compensation */
  sujetIL?: number;
  contrasteIL: number;
  contraste: NiveauContraste;
  /** part de pixels brûlés / bouchés en % */
  hautesLumieres: number;
  ombres: number;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

async function chargerBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    URL.revokeObjectURL(url);
    return img;
  }
}

export async function lireExif(file: Blob): Promise<{ expo: ExifExpo | null; date?: Date }> {
  try {
    const t = await exifr.parse(file, {
      pick: ['FNumber', 'ExposureTime', 'ISO', 'ISOSpeedRatings', 'PhotographicSensitivity', 'BrightnessValue', 'DateTimeOriginal'],
    });
    if (!t) return { expo: null };
    const iso = t.ISO ?? t.ISOSpeedRatings ?? t.PhotographicSensitivity;
    const expo: ExifExpo = {
      fNumber: t.FNumber,
      exposureTime: t.ExposureTime,
      iso: Array.isArray(iso) ? iso[0] : iso,
      brightnessValue: t.BrightnessValue,
    };
    const complet = expo.fNumber && expo.exposureTime && expo.iso;
    return { expo: complet ? expo : null, date: t.DateTimeOriginal instanceof Date ? t.DateTimeOriginal : undefined };
  } catch {
    return { expo: null };
  }
}

export async function analyserFichier(file: File): Promise<PhotoAnalysee> {
  const [{ expo, date }, bmp] = await Promise.all([lireExif(file), chargerBitmap(file)]);
  const W = bmp.width;
  const H = bmp.height;

  // miniature (640 px de grand côté)
  const k = Math.min(1, 640 / Math.max(W, H));
  const mc = canvas(Math.round(W * k), Math.round(H * k));
  mc.getContext('2d')!.drawImage(bmp, 0, 0, mc.width, mc.height);
  const miniature = mc.toDataURL('image/jpeg', 0.8);

  // analyse (~256 px)
  const a = Math.min(1, 256 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * a));
  const h = Math.max(1, Math.round(H * a));
  const ac = canvas(w, h);
  const ctx = ac.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const lum = luminanceDepuisRGBA(data, w, h);
  const an = analyserLuminance(lum, w, h);

  // calque des zones
  const z = carteZones(lum, an.lc);
  const zc = canvas(w, h);
  const zctx = zc.getContext('2d')!;
  const img = zctx.createImageData(w, h);
  let nh = 0;
  let nb = 0;
  for (let i = 0; i < z.length; i++) {
    if (z[i] === 1) {
      nh++;
      img.data.set([232, 163, 61, 255], i * 4);
    } else if (z[i] === -1) {
      nb++;
      img.data.set([127, 176, 224, 255], i * 4);
    }
  }
  zctx.putImageData(img, 0, 0);
  if ('close' in bmp) bmp.close();

  const m = expo ? evDepuisExif(expo) : null;
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    nom: file.name,
    ajoutee: Date.now(),
    date: (date ?? new Date(file.lastModified || Date.now())).toISOString(),
    miniature,
    zones: zc.toDataURL('image/png'),
    exif: expo,
    ev100Exif: m ? m.ev100 : null,
    fiable: m ? m.fiable : true,
    correctionIL: an.correctionIL,
    sujetIL: an.sujetIL,
    contrasteIL: an.contrasteIL,
    contraste: an.contraste,
    hautesLumieres: (100 * nh) / z.length,
    ombres: (100 * nb) / z.length,
  };
}
