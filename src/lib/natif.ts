// Ce qui change quand l'appli tourne dans l'APK Android plutôt que dans un navigateur.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const NATIF = Capacitor.isNativePlatform();

/** Bouton retour d'Android : écran précédent, puis mise en arrière-plan depuis « Mes albums ». */
export function brancherRetour() {
  if (!NATIF) return;
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) history.back();
    else void App.minimizeApp();
  });
}

/** Enregistre un fichier : téléchargement sur le web, menu de partage dans l'APK. */
export async function enregistrerFichier(nom: string, contenu: string, type: string) {
  if (NATIF) {
    const { uri } = await Filesystem.writeFile({ path: nom, data: contenu, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: nom, files: [uri], dialogTitle: 'Enregistrer ou envoyer' });
    } catch {
      /* partage refermé sans choisir */
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
