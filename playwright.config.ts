import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4174', locale: 'fr-FR', contextOptions: { reducedMotion: 'reduce' } },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    // Écran externe du Galaxy Fold 5 (plié)
    { name: 'plie', use: { ...devices['Pixel 7'], viewport: { width: 344, height: 882 } } },
    // Écran interne (déplié)
    { name: 'deplie', use: { ...devices['Pixel 7'], viewport: { width: 884, height: 1104 } } },
    // Déplié en paysage
    { name: 'deplie-paysage', use: { ...devices['Pixel 7'], viewport: { width: 1104, height: 884 } } },
  ],
});
