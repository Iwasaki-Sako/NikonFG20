# Posemètre FG-20

Application Android qui calcule ISO, ouverture et vitesse pour un **Nikon FG-20** avec un **Nikkor 50 mm f/1.8**, à partir d'une photo prise au téléphone. Tout le calcul se fait sur le téléphone, sans réseau. Mise en page adaptée au **Galaxy Z Fold 5** plié et déplié.

## Obtenir l'APK

Chaque envoi sur `main` lance `.github/workflows/android.yml` : tests, construction, essai sur un téléphone simulé, puis dépôt de `posemetre-fg20.apk` dans **Releases → apk**.

Le dépôt de l'APK demande :

- un dépôt GitHub **privé** (Settings → General → Danger Zone) : seul le propriétaire connecté peut alors télécharger ;
- deux secrets (Settings → Secrets and variables → Actions) : `ANDROID_KEYSTORE_BASE64` (fichier PKCS12 encodé en base64, alias `posemetre`) et `ANDROID_KEYSTORE_PASSWORD`.

La clé de signature n'est jamais dans le dépôt. Sans elle, une nouvelle version ne peut pas s'installer par-dessus l'ancienne : gardez-en une copie.

## Développer

```powershell
npm install
npm run dev        # serveur local (aussi accessible depuis le téléphone sur le même Wi-Fi)
npm test           # tests unitaires du moteur (Vitest)
npm run test:e2e   # tests d'écran plié / déplié / hors ligne (Playwright)
npm run build      # version de production dans dist/
```

## Organisation

| Fichier | Rôle |
|---|---|
| `src/domain/camera.ts` | Nikon FG-20 : vitesses, ISO, mesure pondérée (valeurs « à vérifier » centralisées) |
| `src/domain/lens.ts` | Nikkor 50 f/1.8 : ouvertures, limite main levée |
| `src/domain/exposure.ts` | Moteur d'exposition (fonctions pures) |
| `src/domain/metering.ts` | Luminance linéaire, correction pondérée centrale, contraste, zones |
| `src/domain/synthese.ts` | Phrase et correction proposées sous les réglages |
| `src/domain/presets.ts` | Lumière Soleil / Nuages / Ombre, filtres |
| `src/data/films.json` | Catalogue de films (biais, réciprocité, push) |
| `src/store.ts` | État du parcours (Zustand) persisté dans IndexedDB |
| `src/db.ts` | Dexie : photos récentes, albums, vues |
| `src/screens.tsx` | Écrans pliés et dépliés |
| `src/lib/natif.ts` | Bouton retour et partage de fichiers dans l'APK |
| `src/lib/sauvegarde.ts` | Sauvegarde et restauration des albums |
| `android/` | Projet Android (Capacitor) |

## Points à vérifier sur le terrain

- Tables de réciprocité Tri-X et Velvia (`films.json`) : reprises des fiches fabricant, à confirmer.
- Mise au point minimale du 50 mm (0,45 m) et pas de correction d'exposition du FG-20.
- La mesure dépend de l'appareil photo Samsung : en mode HDR ou nuit, l'app signale « mesure peu fiable ».
