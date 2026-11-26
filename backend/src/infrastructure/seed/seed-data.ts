import { Role } from '@prisma/client';

/**
 * DEMO credentials, documented in the README. They satisfy the password policy (SEC-04).
 * Change or disable (SEED_DEMO_DATA=false) for any real deployment.
 */
export const DEMO_ACCOUNTS: ReadonlyArray<{ email: string; fullName: string; role: Role; password: string }> = [
  { email: 'admin@mediclinic.tn', fullName: 'Sami Admin', role: Role.ADMIN, password: 'Admin#2026!' },
  { email: 'reception@mediclinic.tn', fullName: 'Leila Accueil', role: Role.RECEPTIONIST, password: 'Recep#2026!' },
  { email: 'dr.benali@mediclinic.tn', fullName: 'Dr Karim Ben Ali', role: Role.DOCTOR, password: 'Doctor#2026!' },
  { email: 'dr.trabelsi@mediclinic.tn', fullName: 'Dr Ines Trabelsi', role: Role.DOCTOR, password: 'Doctor#2026!' },
  { email: 'dr.gharbi@mediclinic.tn', fullName: 'Dr Mehdi Gharbi', role: Role.DOCTOR, password: 'Doctor#2026!' },
  { email: 'patient@mediclinic.tn', fullName: 'Amira Ben Salah', role: Role.PATIENT, password: 'Patient#2026!' },
];

export const SPECIALTIES = ['Médecine générale', 'Cardiologie', 'Pédiatrie', 'Dermatologie', 'Pneumologie'];

export const MEDICATIONS: ReadonlyArray<[name: string, form: string, strength: string]> = [
  ['Paracétamol', 'Comprimé', '500 mg'],
  ['Amoxicilline', 'Gélule', '500 mg'],
  ['Ibuprofène', 'Comprimé', '400 mg'],
  ['Oméprazole', 'Gélule', '20 mg'],
  ['Metformine', 'Comprimé', '850 mg'],
  ['Amlodipine', 'Comprimé', '5 mg'],
  ['Atorvastatine', 'Comprimé', '20 mg'],
  ['Salbutamol', 'Inhalateur', '100 µg'],
  ['Cétirizine', 'Comprimé', '10 mg'],
  ['Azithromycine', 'Comprimé', '250 mg'],
  ['Lévothyroxine', 'Comprimé', '50 µg'],
  ['Bisoprolol', 'Comprimé', '5 mg'],
  ['Prednisolone', 'Comprimé', '20 mg'],
  ['Vitamine D3', 'Ampoule', '200 000 UI'],
  ['Fer', 'Comprimé', '80 mg'],
  ['Diclofénac', 'Gel', '1 %'],
  ['Loratadine', 'Sirop', '1 mg/ml'],
  ['Amoxicilline/Ac. clavulanique', 'Comprimé', '1 g'],
  ['Ciprofloxacine', 'Comprimé', '500 mg'],
  ['Losartan', 'Comprimé', '50 mg'],
];

export const FIRST_NAMES = [
  'Mohamed', 'Ahmed', 'Ali', 'Youssef', 'Omar', 'Hamza', 'Amine', 'Bilel', 'Walid', 'Anis',
  'Fatma', 'Mariem', 'Amira', 'Sarra', 'Yasmine', 'Ines', 'Rania', 'Nour', 'Salma', 'Hela',
];

export const LAST_NAMES = [
  'Ben Ali', 'Trabelsi', 'Gharbi', 'Jaziri', 'Hammami', 'Bouazizi', 'Mejri', 'Chaabane', 'Ayari', 'Dridi',
  'Sassi', 'Khelifi', 'Ferchichi', 'Mabrouk', 'Ben Salah', 'Jlassi', 'Riahi', 'Zouari', 'Baccouche', 'Toumi',
];
