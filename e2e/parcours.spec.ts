import { expect, test, type Page } from '@playwright/test';

const estDeplie = (page: Page) => (page.viewportSize()?.width ?? 0) >= 600;

async function parcoursSoleilFondFlou(page: Page) {
  await page.goto('/');
  if (!estDeplie(page)) {
    await page.getByRole('button', { name: 'Sans photo : choisir la lumière à la main' }).click();
    await expect(page.getByRole('heading', { name: 'Film chargé' })).toBeVisible();
    await page.getByRole('button', { name: /Continuer : rendu souhaité/ }).click();
  }
  await page.getByRole('button', { name: 'Soleil' }).click();
  await page.getByLabel('Décrivez le résultat souhaité').fill('Portrait, fond flou');
  await expect(page.getByRole('button', { name: /^Fond flou/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Calculer les réglages/ }).click();
}

test('parcours complet : IL 15, HP5, fond flou → f/11 · 1/1000', async ({ page }) => {
  await parcoursSoleilFondFlou(page);
  // IL 15 + 2 (ISO 400) − 1/3 biais = 16,67 → f/11 · 1/1000
  await expect(page.locator('.val.acc .num').first()).toHaveText('f/11');
  await expect(page.locator('.val .num').nth(2)).toHaveText('1/1000');
  // aucune barre de défilement horizontale
  const debord = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(debord).toBeLessThanOrEqual(0);
});

test('imposer f/2.8 → vitesse hors plage et ND proposé', async ({ page }) => {
  await parcoursSoleilFondFlou(page);
  await page.getByRole('button', { name: 'f/2.8 (hors plage)' }).click();
  await expect(page.getByText('hors plage', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert').first()).toContainText('ND');
  await page.getByRole('button', { name: 'Recommandé' }).click();
  await expect(page.locator('.val.acc .num').first()).toHaveText('f/11');
});

test('l’état survit au rechargement (plier / déplier)', async ({ page }) => {
  await parcoursSoleilFondFlou(page);
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: estDeplie(page) ? 344 : 884, height: 900 });
  await page.reload();
  await expect(page.locator('.val.acc .num').first()).toHaveText('f/11');
});

test('fonctionne hors ligne après la première visite', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Posemètre FG-20').first()).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Hors ligne' })).toBeVisible();
  await context.setOffline(false);
});

test('ISO manuel : retour affiché et réglages recalculés', async ({ page }) => {
  await parcoursSoleilFondFlou(page);
  await expect(page.locator('.iso-avis')).toContainText('réglage conseillé');
  await page.getByLabel('ISO (molette ASA)').selectOption('200');
  await expect(page.locator('.val .num').first()).toHaveText('200');
  await expect(page.locator('.iso-avis')).toContainText('Surexposition de 1 IL');
  await expect(page.locator('.val.acc .num').first()).toHaveText('f/8');
  await page.getByLabel('ISO (molette ASA)').selectOption('800');
  await expect(page.locator('.iso-avis')).toContainText('push +1');
  await page.getByRole('button', { name: 'Revenir à 400' }).click();
  await expect(page.locator('.val.acc .num').first()).toHaveText('f/11');
});

test('la photo importée est affichée à sa définition d’origine, sans rognage', async ({ page }) => {
  await page.goto('/');
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 4000;
    c.height = 3000;
    const x = c.getContext('2d')!;
    x.fillStyle = '#88a';
    x.fillRect(0, 0, 4000, 3000);
    return c.toDataURL('image/jpeg', 0.95).split(',')[1];
  });
  const buffer = Buffer.from(b64, 'base64');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'scene.jpg', mimeType: 'image/jpeg', buffer });
  const img = page.getByAltText('Photo de la scène');
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(4000);
  const octets = await img.evaluate(async (i: HTMLImageElement) => (await (await fetch(i.src)).arrayBuffer()).byteLength);
  expect(octets).toBe(buffer.length);
  const boite = (await img.boundingBox())!;
  expect(boite.width / boite.height).toBeCloseTo(4 / 3, 1);
  // cercle de mesure = moitié du petit côté
  const cercle = (await page.locator('.metering').boundingBox())!;
  expect(Math.abs(cercle.width - boite.height / 2)).toBeLessThan(2);
  expect(Math.abs(cercle.height - cercle.width)).toBeLessThan(1);
  // « Prise de vue » juste sous la photo
  const pdv = (await page.getByRole('group', { name: 'Prise de vue' }).boundingBox())!;
  expect(pdv.y).toBeGreaterThan(boite.y + boite.height);
  // toujours en pleine définition après rechargement
  await page.reload();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(4000);
});

test('carnet : supprimer une vue puis la pellicule', async ({ page }) => {
  await parcoursSoleilFondFlou(page);
  await page.getByRole('button', { name: estDeplie(page) ? 'Ouvrir le carnet' : 'Noter la vue' }).click();
  const noter = page.getByRole('button', { name: 'Noter la vue' });
  await noter.click();
  await expect(page.locator('.entry')).toHaveCount(1);
  await noter.click();
  await expect(page.locator('.entry')).toHaveCount(2);
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Supprimer la vue 1' }).click();
  await expect(page.locator('.entry')).toHaveCount(2);
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Supprimer la vue 1' }).click();
  await expect(page.locator('.entry')).toHaveCount(1);
  // pas de doublon de numéro après suppression
  await expect(page.getByLabel('Vue n°')).toHaveAttribute('placeholder', '3 / 36');
  await page.getByRole('button', { name: /Supprimer cette pellicule/ }).click();
  await expect(page.getByText('Le carnet est vide.')).toBeVisible();
});
