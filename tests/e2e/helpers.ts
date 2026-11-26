import { expect, type Page } from '@playwright/test';

export const ACCOUNTS = {
  admin: { email: 'admin@mediclinic.tn', password: 'Admin#2026!' },
  reception: { email: 'reception@mediclinic.tn', password: 'Recep#2026!' },
  doctor: { email: 'dr.benali@mediclinic.tn', password: 'Doctor#2026!' },
  patient: { email: 'patient@mediclinic.tn', password: 'Patient#2026!' },
} as const;

export async function login(page: Page, who: keyof typeof ACCOUNTS): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(ACCOUNTS[who].email);
  await page.getByLabel('Mot de passe').fill(ACCOUNTS[who].password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
}

export async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('heading', { name: 'MediClinic' })).toBeVisible();
}

/** A working day (Mon-Sat) 8 to 50 days ahead, as YYYY-MM-DD, randomised to avoid collisions between runs. */
export function futureWorkingDate(): string {
  const d = new Date(Date.now() + (8 + Math.floor(Math.random() * 42)) * 86_400_000);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const uniqueCin = () => String(30_000_000 + Math.floor(Math.random() * 69_999_999));
