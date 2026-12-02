# Posemètre FG-20

Application web progressive (PWA) qui calcule ISO, ouverture et vitesse pour un **Nikon FG-20** avec un **Nikkor 50 mm f/1.8**, à partir d'une photo prise au téléphone. Tout le calcul se fait sur le téléphone, sans réseau. Mise en page adaptée au **Galaxy Fold 5** plié (écran externe) et déplié (écran interne).

Coût : **0 €**. Pas de Play Store, pas de serveur payant.

## Installer sur le Galaxy Fold 5 (gratuit, via GitHub Pages)

1. Créez un compte GitHub gratuit, puis un **nouveau dépôt** (par exemple `posemetre-fg20`, public).
2. Envoyez **le contenu de ce dossier** à la racine du dépôt :
   ```powershell
   git init; git add .; git commit -m "Posemètre FG-20"; git branch -M main
   git remote add origin https://github.com/<votre-compte>/posemetre-fg20.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages → Source : GitHub Actions**. Le workflow `.github/workflows/deploy.yml` lance les tests, construit l'app et la publie.
4. Sur le Fold, ouvrez `https://<votre-compte>.github.io/posemetre-fg20/` dans **Chrome** (ou Samsung Internet), menu **⋮ → Ajouter à l'écran d'accueil / Installer l'application**.
5. Ouvrez-la une fois avec du réseau : elle est ensuite **entièrement utilisable hors ligne**.

Les mises à jour se font toutes seules : poussez sur `main`, l'app se met à jour au prochain lancement avec réseau.

> Alternative sans compte Git : `npm run build`, puis glissez le dossier `dist/` sur https://app.netlify.com/drop (gratuit).

## Développer

```powershell
npm install
npm run dev        # serveur local (aussi accessible depuis le téléphone sur le même Wi-Fi)
npm test           # tests unitaires du moteur (Vitest)
npm run test:e2e   # tests d'écran plié / déplié / hors ligne (Playwright)
npm run build      # version de production dans dist/
```

Sur le réseau local en HTTP, le téléphone peut tester l'interface et l'appareil photo, mais le mode hors ligne (service worker) n'est actif qu'en HTTPS : utilisez GitHub Pages pour l'installer.

## Organisation

| Fichier | Rôle |
|---|---|
| `src/domain/camera.ts` | Nikon FG-20 : vitesses, ISO, mesure pondérée (valeurs « à vérifier » centralisées) |
| `src/domain/lens.ts` | Nikkor 50 f/1.8 : ouvertures, limite main levée |
| `src/domain/exposure.ts` | Moteur d'exposition (fonctions pures) |
| `src/domain/metering.ts` | Luminance linéaire, correction pondérée centrale, contraste, zones |
| `src/domain/text.ts` | Analyse locale du texte libre → intentions |
| `src/domain/presets.ts` | Lumière Soleil / Nuages / Ombre, filtres |
| `src/data/films.json` | Catalogue de films (biais, réciprocité, push) |
| `src/store.ts` | État du parcours (Zustand) persisté dans IndexedDB |
| `src/db.ts` | Dexie : photos récentes, pellicules, vues du carnet |
| `src/screens.tsx` | Écrans pliés et dépliés |

## Points à vérifier sur le terrain

- Tables de réciprocité Tri-X et Velvia (`films.json`) : reprises des fiches fabricant, à confirmer.
- Mise au point minimale du 50 mm (0,45 m) et pas de correction d'exposition du FG-20.
- La mesure dépend de l'appareil photo Samsung : en mode HDR ou nuit, l'app signale « mesure peu fiable ».
