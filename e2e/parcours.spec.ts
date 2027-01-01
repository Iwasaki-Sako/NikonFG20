import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const estDeplie = (page: Page) => (page.viewportSize()?.width ?? 0) >= 600;
const bouton = (page: Page, name: string | RegExp, exact = false) => page.getByRole('button', { name, exact });
const sortie = (page: Page, nom: string) => page.locator(`output[aria-label="${nom}"]`);

async function sansDebord(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

/** JPEG 4:3 uni ; avec EXIF 1/100 s, f/4, ISO 100 (IL 10,6) si demandé. */
async function jpeg(page: Page, exif = false, w = 1200, sujet: '' | 'contreJour' | 'nuit' = '') {
  const b64 = await page.evaluate(([w, sujet]) => {
    const c = document.createElement('canvas');
    c.width = w as number;
    c.height = (c.width * 3) / 4;
    const x = c.getContext('2d')!;
    x.fillStyle = '#777';
    x.fillRect(0, 0, c.width, c.height);
    if (sujet === 'nuit') {
      x.fillStyle = '#000';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#ff50d0';
      x.fillRect(c.width * 0.05, c.height * 0.1, c.width * 0.2, c.height * 0.2);
      x.fillStyle = '#50e0ff';
      x.fillRect(c.width * 0.75, c.height * 0.3, c.width * 0.2, c.height * 0.15);
    }
    if (sujet === 'contreJour') {
      x.fillStyle = '#444';
      x.beginPath();
      x.arc(c.width / 2, c.height / 2, c.height / 4, 0, 7);
      x.fill();
    }
    return c.toDataURL('image/jpeg', 0.95).split(',')[1];
  }, [w, sujet] as const);
  const brut = Buffer.from(b64, 'base64');
  if (!exif) return brut;
  const t = Buffer.alloc(84);
  t.write('MM', 0, 'latin1');
  t.writeUInt16BE(42, 2);
  t.writeUInt32BE(8, 4);
  const champ = (o: number, tag: number, type: number, val: number) => {
    t.writeUInt16BE(tag, o);
    t.writeUInt16BE(type, o + 2);
    t.writeUInt32BE(1, o + 4);
    if (type === 3) t.writeUInt16BE(val, o + 8);
    else t.writeUInt32BE(val, o + 8);
  };
  t.writeUInt16BE(1, 8);
  champ(10, 0x8769, 4, 26);
  t.writeUInt16BE(3, 26);
  champ(28, 0x829a, 5, 68);
  champ(40, 0x829d, 5, 76);
  champ(52, 0x8827, 3, sujet === 'nuit' ? 1600 : 100);
  [1, 100, 4, 1].forEach((v, i) => t.writeUInt32BE(v, 68 + 4 * i));
  const corps = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]);
  const tete = Buffer.from([0xff, 0xe1, 0, 0]);
  tete.writeUInt16BE(corps.length + 2, 2);
  return Buffer.concat([brut.subarray(0, 2), tete, corps, brut.subarray(2)]);
}

async function creer(page: Page, nom: string, film: RegExp) {
  await bouton(page, 'Nouvel album').click();
  await page.getByLabel('Nom de l’album').fill(nom);
  await bouton(page, 'Choisir la pellicule').click();
  await sansDebord(page);
  await bouton(page, film).click();
}

