import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { formatDateTime, PRESCRIPTION_LABELS } from '../api/format';
import type { Medication, Page, PrescriptionDetail, User } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { type ConfirmOptions, useConfirm, useToast } from '../components/overlays';
import { Alert, Field, Loading, PageHeader, Pagination, StatusBadge } from '../components/ui';

export function PrescriptionsPage() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi(
    () => api<Page<PrescriptionDetail>>('/prescriptions', { query: { status, page, pageSize: 20 } }),
    [status, page],
  );
  return (
    <>
      <PageHeader title="Ordonnances" />
      <form className="filters card" aria-label="Filtres des ordonnances" onSubmit={(e) => e.preventDefault()}>
        <Field label="Statut" id="rxStatus">
          <select id="rxStatus" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">Tous</option>
            {Object.entries(PRESCRIPTION_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </form>
      <Alert message={error} />
      <Loading when={loading} />
      {data ? (
        <section className="card">
          <table>
            <caption className="sr-only">Liste des ordonnances</caption>
            <thead>
              <tr><th scope="col">Date</th><th scope="col">Patient</th><th scope="col">Médecin</th><th scope="col">Lignes</th><th scope="col">Statut</th></tr>
            </thead>
            <tbody>
              {data.items.map((rx) => (
                <tr key={rx.id}>
                  <td><Link to={`/prescriptions/${rx.id}`}>{formatDateTime(rx.signedAt ?? rx.createdAt)}</Link></td>
                  <td>{rx.patient.lastName} {rx.patient.firstName}</td>
                  <td>{rx.doctor.user.fullName}</td>
                  <td>{rx.items.length}</td>
                  <td><StatusBadge status={rx.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 ? <p className="muted">Aucune ordonnance.</p> : null}
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </section>
      ) : null}
    </>
  );
}

function AddItemForm({ prescriptionId, onAdded }: { prescriptionId: string; onAdded: () => void }) {
  const meds = useApi(() => api<Medication[]>('/medications'), []);
  const [item, setItem] = useState({ medicationId: '', dosage: '', quantity: '1', durationDays: '7' });
  const { pending, error, run } = useAction();
  const set = (k: keyof typeof item) => (e: { target: { value: string } }) => setItem({ ...item, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { ...item, quantity: Number(item.quantity), durationDays: Number(item.durationDays) };
    if (await run(() => api(`/prescriptions/${prescriptionId}/items`, { method: 'POST', body }))) {
      setItem({ medicationId: '', dosage: '', quantity: '1', durationDays: '7' });
      onAdded();
    }
  };

  return (
    <form className="card form-grid" onSubmit={submit} aria-labelledby="add-item">
      <h2 id="add-item">Ajouter un médicament</h2>
      <Alert message={error} />
      <Field label="Médicament" id="medicationId">
        <select id="medicationId" required value={item.medicationId} onChange={set('medicationId')}>
          <option value="">— Choisir —</option>
          {meds.data?.map((m) => <option key={m.id} value={m.id}>{m.name} {m.strength} ({m.form})</option>)}
        </select>
      </Field>
      <Field label="Posologie" id="dosage"><input id="dosage" required maxLength={200} value={item.dosage} onChange={set('dosage')} /></Field>
      <Field label="Quantité (boîtes)" id="quantity"><input id="quantity" type="number" min={1} max={100} required value={item.quantity} onChange={set('quantity')} /></Field>
      <Field label="Durée (jours)" id="durationDays"><input id="durationDays" type="number" min={1} max={365} required value={item.durationDays} onChange={set('durationDays')} /></Field>
      <button type="submit" disabled={pending}>Ajouter</button>
    </form>
  );
}

type Call = (path: string, method?: string) => void;

/** Which workflow buttons the current user gets (the API re-checks everything). */
function PrescriptionActions({ rx, isAuthor, isDesk, call }: { rx: PrescriptionDetail; isAuthor: boolean; isDesk: boolean; call: Call }) {
  const canSign = isAuthor && rx.status === 'DRAFT';
  const canDispense = isDesk && rx.status === 'SIGNED';
  const canCancel = isAuthor && (rx.status === 'DRAFT' || rx.status === 'SIGNED');
  return (
    <>
      {canSign ? <button type="button" className="primary" onClick={() => call('/sign')}>Signer</button> : null}
      {canDispense ? <button type="button" className="primary" onClick={() => call('/dispense')}>Délivrer</button> : null}
      {canCancel ? <button type="button" className="danger" onClick={() => call('/cancel')}>Annuler l’ordonnance</button> : null}
    </>
  );
}

function ItemsTable({ rx, editable, call }: { rx: PrescriptionDetail; editable: boolean; call: Call }) {
  return (
    <section className="card">
      <table>
        <caption>Médicaments prescrits</caption>
        <thead><tr><th scope="col">Médicament</th><th scope="col">Posologie</th><th scope="col">Quantité</th><th scope="col">Durée</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rx.items.map((i) => (
            <tr key={i.medicationId}>
              <td>{i.medication.name} {i.medication.strength}</td>
              <td>{i.dosage}</td>
              <td>{i.quantity}</td>
              <td>{i.durationDays} j</td>
              <td>{editable ? <button type="button" onClick={() => call(`/items/${i.medicationId}`, 'DELETE')} aria-label={`Retirer ${i.medication.name}`}>Retirer</button> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rx.items.length === 0 ? <p className="muted">Aucune ligne pour l’instant.</p> : null}
    </section>
  );
}

function permissionsFor(user: User | null, rx: PrescriptionDetail | undefined) {
  const isAuthor = Boolean(user && rx && user.role === 'DOCTOR' && rx.doctorId === user.doctorId);
  const isDesk = user?.role === 'ADMIN' || user?.role === 'RECEPTIONIST';
  return { isAuthor, isDesk, editable: isAuthor && rx?.status === 'DRAFT' };
}

/** Irreversible steps ask for confirmation first (BR-06: a signed prescription is frozen). */
const CONFIRMATIONS = new Map<string, ConfirmOptions>([
  ['/sign', { title: 'Signer cette ordonnance ?', message: 'Une fois signée, elle ne peut plus être modifiée et devient visible par le patient.', confirmLabel: 'Signer définitivement' }],
  ['/cancel', { title: 'Annuler cette ordonnance ?', message: "Elle ne pourra plus être délivrée. L'action est tracée dans le journal d'audit.", confirmLabel: "Annuler l'ordonnance", tone: 'danger' }],
]);
const DONE = new Map([
  ['/sign', 'Ordonnance signée.'],
  ['/dispense', 'Ordonnance délivrée.'],
  ['/cancel', 'Ordonnance annulée.'],
]);

export function PrescriptionDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { data: rx, error, loading, reload } = useApi(() => api<PrescriptionDetail>(`/prescriptions/${id}`), [id]);
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const { isAuthor, isDesk, editable } = permissionsFor(user, rx);

  const call: Call = async (path, method = 'POST') => {
    const ask = CONFIRMATIONS.get(path);
    if (ask && (await confirm(ask)) === null) return;
    const ok = await action.run(() => api(`/prescriptions/${id}${path}`, { method }).then(() => true));
    const done = DONE.get(path);
    if (ok && done) toast.success(done);
    reload();
  };

  return (
    <>
      <Loading when={loading} />
      <Alert message={error ?? action.error} />
      {rx ? (
        <>
          <PageHeader title={`Ordonnance — ${rx.patient.firstName} ${rx.patient.lastName}`}>
            <PrescriptionActions rx={rx} isAuthor={isAuthor} isDesk={isDesk} call={call} />
          </PageHeader>
          <p>
            <StatusBadge status={rx.status} /> {rx.doctor.user.fullName} · CIN patient {rx.patient.nationalId}
            {rx.signedAt ? ` · signée le ${formatDateTime(rx.signedAt)}` : ''}
          </p>
          <ItemsTable rx={rx} editable={editable} call={call} />
          {editable ? <AddItemForm prescriptionId={rx.id} onAdded={reload} /> : null}
        </>
      ) : null}
    </>
  );
}
