import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { APPOINTMENT_LABELS, formatDateTime, todayIso } from '../api/format';
import type { AppointmentItem, AppointmentStatus, Page, PrescriptionDetail, Role } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { type ConfirmOptions, useConfirm, useToast } from '../components/overlays';
import { Alert, Field, Loading, PageHeader, Pagination, StatusBadge } from '../components/ui';

type Action = {
  label: string;
  when: AppointmentStatus[];
  roles: Role[];
  /** Optional confirmation dialog (with a text field when a reason/note is needed). */
  ask?: (a: AppointmentItem) => ConfirmOptions;
  send: (a: AppointmentItem, answer: string) => Promise<unknown>;
  done: string;
};

const STAFF: Role[] = ['ADMIN', 'RECEPTIONIST'];
const transition = (action: string) => (a: AppointmentItem) => api(`/appointments/${a.id}/actions`, { method: 'POST', body: { action } });
const who = (a: AppointmentItem) => `${a.patient.firstName} ${a.patient.lastName}`;

/** Workflow buttons; the API re-checks every rule and permission. */
const ACTIONS: Action[] = [
  { label: 'Confirmer', send: transition('confirm'), when: ['REQUESTED'], roles: STAFF, done: 'Rendez-vous confirmé.' },
  { label: 'Arrivée', send: transition('check-in'), when: ['CONFIRMED'], roles: [...STAFF, 'DOCTOR'], done: 'Arrivée du patient enregistrée.' },
  { label: 'Terminer', send: transition('complete'), when: ['CHECKED_IN'], roles: ['DOCTOR'], done: 'Consultation terminée.' },
  {
    label: 'Absent',
    when: ['CONFIRMED'],
    roles: [...STAFF, 'DOCTOR'],
    ask: (a) => ({ title: `Déclarer ${who(a)} absent ?`, message: `Rendez-vous du ${formatDateTime(a.startAt)}. Possible uniquement après la fin du créneau (BR-09).`, confirmLabel: "Déclarer l'absence", tone: 'danger' }),
    send: transition('no-show'),
    done: 'Absence enregistrée.',
  },
  {
    label: 'Note',
    when: ['CHECKED_IN', 'COMPLETED'],
    roles: ['DOCTOR'],
    ask: (a) => ({ title: `Note clinique — ${who(a)}`, message: 'Visible uniquement par le patient et les médecins qui le suivent.', confirmLabel: 'Enregistrer la note', input: { label: 'Note clinique', multiline: true, placeholder: 'Examen, diagnostic, conduite à tenir…' } }),
    send: (a, content) => api(`/appointments/${a.id}/notes`, { method: 'POST', body: { content } }),
    done: 'Note clinique enregistrée.',
  },
  {
    label: 'Annuler',
    when: ['REQUESTED', 'CONFIRMED'],
    roles: [...STAFF, 'DOCTOR', 'PATIENT'],
    ask: (a) => ({ title: `Annuler le rendez-vous de ${who(a)} ?`, message: `${formatDateTime(a.startAt)} avec ${a.doctor.user.fullName}. Un patient ne peut annuler qu'au moins 24 h avant (BR-04).`, confirmLabel: 'Annuler le rendez-vous', tone: 'danger', input: { label: "Motif d'annulation", placeholder: 'Ex. : indisponibilité du patient' } }),
    send: (a, reason) => api(`/appointments/${a.id}/cancel`, { method: 'POST', body: { reason } }),
    done: 'Rendez-vous annulé.',
  },
];

export function AppointmentsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role as Role;
  const [params, setParams] = useSearchParams();
  const patientId = params.get('patientId') ?? '';
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState(todayIso(-1));
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(
    () => api<Page<AppointmentItem>>('/appointments', { query: { status, from, patientId, page, pageSize: 20 } }),
    [status, from, patientId, page],
  );
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const execute = async (x: Action, a: AppointmentItem) => {
    const answer = x.ask ? await confirm(x.ask(a)) : '';
    if (answer === null) return;
    const ok = await action.run(() => x.send(a, answer).then(() => true));
    if (ok) toast.success(x.done);
    reload();
  };
  const prescribe = async (a: AppointmentItem) => {
    const rx = await action.run(() => api<PrescriptionDetail>('/prescriptions', { method: 'POST', body: { appointmentId: a.id } }));
    if (rx) navigate(`/prescriptions/${rx.id}`);
  };

  return (
    <>
      <PageHeader title={role === 'DOCTOR' ? 'Mon agenda' : role === 'PATIENT' ? 'Mes rendez-vous' : 'Rendez-vous'}>
        {role !== 'DOCTOR' ? (
          <Link className="button primary" to="/appointments/new">
            Nouveau rendez-vous
          </Link>
        ) : null}
      </PageHeader>
      <form className="filters card" aria-label="Filtres des rendez-vous" onSubmit={(e) => e.preventDefault()}>
        <Field label="Statut" id="status">
          <select id="status" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">Tous</option>
            {Object.entries(APPOINTMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="À partir du" id="fromDate">
          <input id="fromDate" type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} />
        </Field>
        {patientId ? (
          <button type="button" onClick={() => setParams({})}>
            Afficher tous les patients
          </button>
        ) : null}
      </form>
      <Alert message={error ?? action.error} />
      <Loading when={loading} />
      {data ? (
        <section className="card">
          <table>
            <caption className="sr-only">Liste des rendez-vous</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Patient</th>
                <th scope="col">Médecin</th>
                <th scope="col">Motif</th>
                <th scope="col">Statut</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td>{formatDateTime(a.startAt)}</td>
                  <td>{a.patient.lastName} {a.patient.firstName}</td>
                  <td>{a.doctor.user.fullName}</td>
                  <td>{a.reason}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td className="row-actions">
                    {ACTIONS.filter((x) => x.when.includes(a.status) && x.roles.includes(role)).map((x) => (
                      <button key={x.label} type="button" disabled={action.pending} onClick={() => execute(x, a)} aria-label={`${x.label} le rendez-vous de ${a.patient.lastName} du ${formatDateTime(a.startAt)}`}>
                        {x.label}
                      </button>
                    ))}
                    {role === 'DOCTOR' && a.status === 'COMPLETED' ? (
                      <button type="button" onClick={() => prescribe(a)} aria-label={`Ordonnance pour ${a.patient.lastName}`}>Ordonnance</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 ? <p className="muted">Aucun rendez-vous.</p> : null}
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </section>
      ) : null}
    </>
  );
}