async function importer(page: Page, buffer: Buffer) {
  await page.locator('input[type=file]').last().setInputFiles({ name: 'scene.jpg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByAltText('Photo de la scène')).toBeVisible();
}

/** Album HP5, photo sans EXIF, plein soleil, fond flou. */
async function jusquAuxReglages(page: Page) {
  await page.goto('/');
  await creer(page, 'Lac', /HP5/);
  await importer(page, await jpeg(page));
  await bouton(page, /^Plein soleil/).click();
  await bouton(page, 'Fond flou').click();
}

test('parcours complet : album → pellicule → photo → réglages → vue notée', async ({ page }) => {
  await jusquAuxReglages(page);
  // IL 15 + 2 (ISO 400) − 1/3 biais = 16,67 → f/11 · 1/1000
  await expect(sortie(page, 'Ouverture')).toHaveText('f/11');
  await expect(sortie(page, 'Vitesse')).toHaveText('1/1000');
  await expect(page.getByText('Approchez-vous du sujet').first()).toBeVisible();
  await sansDebord(page);
  await bouton(page, 'Noter la vue').click();
  await expect(page.getByText('Vue 1 notée')).toBeVisible();
  await expect(page.getByText('1 / 36 ·')).toBeVisible();
  // on reste sur place : autre vue à partir de la même photo
  await bouton(page, 'Tout net').click();
  await bouton(page, 'Noter la vue 2').click();
  await expect(page.getByText('Vue 2 notée')).toBeVisible();
  await expect(page.getByText('2 / 36 ·')).toBeVisible();
  await bouton(page, 'Annuler').click();
  await expect(page.getByText('1 / 36 ·')).toBeVisible();
  await expect(bouton(page, 'Noter la vue 2')).toBeVisible();
  // nouvelle photo, dans le même album
  await bouton(page, 'Nouvelle photo').click();
  await expect(bouton(page, 'Prendre une photo').first()).toBeVisible();
  await expect(page.getByLabel('1 vue sur 36')).toBeVisible();
  await importer(page, await jpeg(page));
  // retour direct à l'album, puis à la liste
  await bouton(page, 'Retour aux vues de l’album').click();
  await expect(page.locator('.entry')).toHaveCount(1);
  await page.goBack();
  await expect(page.locator('.album')).toHaveCount(1);
});

test('la lumière est lue dans l’EXIF de la photo', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Exif', /HP5/);
  await importer(page, await jpeg(page, true));
  await expect(bouton(page, /^Lumière · IL 1\d/)).toBeVisible();
  await expect(sortie(page, 'Ouverture')).toBeVisible();
});

test('un album s’ouvre sur ses vues ; commentaire et lieu ; suppressions', async ({ page }) => {
  await jusquAuxReglages(page);
  await bouton(page, 'Noter la vue').click();
  await bouton(page, 'Retour aux vues de l’album').click();
  await bouton(page, 'Retour aux albums').click();
  await bouton(page, /Lac.*1 \/ 36/).click();
  await expect(page.locator('.entry')).toHaveCount(1);
  await bouton(page, /^Vue 1 :/).click();
  await page.getByLabel('Commentaire').fill('Portrait au ponton');
  await page.getByLabel('Lieu', { exact: true }).fill('Annecy');
  await bouton(page, 'Enregistrer').click();
  await expect(page.getByText('Portrait au ponton · Annecy')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Portrait au ponton · Annecy')).toBeVisible();
  // GPS refusé : message, pas de blocage
  await bouton(page, /^Vue 1 :/).click();
  await expect(page.getByLabel('Commentaire')).toHaveValue('Portrait au ponton');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await bouton(page, 'Renommer l’album').click();
  await page.getByRole('dialog').getByLabel('Nom de l’album').fill('Lac d’hiver');
  await bouton(page, 'Enregistrer').click();
  await expect(page.getByRole('heading', { name: 'Lac d’hiver' })).toBeVisible();

  page.once('dialog', (d) => d.dismiss());
  await bouton(page, 'Supprimer la vue 1').click();
  await expect(page.locator('.entry')).toHaveCount(1);
  page.on('dialog', (d) => d.accept());
  await bouton(page, 'Supprimer la vue 1').click();
  await expect(page.getByText('Aucune vue pour l’instant')).toBeVisible();
  await bouton(page, 'Supprimer l’album').click();
  await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
  await expect(page.locator('.album')).toHaveCount(0);
});

test('Metropolis : l’ISO est demandé et vaut pour l’album', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Ville', /Metropolis/);
  await expect(page.getByRole('dialog')).toBeVisible();
  await bouton(page, /^400/).click();
  await bouton(page, 'Valider').click();
  await expect(page.getByText('ISO 400')).toBeVisible();
  // retour Android : les vues de l'album, puis la liste
  await page.goBack();
  await expect(page.getByText('Aucune vue pour l’instant')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.album')).toHaveCount(1);
  await expect(page.locator('.album .iso-pill')).toHaveText('400');
  await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
});

test('ouverture manuelle hors plage : ND signalé et correction en un geste', async ({ page }) => {
  await jusquAuxReglages(page);
  const ouvrir = bouton(page, 'Ouvrir d’un cran');
  while ((await sortie(page, 'Ouverture').textContent()) !== 'f/2.8') await ouvrir.click();
  await expect(page.locator('.synthese')).toContainText('ND');
  await sansDebord(page);
  await bouton(page, 'Fermer à f/11').click();
  await expect(sortie(page, 'Vitesse')).toHaveText('1/1000');
});

test('ISO manuel : retour affiché et réglages recalculés', async ({ page }) => {
  await jusquAuxReglages(page);
  await bouton(page, 'ISO 400', true).click();
  await page.getByLabel(/Autre valeur/).selectOption('200');
  await expect(page.locator('.iso-avis').first()).toContainText('Surexposition de 1 IL');
  await bouton(page, 'Valider').click();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/8');
  await bouton(page, 'ISO 200', true).click();
  await bouton(page, /^800/).click();
  await expect(page.locator('.iso-avis').first()).toContainText('push +1');
  await bouton(page, /^400/).click();
  await bouton(page, 'Valider').click();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/11');
});

test('l’état survit au rechargement (plier / déplier)', async ({ page }) => {
  await jusquAuxReglages(page);
  await expect(sortie(page, 'Ouverture')).toHaveText('f/11');
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: estDeplie(page) ? 344 : 884, height: 900 });
  await page.reload();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/11');
  await sansDebord(page);
});

