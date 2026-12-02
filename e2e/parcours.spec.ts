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
