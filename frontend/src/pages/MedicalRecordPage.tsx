import { useParams } from 'react-router-dom';
import { api } from '../api/client';
import { formatDate, formatDateTime } from '../api/format';
import type { MedicalRecord } from '../api/types';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { Alert, Loading, PageHeader, StatusBadge } from '../components/ui';

/** Used by doctors (/patients/:id/record) and by patients for their own record (/my-record). */
export function MedicalRecordPage() {
  const { user } = useAuth();
  const params = useParams();
  const patientId = params.id ?? user?.patientId ?? '';
  const { data, error, loading } = useApi(() => api<MedicalRecord>(`/patients/${patientId}/medical-record`), [patientId]);

  return (
    <>
      <PageHeader title={data ? `Dossier médical — ${data.patient.firstName} ${data.patient.lastName}` : 'Dossier médical'} />
      <Loading when={loading} />
      <Alert message={error} />
      {data ? (
        <>
          <p className="muted">
            CIN {data.patient.nationalId} · né(e) le {formatDate(data.patient.birthDate)} · {data.patient.phone}
          </p>
          <section className="card" aria-labelledby="rec-apts">
            <h2 id="rec-apts">Consultations</h2>
            {data.appointments.length === 0 ? <p className="muted">Aucune consultation.</p> : null}
            <ul className="timeline">
              {data.appointments.map((a) => (
                <li key={a.id}>
                  <strong>{formatDateTime(a.start)}</strong> — {a.doctorName} — {a.reason} <StatusBadge status={a.status} />
                  {a.notes.map((n) => (
                    <blockquote key={n.id}>{n.content}</blockquote>
                  ))}
                </li>
              ))}
            </ul>
          </section>
          <section className="card" aria-labelledby="rec-rx">
            <h2 id="rec-rx">Ordonnances</h2>
            {data.prescriptions.length === 0 ? <p className="muted">Aucune ordonnance.</p> : null}
            <ul className="timeline">
              {data.prescriptions.map((p) => (
                <li key={p.id}>
                  <strong>{p.signedAt ? formatDateTime(p.signedAt) : 'Non signée'}</strong> — {p.doctorName} <StatusBadge status={p.status} />
                  <ul>
                    {p.items.map((i) => (
                      <li key={i.medicationName}>
                        {i.medicationName} — {i.dosage} — {i.quantity} boîte(s), {i.durationDays} j
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </>
  );
}