test('nouveau lancement : on repart des albums', async ({ page, context }) => {
  await jusquAuxReglages(page);
  await page.waitForTimeout(300);
  await page.close();
  const neuve = await context.newPage();
  await neuve.goto('/');
  await expect(neuve.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
  await expect(neuve.locator('.album')).toHaveCount(1);
});

test('fonctionne hors ligne après la première visite', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Hors ligne' })).toBeVisible();
  await context.setOffline(false);
});

test('la photo importée est affichée à sa définition d’origine, sans rognage', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Qualité', /HP5/);
  const buffer = await jpeg(page, false, 4000);
  await importer(page, buffer);
  const img = page.getByAltText('Photo de la scène');
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(4000);
  const octets = await img.evaluate(async (i: HTMLImageElement) => (await (await fetch(i.src)).arrayBuffer()).byteLength);
  expect(octets).toBe(buffer.length);
  const boite = (await img.boundingBox())!;
  expect(boite.width / boite.height).toBeCloseTo(4 / 3, 1);
  // cercle de mesure = moitié du petit côté
  const cercle = (await page.locator('.metering').boundingBox())!;
  expect(Math.abs(cercle.width - boite.height / 2)).toBeLessThan(2);
  // « Prise de vue » juste sous la photo
  await bouton(page, /^Nuages/).click();
  const pdv = (await page.getByRole('group', { name: 'Prise de vue' }).boundingBox())!;
  expect(pdv.y).toBeGreaterThan(boite.y + boite.height);
  await page.reload();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(4000);
});

test('les pellicules de l’ancienne version deviennent des albums, sans perte', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
  await page.evaluate(async () => {
    const base = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('posemetre-fg20');
      r.onsuccess = () => ok(r.result);
    });
    const t = base.transaction(['kv', 'pellicules', 'vues'], 'readwrite');
    t.objectStore('pellicules').put({ id: 7, filmId: 'trix', filmNom: 'Kodak Tri-X 400', iso: 400, poses: 36, debut: '2026-12-01T10:00:00Z' });
    t.objectStore('vues').put({
      pelliculeId: 7, numero: 1, date: '2026-12-01T10:05:00Z', filmNom: 'Kodak Tri-X 400', isoEff: 400, ouverture: 'f/8', vitesse: '1/250',
      evScene: 12, intentions: ['Fond flou'], texte: 'ancien', filtre: 'Aucun', note: 'souvenir', synchronise: false,
    });
    t.objectStore('kv').put({ key: 'parcours', value: JSON.stringify({ version: 1, state: { etape: 'resultat', pelliculeId: 7, filmId: 'trix', iso: 400, texte: 'x', intentions: ['fondFlou', 'figer'], mainLevee: false } }) });
    await new Promise((ok) => (t.oncomplete = ok));
    base.close();
  });
  await page.reload();
  await bouton(page, /Kodak Tri-X 400, 1 décembre.*1 \/ 36/).click();
  await expect(page.getByText('souvenir')).toBeVisible();
});

test('sauvegarder puis restaurer : tout revient, sans doublon', async ({ page }) => {
  await jusquAuxReglages(page);
  await bouton(page, 'Noter la vue').click();
  await bouton(page, 'Retour aux vues de l’album').click();
  await bouton(page, 'Retour aux albums').click();
  const attente = page.waitForEvent('download');
  await bouton(page, 'Sauvegarder').click();
  const fichier = await (await attente).path();
  const buffer = readFileSync(fichier);
  expect(buffer.toString()).toContain('data:image');
  const restaurer = (b: Buffer) => page.locator('input[type=file]').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: b });
  await restaurer(buffer);
  await expect(page.getByText('Tout est déjà là')).toBeVisible();
  page.on('dialog', (d) => d.accept());
  await bouton(page, /Lac.*1 \/ 36/).click();
  await bouton(page, 'Supprimer l’album').click();
  await expect(page.locator('.album')).toHaveCount(0);
  await restaurer(buffer);
  await expect(page.getByText('Restauré : 1 album, 1 vue')).toBeVisible();
  await bouton(page, /Lac.*1 \/ 36/).click();
  await expect(page.locator('.entry img')).toHaveCount(1);
  await page.goBack();
  await restaurer(Buffer.from('{"a":1}'));
  await expect(page.getByText('n’est pas une sauvegarde')).toBeVisible();
});

