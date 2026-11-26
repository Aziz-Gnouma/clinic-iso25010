import type { AppointmentStatus, PrescriptionStatus, Role } from './types';

const TZ = 'Africa/Tunis';

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(new Date(iso));

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso));

/** Clinic local time is UTC+1 all year (Africa/Tunis, no DST). */
export const localToIso = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`).toISOString();

export const todayIso = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
};

export const APPOINTMENT_LABELS: Record<AppointmentStatus, string> = {
  REQUESTED: 'Demandé',
  CONFIRMED: 'Confirmé',
  CHECKED_IN: 'Patient arrivé',
  COMPLETED: 'Terminé',
  CANCELLED: 'Annulé',
  NO_SHOW: 'Absent',
};

export const PRESCRIPTION_LABELS: Record<PrescriptionStatus, string> = {
  DRAFT: 'Brouillon',
  SIGNED: 'Signée',
  DISPENSED: 'Délivrée',
  CANCELLED: 'Annulée',
};

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrateur',
  DOCTOR: 'Médecin',
  RECEPTIONIST: 'Accueil',
  PATIENT: 'Patient',
};

/** Selectable start times, 08:00 → 17:45 every 15 minutes. */
export const SLOT_TIMES = Array.from({ length: 40 }, (_, i) => {
  const minutes = 8 * 60 + i * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});
