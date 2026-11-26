import { expect, test } from '@playwright/test';
import { futureWorkingDate, login, logout, uniqueCin } from './helpers';

/**
 * Complete user journey across three roles (ISO 25010 §6.1 functional suitability, §6.4 usability):
 * reception registers a patient and books → doctor treats and prescribes → reception dispenses.
 */
test.describe.configure({ mode: 'serial' });

test('reception → doctor → reception: full patient journey', async ({ page }, testInfo) => {
  const cin = uniqueCin();
  const lastName = `E2E${testInfo.project.name}${cin.slice(-4)}`;
  const date = futureWorkingDate();
  const time = testInfo.project.name === 'chromium' ? '15:00' : '15:30'; // afternoon: free in seed data

  // 1. Reception registers a new patient
  await login(page, 'reception');
  await page.getByRole('link', { name: 'Patients' }).click();
  await page.getByRole('button', { name: 'Nouveau patient' }).click();
  const patientDialog = page.getByRole('dialog', { name: 'Nouveau patient' });
  await expect(patientDialog).toBeVisible();
  await patientDialog.getByLabel('CIN (8 chiffres)').fill(cin);
  await patientDialog.getByLabel('Prénom').fill('Test');
  await patientDialog.getByLabel('Nom', { exact: true }).fill(lastName);
  await patientDialog.getByLabel('E-mail', { exact: true }).fill(`${lastName.toLowerCase()}@e2e.tn`);
  await patientDialog.getByLabel('Téléphone').fill('22333444');
  await patientDialog.getByLabel('Date de naissance').fill('1991-04-12');
  await page.screenshot({ path: testInfo.outputPath('00-new-patient-modal.png') });
  await patientDialog.getByRole('button', { name: 'Enregistrer le patient' }).click();
  await expect(page.getByRole('status')).toContainText(`Patient Test ${lastName} enregistré`);
  await expect(patientDialog).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('01-patient-created.png'), fullPage: true });

  // 2. Search finds them, then book an appointment from the patient page
  await page.getByLabel('Rechercher (nom, CIN, e-mail)').fill(cin);
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await page.getByRole('link', { name: new RegExp(lastName) }).click();
  await page.getByRole('link', { name: 'Prendre rendez-vous' }).click();
  const doctorOption = page.locator('#doctorId option', { hasText: 'Dr Karim Ben Ali' });
  await expect(doctorOption).toHaveCount(1);
  await page.getByLabel('Médecin', { exact: true }).selectOption((await doctorOption.getAttribute('value')) as string);
  await page.getByLabel('Date', { exact: true }).fill(date);
  await page.getByLabel('Heure (Tunis)').selectOption(time);
  await page.getByLabel('Motif').fill('Douleur au genou');
  await page.getByRole('button', { name: 'Réserver' }).click();
  await expect(page.getByRole('heading', { name: 'Rendez-vous' })).toBeVisible();

  // 3. Confirm and check the patient in (reception)
  await page.getByLabel('Statut').selectOption('REQUESTED');
  await page.getByRole('button', { name: new RegExp(`Confirmer le rendez-vous de ${lastName}`) }).click();
  await page.getByLabel('Statut').selectOption('CONFIRMED');
  await page.getByRole('button', { name: new RegExp(`Arrivée le rendez-vous de ${lastName}`) }).click();
  await logout(page);

  // 4. Doctor completes the consultation, writes a note and a prescription
  await login(page, 'doctor');
  await page.getByRole('link', { name: 'Rendez-vous' }).click();
  await page.getByLabel('Statut').selectOption('CHECKED_IN');
  await page.getByRole('button', { name: new RegExp(`Note le rendez-vous de ${lastName}`) }).click();
  const noteDialog = page.getByRole('dialog', { name: new RegExp(`Note clinique — Test ${lastName}`) });
  await noteDialog.getByLabel('Note clinique').fill('Entorse bénigne, repos 5 jours.');
  await noteDialog.getByRole('button', { name: 'Enregistrer la note' }).click();
  await expect(page.getByRole('status')).toContainText('Note clinique enregistrée');
  await page.getByRole('button', { name: new RegExp(`Terminer le rendez-vous de ${lastName}`) }).click();
  await page.getByLabel('Statut').selectOption('COMPLETED');
  await page.getByRole('button', { name: `Ordonnance pour ${lastName}` }).click();

  await expect(page.getByRole('heading', { name: new RegExp(`Ordonnance — Test ${lastName}`) })).toBeVisible();
  await page.getByLabel('Médicament', { exact: true }).selectOption({ label: 'Ibuprofène 400 mg (Comprimé)' });
  await page.getByLabel('Posologie').fill('1 cp matin et soir');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('cell', { name: 'Ibuprofène 400 mg' })).toBeVisible();
  await page.getByRole('button', { name: 'Signer', exact: true }).click();
  const signDialog = page.getByRole('dialog', { name: 'Signer cette ordonnance ?' });
  await expect(signDialog).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('02a-sign-confirmation.png') });
  await signDialog.getByRole('button', { name: 'Signer définitivement' }).click();
  await expect(page.getByText('Signée').first()).toBeVisible();
  const prescriptionUrl = page.url();
  await page.screenshot({ path: testInfo.outputPath('02-prescription-signed.png'), fullPage: true });
  await logout(page);

  // 5. Reception dispenses the signed prescription
  await login(page, 'reception');
  await page.goto(prescriptionUrl);
  await page.getByRole('button', { name: 'Délivrer' }).click();
  await expect(page.getByText('Délivrée').first()).toBeVisible();
});

test('business rule feedback is shown to the user (BR-03 outside opening hours)', async ({ page }) => {
  await login(page, 'reception');
  await page.goto('/appointments/new');
  await page.getByLabel('Rechercher le patient (2 caractères min.)').fill('Ben Salah');
  await page.getByLabel('Patient', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Médecin', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Date', { exact: true }).fill(futureWorkingDate());
  await page.getByLabel('Heure (Tunis)').selectOption('17:45');
  await page.getByLabel('Durée').selectOption('60');
  await page.getByLabel('Motif').fill('Test hors horaires');
  await page.getByRole('button', { name: 'Réserver' }).click();
  await expect(page.getByRole('alert')).toContainText('BR-03');
});
