import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { formatDate } from '../api/format';
import type { Page, PatientSummary } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { UserRoundPlus } from 'lucide-react';
import { Modal, ModalFooter, useToast } from '../components/overlays';
import { Alert, Field, Loading, PageHeader, Pagination } from '../components/ui';

const EMPTY = { nationalId: '', firstName: '', lastName: '', email: '', phone: '', birthDate: '' };

function PatientModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (p: PatientSummary) => void }) {
  const [form, setForm] = useState(EMPTY);
  const { pending, error, run } = useAction();
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const created = await run(() => api<PatientSummary>('/patients', { method: 'POST', body: form }));
    if (created) {
      setForm(EMPTY);
      onCreated(created);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nouveau patient" description="Le CIN et l'e-mail doivent être uniques (règle BR-07)." icon={UserRoundPlus} size="lg">
      <form onSubmit={submit}>
      <div className="modal-body form-grid">
      <Alert message={error} />
      <Field label="CIN (8 chiffres)" id="nationalId">
        <input id="nationalId" required pattern="\d{8}" inputMode="numeric" value={form.nationalId} onChange={set('nationalId')} />
      </Field>
      <Field label="Prénom" id="firstName">
        <input id="firstName" required maxLength={100} value={form.firstName} onChange={set('firstName')} />
      </Field>
      <Field label="Nom" id="lastName">
        <input id="lastName" required maxLength={100} value={form.lastName} onChange={set('lastName')} />
      </Field>
      <Field label="E-mail" id="emailNew">
        <input id="emailNew" type="email" required value={form.email} onChange={set('email')} />
      </Field>
      <Field label="Téléphone" id="phone">
        <input id="phone" type="tel" required value={form.phone} onChange={set('phone')} />
      </Field>
      <Field label="Date de naissance" id="birthDate">
        <input id="birthDate" type="date" required value={form.birthDate} onChange={set('birthDate')} />
      </Field>
      </div>
      <ModalFooter onCancel={onClose} submitLabel="Enregistrer le patient" pending={pending} />
      </form>
    </Modal>
  );
}

export function PatientsPage() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(
    () => api<Page<PatientSummary>>('/patients', { query: { q: search, page, pageSize: 20 } }),
    [search, page],
  );
  const canCreate = user?.role === 'ADMIN' || user?.role === 'RECEPTIONIST';
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  return (
    <>
      <PageHeader title="Patients" subtitle="Recherche par nom, CIN ou e-mail parmi tous les dossiers.">
        {canCreate ? (
          <button type="button" className="primary" onClick={() => setCreating(true)}>
            <UserRoundPlus size={18} aria-hidden="true" /> Nouveau patient
          </button>
        ) : null}
      </PageHeader>
      <form
        role="search"
        className="filters card"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q);
        }}
      >
        <Field label="Rechercher (nom, CIN, e-mail)" id="q">
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        <button type="submit">Rechercher</button>
      </form>
      <Alert message={error} />
      <Loading when={loading} />
      {data ? (
        <section className="card">
          <table>
            <caption className="sr-only">Liste des patients</caption>
            <thead>
              <tr>
                <th scope="col">Nom</th>
                <th scope="col">CIN</th>
                <th scope="col">Naissance</th>
                <th scope="col">Contact</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/patients/${p.id}`}>
                      {p.lastName} {p.firstName}
                    </Link>
                  </td>
                  <td>{p.nationalId}</td>
                  <td>{formatDate(p.birthDate)}</td>
                  <td>
                    {p.email}
                    <br />
                    <small>{p.phone}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </section>
      ) : null}
      <PatientModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(p) => {
          setCreating(false);
          toast.success(`Patient ${p.firstName} ${p.lastName} enregistré.`);
          reload();
        }}
      />
    </>
  );
}
