import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { formatDate } from '../api/format';
import type { PatientDetail, Role } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { useConfirm, useToast } from '../components/overlays';
import { Alert, Field, Loading, PageHeader } from '../components/ui';

function ContactForm({ patient, onSaved }: { patient: PatientDetail; onSaved: () => void }) {
  const [email, setEmail] = useState(patient.email);
  const [phone, setPhone] = useState(patient.phone);
  const { pending, error, run } = useAction();
  const toast = useToast();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(() => api(`/patients/${patient.id}/contact`, { method: 'PATCH', body: { email, phone } }).then(() => true));
    if (ok) {
      toast.success('Coordonnées mises à jour.');
      onSaved();
    }
  };

  return (
    <form className="card form-grid" onSubmit={submit} aria-labelledby="contact-title">
      <h2 id="contact-title">Coordonnées</h2>
      <Alert message={error} />
      <Field label="E-mail" id="contactEmail">
        <input id="contactEmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Téléphone" id="contactPhone">
        <input id="contactPhone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <button type="submit" disabled={pending}>
        Mettre à jour
      </button>
    </form>
  );
}

function PatientActions({ patientId, role, onDelete }: { patientId: string; role: Role | undefined; onDelete: () => void }) {
  return (
    <>
      {role === 'ADMIN' || role === 'RECEPTIONIST' ? (
        <Link className="button primary" to={`/appointments/new?patientId=${patientId}`}>
          Prendre rendez-vous
        </Link>
      ) : null}
      {role === 'DOCTOR' ? (
        <Link className="button" to={`/patients/${patientId}/record`}>
          Dossier médical
        </Link>
      ) : null}
      {role === 'ADMIN' ? (
        <button type="button" className="danger" onClick={onDelete}>
          Supprimer
        </button>
      ) : null}
    </>
  );
}

export function PatientDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: patient, error, loading, reload } = useApi(() => api<PatientDetail>(`/patients/${id}`), [id]);
  const remove = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const role = user?.role;

  const deletePatient = async () => {
    const answer = await confirm({
      title: `Supprimer ${patient?.firstName ?? ''} ${patient?.lastName ?? ''} ?`,
      message: "Suppression définitive du dossier. Elle est refusée si le patient a déjà des rendez-vous ou des ordonnances (intégrité des données de santé).",
      confirmLabel: 'Supprimer définitivement',
      tone: 'danger',
    });
    if (answer === null) return;
    const ok = await remove.run(() => api(`/patients/${id}`, { method: 'DELETE' }).then(() => true));
    if (ok) {
      toast.success('Patient supprimé.');
      navigate('/patients');
    }
  };

  return (
    <>
      <Loading when={loading} />
      <Alert message={error ?? remove.error} />
      {patient ? (
        <>
          <PageHeader title={`${patient.firstName} ${patient.lastName}`}>
            <PatientActions patientId={patient.id} role={role} onDelete={deletePatient} />
          </PageHeader>
          <dl className="card details">
            <dt>CIN</dt>
            <dd>{patient.nationalId}</dd>
            <dt>Date de naissance</dt>
            <dd>{formatDate(patient.birthDate)}</dd>
            <dt>Rendez-vous</dt>
            <dd>{patient._count.appointments}</dd>
            <dt>Ordonnances</dt>
            <dd>{patient._count.prescriptions}</dd>
            <dt>Espace patient</dt>
            <dd>{patient.userId ? 'Activé' : 'Non activé'}</dd>
          </dl>
          {role !== 'DOCTOR' ? <ContactForm patient={patient} onSaved={reload} /> : null}
        </>
      ) : null}
    </>
  );
}
