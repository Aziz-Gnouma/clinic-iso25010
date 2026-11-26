import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { localToIso, SLOT_TIMES, todayIso } from '../api/format';
import type { Doctor, Page, PatientSummary } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { Alert, Field, PageHeader } from '../components/ui';

function PatientPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [q, setQ] = useState('');
  const results = useApi(
    () => (q.trim().length >= 2 ? api<Page<PatientSummary>>('/patients', { query: { q, pageSize: 10 } }) : Promise.resolve(null)),
    [q],
  );
  return (
    <>
      <Field label="Rechercher le patient (2 caractères min.)" id="patientSearch">
        <input id="patientSearch" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </Field>
      <Field label="Patient" id="patientId">
        <select id="patientId" required value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">— Choisir —</option>
          {results.data?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.lastName} {p.firstName} — {p.nationalId}
            </option>
          ))}
          {value && !results.data?.items.some((p) => p.id === value) ? <option value={value}>Patient sélectionné</option> : null}
        </select>
      </Field>
    </>
  );
}

export function BookAppointmentPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isPatient = user?.role === 'PATIENT';
  const [patientId, setPatientId] = useState(isPatient ? (user?.patientId ?? '') : (params.get('patientId') ?? ''));
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(todayIso(1));
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState('30');
  const [reason, setReason] = useState('');
  const doctors = useApi(() => api<Doctor[]>('/doctors'), []);
  const { pending, error, run } = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { patientId, doctorId, start: localToIso(date, time), durationMinutes: Number(duration), reason };
    const created = await run(() => api('/appointments', { method: 'POST', body }));
    // Land on the patient's own appointments so the new booking is immediately visible.
    if (created) navigate(isPatient ? '/appointments' : `/appointments?patientId=${patientId}`);
  };

  return (
    <>
      <PageHeader title="Nouveau rendez-vous" />
      <form className="card form-grid" onSubmit={submit} aria-label="Prise de rendez-vous">
        <Alert message={error ?? doctors.error} />
        {isPatient ? null : <PatientPicker value={patientId} onChange={setPatientId} />}
        <Field label="Médecin" id="doctorId">
          <select id="doctorId" required value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">— Choisir —</option>
            {doctors.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.user.fullName} — {d.specialties.map((s) => s.specialty.name).join(', ')}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" id="date">
          <input id="date" type="date" required min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Heure (Tunis)" id="time">
          <select id="time" value={time} onChange={(e) => setTime(e.target.value)}>
            {SLOT_TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Durée" id="duration">
          <select id="duration" value={duration} onChange={(e) => setDuration(e.target.value)}>
            {['15', '30', '45', '60'].map((d) => <option key={d} value={d}>{d} min</option>)}
          </select>
        </Field>
        <Field label="Motif" id="reason">
          <input id="reason" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <p className="muted">Ouvert du lundi au samedi, 08:00–18:00. Annulation par le patient au plus tard 24 h avant.</p>
        <button type="submit" className="primary" disabled={pending}>
          Réserver
        </button>
      </form>
    </>
  );
}
