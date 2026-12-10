import { test, expect } from '@playwright/test';

for (const width of [360, 1440]) {
  test(`shared theme persists across pages and reload at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 960 });
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await page.goto('./');
    const hero = await page.locator('.studio-hero-title').textContent();
    await page.getByTitle('Activar modo oscuro').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.app-shell')).toHaveCSS('background-color', 'rgb(30, 33, 31)');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.studio-hero-title')).toHaveText(hero);
    await page.screenshot({ path: testInfo.outputPath(`home-dark-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Crear mi CV', exact: true }).click();
    await page.getByLabel('Nombre completo *', { exact: true }).fill('Perfil conservado');
    const originalPaperColor = await page.locator('.studio-canvas .resume-paper').evaluate(e => getComputedStyle(e).backgroundColor);
    for (const theme of ['light', 'dark']) {
      await page.getByTitle(theme === 'light' ? 'Activar modo claro' : 'Activar modo oscuro').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.getByLabel('Nombre completo *', { exact: true })).toHaveValue('Perfil conservado');
      expect(await page.locator('.studio-canvas .resume-paper').evaluate(e => getComputedStyle(e).backgroundColor)).toBe(originalPaperColor);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await page.screenshot({ path: testInfo.outputPath(`editor-${theme}-${width}.png`), fullPage: true });
    }
    await page.locator('.top-nav').getByRole('button', { name: /Mis currículums/ }).click();
    await expect(page.locator('.library-page')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('.top-nav').getByRole('button', { name: 'Documentos', exact: true }).click();
    await expect(page.locator('.documents-page')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByTitle('Activar modo claro').click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('cvstudio-dark'))).toBe('false');
  });
}