test('mode A et compensation : bague ISO, bouton, contre-jour, vue notée', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Auto', /HP5/);
  await importer(page, await jpeg(page, true));
  const n = page.viewportSize()!.width;
  const geste = page.locator('.geste');
  await expect(geste).toHaveCount(0);
  await bouton(page, 'Mode A', true).click();
  await expect(sortie(page, 'Vitesse')).toHaveText(/^≈1\//);
  await expect(bouton(page, 'Vitesse plus lente')).toHaveCount(0);
  await expect(page.getByText('Choisie par le FG-20')).toBeVisible();
  await expect(geste).toHaveCount(0);
  await sansDebord(page);
  await page.screenshot({ path: `test-results/modeA-${n}.png` });
  await expect(sortie(page, 'Ouverture')).toHaveText('f/8');
  await expect(sortie(page, 'Vitesse')).toHaveText('≈1/125');
  await bouton(page, '+1 IL', true).click();
  await expect(geste).toContainText('bague ISO sur 200 pour cette vue, puis revenez à 400');
  await expect(sortie(page, 'Ouverture')).toHaveText('f/8');
  await expect(sortie(page, 'Vitesse')).toHaveText('≈1/60');
  await sansDebord(page);
  await page.screenshot({ path: `test-results/modeA1-${n}.png`, fullPage: true });
  await bouton(page, '+2 IL', true).click();
  await expect(geste).toContainText('Maintenez le bouton de compensation');
  await bouton(page, 'Noter la vue').click();
  await expect(page.getByText('Vue 1 notée')).toBeVisible();
  // silhouette : −2 IL par la bague, choix de compensation suspendu
  await bouton(page, 'Silhouette').click();
  await expect(geste).toContainText('bague ISO sur 1600');
  await expect(bouton(page, '+1 IL', true)).toBeDisabled();
  await bouton(page, 'Équilibré').click();
  // nouvelle photo à contre-jour : le mode reste, la compensation repart de 0 et est proposée
  await bouton(page, 'Nouvelle photo').click();
  await importer(page, await jpeg(page, true, 1200, 'contreJour'));
  await expect(bouton(page, 'Mode A', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(geste).toHaveCount(0);
  await expect(page.locator('.synthese')).toContainText('Sujet plus sombre que le fond');
  await page.screenshot({ path: `test-results/contrejour-${n}.png` });
  await bouton(page, 'Compenser +1').click();
  await expect(geste).toContainText('bague ISO sur 200');
  // en manuel, la correction est déjà dans les réglages
  await bouton(page, 'Manuel', true).click();
  await expect(geste).toHaveCount(0);
  await expect(bouton(page, 'Vitesse plus lente')).toBeVisible();
  await bouton(page, 'Retour aux vues de l’album').click();
  await expect(page.locator('.entry')).toContainText('Mode A · +2 IL');
});

test('nuit et lumière : reconnue, situations appliquées d’un toucher', async ({ page }) => {
  await page.addInitScript(() => {
    Date.prototype.getHours = () => 21;
  });
  await page.goto('/');
  await creer(page, 'Tokyo', /CineStill 800T/);
  const n = page.viewportSize()!.width;
  // rien de la nuit avant la photo
  await expect(page.getByText(/néon/i)).toHaveCount(await page.getByRole('heading', { name: /néon/i }).count());
  const chips = page.getByRole('group', { name: 'Résultat souhaité' });
  const panneau = page.getByRole('dialog');
  const situations = page.getByRole('group', { name: 'Situation' });
  await importer(page, await jpeg(page, true, 1200, 'nuit'));
  await expect(bouton(page, 'Nuit et lumière', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(chips.getByRole('button')).toHaveText(['Équilibré', 'Fond flou', 'Tout net', 'Figer', 'Filé', 'Ombres', 'Silhouette', 'Nuit et lumière', 'Lightpainting']);
  // aucun nom coupé
  expect(await chips.getByRole('button').evaluateAll((l) => l.filter((x) => x.scrollWidth > x.clientWidth || x.clientHeight > 50).length)).toBe(0);
  await sansDebord(page);
  await page.screenshot({ path: `test-results/nuit-${n}.png` });
  const ouvrir = () => (estDeplie(page) ? Promise.resolve() : bouton(page, /Pour une plus belle photo/).click());
  await ouvrir();
  await expect(situations.getByRole('button')).toHaveCount(7);
  await expect(situations.getByRole('button', { name: /Ruelle éclairée/ })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `test-results/nuit-situations-${n}.png` });
  await situations.getByRole('button', { name: /Néon en gros plan/ }).click();
  await expect(panneau).toHaveCount(0);
  await expect(sortie(page, 'Ouverture')).toHaveText('f/2.8');
  await expect(page.locator('.synthese')).toContainText('Halos rouges');
  // passant flou : trépied ; traînées : mode B ; puis tout revient
  await ouvrir();
  await situations.getByRole('button', { name: /passant flou/ }).click();
  await expect(bouton(page, 'Trépied', true)).toHaveAttribute('aria-pressed', 'true');
  await ouvrir();
  await situations.getByRole('button', { name: /Traînées de phares/ }).click();
  await expect(bouton(page, 'Mode B', true)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.sur-photo').click();
  await bouton(page, /^Nuit, rue sombre/).click();
  await expect(page.locator('.sur-photo')).toHaveText('Nuit, rue sombre · IL 5');
  await expect(sortie(page, 'Vitesse')).toHaveText(/^B /);
  await expect(page.locator('.synthese')).toContainText('déclencheur souple');
  await page.screenshot({ path: `test-results/nuit-trainees-${n}.png` });
  await bouton(page, 'Noter la vue').click();
  await expect(page.getByText('Vue 1 notée')).toBeVisible();
  await bouton(page, 'Équilibré').click();
  await expect(bouton(page, 'Manuel', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(bouton(page, 'Main levée', true)).toHaveAttribute('aria-pressed', 'true');
  // toucher « Nuit et lumière » montre les situations
  await bouton(page, 'Nuit et lumière', true).click();
  await expect(situations).toBeVisible();
  if (!estDeplie(page)) await page.goBack();
  await bouton(page, 'Retour aux vues de l’album').click();
  await expect(page.locator('.entry')).toContainText('Mode B · Traînées de phares');
});

test('lightpainting : mode B, trépied et méthode', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Lumière', /CineStill 800T/);
  const n = page.viewportSize()!.width;
  await importer(page, await jpeg(page, true));
  await bouton(page, 'Mode A', true).click();
  await bouton(page, 'Lightpainting', true).click();
  // plié : la liste des effets s'ouvre d'elle-même
  if (!estDeplie(page)) {
    await expect(page.getByRole('dialog', { name: 'Lightpainting' })).toBeVisible();
    await page.goBack();
  }
  await expect(bouton(page, 'Mode B', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(bouton(page, 'Trépied', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.synthese')).toContainText('Trop de lumière ici');
  await page.locator('.sur-photo').click();
  await bouton(page, /^Nuit, rue sombre/).click();
  await expect(bouton(page, 'Lightpainting', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(sortie(page, 'Vitesse')).toHaveText(/^B \d+ s$/);
  await expect(page.getByText('Le temps de dessiner', { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/peint-${n}.png` });
  const ouvrir = () => (estDeplie(page) ? Promise.resolve() : bouton(page, /Pour une plus belle photo/).click());
  const fermer = async () => {
    if (!estDeplie(page)) await page.goBack();
  };
  const effets = page.getByRole('group', { name: 'Effet' });
  const methode = page.getByRole('list', { name: 'La méthode' });
  await ouvrir();
  await expect(effets.getByRole('button')).toHaveCount(7);
  await expect(methode).toContainText('Dessinez');
  // choisir un effet déplie sa méthode, sans fermer la liste
  await effets.getByRole('button', { name: /Traînées de phares/ }).click();
  await expect(methode).toHaveCount(1);
  await expect(methode).toContainText('feux rouges');
  await sansDebord(page);
  await page.screenshot({ path: `test-results/peint-methode-${n}.png` });
  // « Lumières qui dansent » se fait à la main, dans le mode d'avant
  await effets.getByRole('button', { name: /Lumières qui dansent/ }).click();
  await fermer();
  await expect(bouton(page, 'Lightpainting', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(bouton(page, 'Mode A', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(bouton(page, 'Main levée', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(sortie(page, 'Vitesse')).toHaveText(/^≈(1\/2|1)$/);
  await page.screenshot({ path: `test-results/peint-danse-${n}.png` });
  // l'effet choisi reste choisi quand on touche de nouveau « Lightpainting »
  await bouton(page, 'Lightpainting', true).click();
  await expect(effets.getByRole('button', { name: /Lumières qui dansent/ })).toHaveAttribute('aria-pressed', 'true');
  await effets.getByRole('button', { name: /Cercle et sphère/ }).click();
  await fermer();
  await expect(bouton(page, 'Mode B', true)).toHaveAttribute('aria-pressed', 'true');
  await bouton(page, 'Tout net').click();
  await expect(bouton(page, 'Mode A', true)).toHaveAttribute('aria-pressed', 'true');
});

test('prendre une photo : l’iris du logo s’ouvre, puis l’appareil photo', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Iris', /HP5/);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const n = page.viewportSize()!.width;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/iris-0-${n}.png` });
  const choix = page.waitForEvent('filechooser');
  await bouton(page, 'Prendre une photo').click();
  await expect(page.locator('.iris.ouvert')).toBeVisible();
  await page.evaluate(async () => {
    for (let i = 0; i < 50 && !document.getAnimations().some((a) => a.effect && (a.effect as KeyframeEffect).target?.closest('.iris')); i++) await new Promise((ok) => setTimeout(ok, 5));
    document.getAnimations().filter((a) => a.timeline === document.timeline).forEach((a) => {
      a.pause();
      a.currentTime = 300;
    });
  });
  await page.screenshot({ path: `test-results/iris-1-${n}.png` });
  await sansDebord(page);
  const c = await choix;
  // l'iris se referme derrière l'appareil photo
  await expect(page.locator('.iris.ouvert')).toHaveCount(0);
  await expect(page.locator('.eclat')).toHaveCount(0);
  await c.setFiles({ name: 'scene.jpg', mimeType: 'image/jpeg', buffer: await jpeg(page, true) });
  await expect(page.getByAltText('Photo de la scène')).toBeVisible();
});

test('filé : jour et nuit reconnus, sujets, réglages du FG-20', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Shibuya', /CineStill 800T/);
  const n = page.viewportSize()!.width;
  const ouvrir = () => (estDeplie(page) ? Promise.resolve() : page.locator('.astuce').click());
  const fermer = async () => {
    if (!estDeplie(page)) await page.goBack();
  };
  const lumiere = async (nom: RegExp) => {
    await page.locator('.sur-photo').click();
    await bouton(page, nom).click();
  };
  const sujets = page.getByRole('group', { name: 'Sujet' });
  const moments = page.locator('.moment');
  await importer(page, await jpeg(page, true));
  await lumiere(/^Nuit, rue animée/);
  await bouton(page, 'Filé', true).click();
  // plié, les conseils s'ouvrent d'eux-mêmes
  await expect(page.getByRole('heading', { name: 'Filé de nuit' })).toBeVisible();
  await expect(sujets.getByRole('button')).toHaveCount(3);
  await expect(sujets.getByRole('button', { name: /Voiture, vélo/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(moments.first()).toContainText('De nuit');
  await expect(moments.first()).toContainText('Votre lumière');
  await expect(moments.last()).toContainText('De jour');
  await expect(page.getByText('Molette des vitesses sur 30.')).toBeVisible();
  await sansDebord(page);
  await page.screenshot({ path: `test-results/file-nuit-${n}.png` });
  await page.getByRole('heading', { name: 'Le geste' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/file-suite-${n}.png` });
  await sujets.getByRole('button', { name: /Passant/ }).click();
  await expect(page.getByText('Molette des vitesses sur 15.')).toBeVisible();
  await fermer();
  await expect(bouton(page, 'Filé', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(sortie(page, 'Vitesse')).toHaveText('1/15');
  await expect(page.locator('.synthese')).toContainText('déclenchez sans arrêter');
  await page.screenshot({ path: `test-results/file-reglage-${n}.png` });
  // de jour : le choix reste, les conseils changent
  await lumiere(/^Plein soleil/);
  await expect(bouton(page, 'Filé', true)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.synthese')).toContainText('filtre ND');
  await sansDebord(page);
  await page.screenshot({ path: `test-results/file-jour-${n}.png` });
  await ouvrir();
  await expect(page.getByRole('heading', { name: 'Filé de jour' })).toBeVisible();
  await expect(moments.first()).toContainText('De jour');
  await fermer();
});

test('objectif : 50 ou 28 mm, réglages adaptés, choix gardé et noté', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Lisbonne', /HP5/);
  const n = page.viewportSize()!.width;
  await importer(page, await jpeg(page, true));
  const objectif = page.getByRole('group', { name: 'Objectif' });
  await expect(objectif.getByRole('button')).toHaveText(['50 mm f/1.8', '28 mm f/2.8']);
  await expect(bouton(page, '50 mm f/1.8')).toHaveAttribute('aria-pressed', 'true');
  // au-dessus de main levée / trépied
  const [haut, bas] = [await objectif.boundingBox(), await page.getByRole('group', { name: 'Prise de vue' }).boundingBox()];
  expect(haut!.y + haut!.height).toBeLessThanOrEqual(bas!.y);
  // plié, l'essentiel tient sans défiler : la phrase reste au-dessus du bouton
  const phrase = (await page.locator('.synthese').boundingBox())!;
  const noter = (await bouton(page, 'Noter la vue').boundingBox())!;
  expect(phrase.y + phrase.height).toBeLessThanOrEqual(noter.y);
  await page.screenshot({ path: `test-results/objectif-50-${n}.png` });
  await page.locator('.sur-photo').click();
  await bouton(page, /^Nuit, rue sombre/).click();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/1.8');
  await bouton(page, '28 mm f/2.8').click();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/2.8');
  await expect(bouton(page, 'Ouvrir d’un cran')).toBeDisabled();
  await sansDebord(page);
  await page.screenshot({ path: `test-results/objectif-28-${n}.png` });
  // les phrases du 28 mm tiennent aussi au-dessus du bouton
  await page.locator('.sur-photo').click();
  await bouton(page, /^Nuages/).click();
  for (const nom of ['Fond flou', 'Tout net']) {
    await bouton(page, nom, true).click();
    await sansDebord(page);
    await page.screenshot({ path: `test-results/objectif-28-${nom.replace(' ', '-')}-${n}.png` });
    const [p, b] = [await page.locator('.synthese').boundingBox(), await bouton(page, 'Noter la vue').boundingBox()];
    expect(p!.y + p!.height, nom).toBeLessThanOrEqual(b!.y);
  }
  await bouton(page, 'Noter la vue').click();
  await expect(page.getByText('Vue 1 notée')).toBeVisible();
  await bouton(page, 'Retour aux vues de l’album').click();
  await expect(page.locator('.entry')).toContainText('28 mm');
  // gardé après fermeture de l'appli
  await page.reload();
  await bouton(page, 'Nouvelle vue').click();
  await importer(page, await jpeg(page, true));
  await expect(bouton(page, '28 mm f/2.8')).toHaveAttribute('aria-pressed', 'true');
});

test('CineStill de nuit : 500 au départ, 800 en secours, conseils selon l’appui', async ({ page }) => {
  await page.goto('/');
  await creer(page, 'Shinjuku', /CineStill 800T/);
  const n = page.viewportSize()!.width;
  await importer(page, await jpeg(page, true));
  const iso = page.getByRole('button', { name: /^ISO \d+$/ }).first();
  await expect(iso).toHaveText('ISO 500');
  const lumiere = async (nom: RegExp) => {
    await page.locator('.sur-photo').click();
    await bouton(page, nom).click();
  };
  const conseils = async (titre: string, contient: string, image: string) => {
    if (!estDeplie(page)) await page.locator('.astuce').click();
    const carte = page.locator('.card', { has: page.getByRole('heading', { name: titre, exact: true }) });
    await expect(carte).toContainText(contient);
    await carte.scrollIntoViewIfNeeded();
    await sansDebord(page);
    await page.screenshot({ path: `test-results/${image}-${n}.png` });
    if (!estDeplie(page)) await page.goBack();
  };
  await lumiere(/^Nuit, rue animée/);
  await expect(sortie(page, 'Ouverture')).toHaveText('f/2.8');
  await expect(sortie(page, 'Vitesse')).toHaveText('1/60');
  await conseils('De nuit, à main levée', 'Restez à ISO 500', 'cine-main');
  // rue sombre : le 50 mm tient encore à f/1.8 ; une vue notée n'empêche pas le secours
  await lumiere(/^Nuit, rue sombre/);
  await expect(sortie(page, 'Vitesse')).toHaveText('1/60');
  await bouton(page, 'Noter la vue').click();
  // au 28 mm, trop lent : 800 en secours
  await bouton(page, '28 mm f/2.8').click();
  await expect(page.locator('.synthese')).toContainText('passez à 800, même développement');
  await page.screenshot({ path: `test-results/cine-secours-${n}.png` });
  await page.locator('.synthese').getByRole('button', { name: 'ISO 800' }).click();
  await expect(iso).toHaveText('ISO 800');
  // la lumière revient : retour proposé à 500
  await lumiere(/^Nuit, rue animée/);
  await page.locator('.synthese').getByRole('button', { name: 'ISO 500' }).click();
  await expect(iso).toHaveText('ISO 500');
  await bouton(page, 'Trépied', true).click();
  await expect(sortie(page, 'Ouverture')).toHaveText('f/8');
  await expect(page.locator('.synthese')).toContainText('Netteté maximale');
  await page.screenshot({ path: `test-results/cine-trepied-${n}.png` });
  await conseils('De nuit, sur trépied', 'f/5.6 ou f/8', 'cine-pied');
  await iso.click();
  await expect(page.getByText('le développement ne change pas')).toBeVisible();
  await expect(page.getByRole('group', { name: 'ISO conseillés' }).getByRole('button')).toHaveText(['500noirs profonds', '800si trop sombre', '1600poussé +1', '3200poussé +2']);
  await page.screenshot({ path: `test-results/cine-iso-${n}.png` });
});

test('page défilée : l’en-tête et « Noter la vue » restent visibles', async ({ page }) => {
  await jusquAuxReglages(page);
  await page.evaluate(() => window.scrollTo(0, 9999));
  await expect(bouton(page, 'Nouvelle photo')).toBeInViewport({ ratio: 1 });
  await expect(bouton(page, 'Noter la vue')).toBeInViewport({ ratio: 1 });
});

test('un album se supprime depuis l’accueil, avec confirmation', async ({ page }) => {
  await jusquAuxReglages(page);
  await bouton(page, 'Noter la vue').click();
  await bouton(page, 'Retour aux vues de l’album').click();
  await bouton(page, 'Retour aux albums').click();
  await creer(page, 'Portraits en noir et blanc', /Tri-X/);
  await expect(page.locator('main input[type=file]')).toHaveCount(1);
  await expect(bouton(page, /Importer/)).toHaveCount(0);
  await page.screenshot({ path: `test-results/photo-${page.viewportSize()!.width}.png` });
  await bouton(page, 'Retour aux vues de l’album').click();
  await bouton(page, 'Retour aux albums').click();
  await expect(page.locator('.album')).toHaveCount(2);
  await sansDebord(page);
  await page.screenshot({ path: `test-results/albums-${page.viewportSize()!.width}.png` });
  let question = '';
  page.once('dialog', (d) => {
    question = d.message();
    void d.dismiss();
  });
  await bouton(page, 'Supprimer l’album Lac').click();
  expect(question).toContain('« Lac » et sa vue');
  await expect(page.locator('.album')).toHaveCount(2);
  page.once('dialog', (d) => d.accept());
  await bouton(page, 'Supprimer l’album Lac').click();
  await expect(page.getByText('Album supprimé')).toBeVisible();
  await expect(page.locator('.album')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.album')).toHaveCount(1);
  await expect(page.locator('.album')).toContainText('Portraits en noir et blanc');
});

test('accueil : titre, mode d’emploi, albums, bouton de création', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Posemètre FG-20' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Mode d’emploi' }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
  await expect(bouton(page, 'Nouvel album')).toBeInViewport();
  await sansDebord(page);
});

test('accueil sur écran court : rien sous le bouton de création avec un album', async ({ page }) => {
  test.skip(estDeplie(page));
  await page.setViewportSize({ width: 344, height: 683 });
  await page.goto('/');
  await creer(page, '', /HP5/);
  await bouton(page, 'Retour aux vues de l’album').click();
  await bouton(page, 'Retour aux albums').click();
  const lien = (await bouton(page, 'Sauvegarder').boundingBox())!;
  const creation = (await bouton(page, 'Nouvel album').boundingBox())!;
  expect(lien.y + lien.height).toBeLessThanOrEqual(creation.y);
  await page.screenshot({ path: 'test-results/accueil-court.png' });
});

test.describe('transitions', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  /** Touche un bouton, fige la transition au milieu et donne la position des deux écrans. */
  const figer = (page: Page, nom: string) =>
    page.evaluate(async (nom) => {
      const b = [...document.querySelectorAll<HTMLElement>('#root button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent!).trim().startsWith(nom))!;
      b.click();
      for (let i = 0; i < 50 && !document.querySelector('.sortie'); i++) await new Promise((ok) => setTimeout(ok, 5));
      // pas le fond de la barre d'état, lié au défilement
      document.getAnimations().filter((a) => a.timeline === document.timeline).forEach((a) => {
        a.pause();
        a.currentTime = 60;
      });
      const x = (s: string) => Math.round(document.querySelector(s)!.getBoundingClientRect().left + document.querySelector(s)!.getBoundingClientRect().width / 2 - innerWidth / 2);
      return { entre: x('#root main'), sort: x('.sortie') };
    }, nom);
  const finir = async (page: Page) => {
    await page.evaluate(() => document.getAnimations().filter((a) => a.timeline === document.timeline).forEach((a) => a.finish()));
    await expect(page.locator('.sortie')).toHaveCount(0);
    await sansDebord(page);
  };

  test('avancer glisse dans un sens, revenir ou reprendre une photo dans l’autre', async ({ page }, info) => {
    await jusquAuxReglages(page);
    await expect(page.locator('.sortie')).toHaveCount(0);
    const avance = (p: { entre: number; sort: number }) => p.entre > 0 && p.sort < 0;
    const recule = (p: { entre: number; sort: number }) => p.entre < 0 && p.sort > 0;
    const image = (n: string) => page.screenshot({ path: `test-results/glisse-${info.project.name}-${n}.png` });

    expect(recule(await figer(page, 'Nouvelle photo'))).toBe(true);
    await image('1-nouvelle-photo');
    await finir(page);
    await expect(bouton(page, 'Prendre une photo')).toBeVisible();
    expect(recule(await figer(page, 'Retour aux vues'))).toBe(true);
    await finir(page);
    expect(recule(await figer(page, 'Retour aux albums'))).toBe(true);
    await image('2-retour-albums');
    await finir(page);
    expect(avance(await figer(page, '400'))).toBe(true);
    await image('3-ouvrir-album');
    await finir(page);
    expect(avance(await figer(page, 'Nouvelle vue'))).toBe(true);
    await finir(page);
    // enchaînement sans attendre la fin du mouvement
    await page.evaluate(() => {
      history.back();
      setTimeout(() => history.back(), 60);
    });
    await expect(page.getByRole('heading', { name: 'Mes albums' })).toBeVisible();
    await expect(page.locator('.sortie')).toHaveCount(0);
    await expect(page.locator('main')).toHaveCount(1);
    await bouton(page, 'Nouvel album').click();
    await expect(page.getByLabel('Nom de l’album')).toBeFocused();
    await sansDebord(page);
  });
});
