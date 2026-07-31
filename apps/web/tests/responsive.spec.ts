import { expect, test } from '@playwright/test';

test('login permanece utilizável na viewport configurada', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Acesse sua conta' })).toBeVisible();
  await expect(page.getByRole('button', { name: /entrar/i })).toBeVisible();
  const body = page.locator('body');
  const overflow = await body.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
  expect(overflow).toBe(false);
  await expect(page).toHaveScreenshot('login.png', {
    fullPage: true,
    animations: 'disabled',
    maxDiffPixelRatio: 0.01,
  });
});

test('cadastro oferece alvos de toque acessíveis', async ({ page }) => {
  await page.goto('/cadastro');
  const submit = page.getByRole('button', { name: /criar minha conta/i });
  const box = await submit.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(42);
});
