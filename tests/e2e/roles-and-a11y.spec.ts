import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('rejects wrong credentials with an accessible error message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill('reception@mediclinic.tn');
  await page.getByLabel('Mot de passe').fill('wrong-password');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
});

test('each role only sees its own navigation', async ({ page }) => {
  await login(page, 'reception');
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(nav.getByRole('link', { name: 'Patients' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Utilisateurs' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: "Journal d'audit" })).toHaveCount(0);

  await page.goto('/users'); // direct URL: the guard redirects, and the API would answer 403 anyway
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('admin sees KPIs and the audit trail of sensitive actions', async ({ page }, testInfo) => {
  await login(page, 'admin');
  await expect(page.getByText('Rendez-vous sur la période')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rendez-vous par médecin' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dashboard.png'), fullPage: true });

  await page.getByRole('link', { name: "Journal d'audit" }).click();
  await page.getByLabel('Action').selectOption('LOGIN_SUCCEEDED');
  await expect(page.getByRole('cell', { name: 'LOGIN_SUCCEEDED' }).first()).toBeVisible();
});

test('deactivating a user asks for confirmation, and cancelling changes nothing', async ({ page }, testInfo) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Utilisateurs' }).click();
  const row = page.getByRole('row', { name: /Leila Accueil/ });
  await row.getByRole('button', { name: 'Désactiver' }).click();

  const dialog = page.getByRole('dialog', { name: 'Désactiver le compte de Leila Accueil ?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused(); // safe default focus
  await page.screenshot({ path: testInfo.outputPath('deactivate-confirmation.png') });
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  await expect(dialog).toBeHidden();
  await expect(row.getByText('Actif')).toBeVisible();
});

test('"Nouvel utilisateur" opens an accessible modal (axe) that closes with Escape', async ({ page }, testInfo) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Utilisateurs' }).click();
  await page.getByRole('button', { name: 'Nouvel utilisateur' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvel utilisateur' });
  await expect(dialog.getByLabel('Nom complet')).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('new-user-modal.png') });

  const results = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('patient portal: own appointments and medical record, no staff screens', async ({ page }) => {
  await login(page, 'patient');
  await expect(page.getByRole('heading', { name: 'Mes rendez-vous' })).toBeVisible();
  await page.getByRole('link', { name: 'Mon dossier' }).click();
  await expect(page.getByRole('heading', { name: /Dossier médical — Amira Ben Salah/ })).toBeVisible();
  await expect(page.getByText('Angine érythémateuse')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Patients' })).toHaveCount(0);
});

for (const [name, path, who] of [
  ['login', '/login', null],
  ['dashboard', '/dashboard', 'admin'],
  ['patients', '/patients', 'reception'],
  ['booking form', '/appointments/new', 'reception'],
] as const) {
  test(`accessibility (axe, WCAG 2.1 A/AA): no serious or critical violation on ${name}`, async ({ page }) => {
    if (who) await login(page, who);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
