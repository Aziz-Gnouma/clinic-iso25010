import { Pill, Plus, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { formatDateTime, ROLE_LABELS, todayIso } from '../api/format';
import type { AdminUser, AuditEntry, Medication, Page, Role } from '../api/types';
import { useAction, useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { Modal, ModalFooter, useConfirm, useToast } from '../components/overlays';
import { Alert, Field, Loading, PageHeader, Pagination } from '../components/ui';

// ---------------------------------------------------------------- Medications (CRUD)
const EMPTY_MED = { name: '', form: '', strength: '' };

function MedicationModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (name: string) => void }) {
  const [form, setForm] = useState(EMPTY_MED);
  const { pending, error, run } = useAction();
  const set = (k: keyof typeof EMPTY_MED) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('/medications', { method: 'POST', body: form }))) {
      onCreated(form.name);
      setForm(EMPTY_MED);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nouveau médicament" description="Ajout au catalogue utilisé par les médecins pour les ordonnances." icon={Pill}>
      <form onSubmit={submit}>
        <div className="modal-body form-grid">
          <Alert message={error} />
          <Field label="Nom" id="medName"><input id="medName" required value={form.name} onChange={set('name')} /></Field>
          <Field label="Forme" id="medForm"><input id="medForm" required placeholder="Comprimé, sirop…" value={form.form} onChange={set('form')} /></Field>
          <Field label="Dosage" id="medStrength"><input id="medStrength" required placeholder="500 mg" value={form.strength} onChange={set('strength')} /></Field>
        </div>
        <ModalFooter onCancel={onClose} submitLabel="Ajouter au catalogue" pending={pending} />
      </form>
    </Modal>
  );
}

export function MedicationsPage() {
  const { data, error, loading, reload } = useApi(() => api<Medication[]>('/medications', { query: { includeInactive: true } }), []);
  const [creating, setCreating] = useState(false);
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const mutate = async (call: () => Promise<unknown>, success: string) => {
    if ((await action.run(() => call().then(() => true))) === true) toast.success(success);
    reload();
  };
  const toggle = async (m: Medication) => {
    if (m.isActive) {
      const ok = await confirm({ title: `Désactiver ${m.name} ?`, message: 'Il ne pourra plus être prescrit. Les ordonnances existantes restent inchangées.', confirmLabel: 'Désactiver', tone: 'danger' });
      if (ok === null) return;
    }
    await mutate(() => api(`/medications/${m.id}`, { method: 'PATCH', body: { isActive: !m.isActive } }), m.isActive ? `${m.name} désactivé.` : `${m.name} réactivé.`);
  };
  const remove = async (m: Medication) => {
    const ok = await confirm({ title: `Supprimer ${m.name} ?`, message: 'Action définitive. Impossible si le médicament figure déjà sur une ordonnance : préférez alors la désactivation.', confirmLabel: 'Supprimer définitivement', tone: 'danger' });
    if (ok !== null) await mutate(() => api(`/medications/${m.id}`, { method: 'DELETE' }), `${m.name} supprimé du catalogue.`);
  };

  return (
    <>
      <PageHeader title="Médicaments" subtitle="Catalogue utilisé pour la rédaction des ordonnances.">
        <button type="button" className="primary" onClick={() => setCreating(true)}>
          <Plus size={18} aria-hidden="true" /> Nouveau médicament
        </button>
      </PageHeader>
      <Alert message={error ?? action.error} />
      <Loading when={loading} />
      <section className="card">
        <table>
          <caption className="sr-only">Catalogue des médicaments</caption>
          <thead><tr><th scope="col">Nom</th><th scope="col">Forme</th><th scope="col">Dosage</th><th scope="col">Statut</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            {data?.map((m) => (
              <tr key={m.id}>
                <td><strong>{m.name}</strong></td><td>{m.form}</td><td>{m.strength}</td>
                <td><span className={`badge ${m.isActive ? 'badge-completed' : 'badge-cancelled'}`}>{m.isActive ? 'Actif' : 'Inactif'}</span></td>
                <td className="row-actions">
                  <button type="button" onClick={() => toggle(m)}>{m.isActive ? 'Désactiver' : 'Activer'}</button>
                  <button type="button" className="ghost-danger" aria-label={`Supprimer ${m.name}`} onClick={() => remove(m)}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <MedicationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(name) => {
          setCreating(false);
          toast.success(`${name} ajouté au catalogue.`);
          reload();
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- Users
const EMPTY_USER = { email: '', fullName: '', password: '', role: 'RECEPTIONIST' as Role, licenseNumber: '', patientId: '' };

function UserModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (name: string) => void }) {
  const [form, setForm] = useState(EMPTY_USER);
  const { pending, error, run } = useAction();
  const set = (k: keyof typeof EMPTY_USER) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { licenseNumber, patientId, ...rest } = form;
    const body = { ...rest, ...(form.role === 'DOCTOR' ? { licenseNumber } : {}), ...(form.role === 'PATIENT' ? { patientId } : {}) };
    if (await run(() => api('/users', { method: 'POST', body }))) {
      onCreated(form.fullName);
      setForm(EMPTY_USER);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nouvel utilisateur" description="Le compte est actif immédiatement. Communiquez le mot de passe par un canal sûr." icon={UserPlus} size="lg">
      <form onSubmit={submit}>
        <div className="modal-body form-grid">
          <Alert message={error} />
          <Field label="Nom complet" id="uName"><input id="uName" required value={form.fullName} onChange={set('fullName')} /></Field>
          <Field label="E-mail" id="uEmail"><input id="uEmail" type="email" required value={form.email} onChange={set('email')} /></Field>
          <Field label="Rôle" id="uRole">
            <select id="uRole" value={form.role} onChange={set('role')}>
              {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Mot de passe" id="uPwd">
            <input id="uPwd" type="password" autoComplete="new-password" required minLength={10} aria-describedby="uPwdHint" value={form.password} onChange={set('password')} />
          </Field>
          <p id="uPwdHint" className="hint">10 caractères minimum, avec majuscule, minuscule, chiffre et symbole.</p>
          {form.role === 'DOCTOR' ? <Field label="N° d'inscription à l'Ordre" id="uLicense"><input id="uLicense" required value={form.licenseNumber} onChange={set('licenseNumber')} /></Field> : null}
          {form.role === 'PATIENT' ? <Field label="Identifiant du dossier patient" id="uPatient"><input id="uPatient" required value={form.patientId} onChange={set('patientId')} /></Field> : null}
        </div>
        <ModalFooter onCancel={onClose} submitLabel="Créer le compte" pending={pending} />
      </form>
    </Modal>
  );
}

function UserRow({ u, isSelf, onUpdate }: { u: AdminUser; isSelf: boolean; onUpdate: (u: AdminUser, body: object) => void }) {
  const locked = u.lockedUntil !== null && new Date(u.lockedUntil) > new Date();
  const state = !u.isActive ? ['Désactivé', 'badge-cancelled'] : locked ? ['Verrouillé', 'badge-no_show'] : ['Actif', 'badge-completed'];
  return (
    <tr>
      <td><strong>{u.fullName}</strong>{isSelf ? <span className="muted"> (vous)</span> : null}</td>
      <td>{u.email}</td>
      <td>{ROLE_LABELS[u.role]}</td>
      <td><span className={`badge ${state[1]}`}>{state[0]}</span></td>
      <td className="row-actions">
        <button type="button" disabled={isSelf} title={isSelf ? 'Vous ne pouvez pas désactiver votre propre compte' : undefined} onClick={() => onUpdate(u, { isActive: !u.isActive })}>
          {u.isActive ? 'Désactiver' : 'Réactiver'}
        </button>
        {locked ? <button type="button" onClick={() => onUpdate(u, { unlock: true })}>Déverrouiller</button> : null}
      </td>
    </tr>
  );
}

export function UsersPage() {
  const { user: me } = useAuth();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useApi(() => api<Page<AdminUser>>('/users', { query: { page, pageSize: 20 } }), [page]);
  const action = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const update = async (u: AdminUser, body: { isActive?: boolean; unlock?: boolean }) => {
    if (body.isActive === false) {
      const ok = await confirm({
        title: `Désactiver le compte de ${u.fullName} ?`,
        message: 'La personne ne pourra plus se connecter. Ses données et son historique sont conservés ; le compte peut être réactivé à tout moment.',
        confirmLabel: 'Désactiver le compte',
        tone: 'danger',
      });
      if (ok === null) return;
    }
    const done = await action.run(() => api(`/users/${u.id}`, { method: 'PATCH', body }).then(() => true));
    if (done) toast.success(body.unlock ? `Compte de ${u.fullName} déverrouillé.` : body.isActive ? `Compte de ${u.fullName} réactivé.` : `Compte de ${u.fullName} désactivé.`);
    reload();
  };

  return (
    <>
      <PageHeader title="Utilisateurs" subtitle="Comptes du personnel et accès au portail patient.">
        <button type="button" className="primary" onClick={() => setCreating(true)}>
          <UserPlus size={18} aria-hidden="true" /> Nouvel utilisateur
        </button>
      </PageHeader>
      <Alert message={error ?? action.error} />
      <Loading when={loading} />
      {data ? (
        <section className="card">
          <table>
            <caption className="sr-only">Comptes utilisateurs</caption>
            <thead><tr><th scope="col">Nom</th><th scope="col">E-mail</th><th scope="col">Rôle</th><th scope="col">État</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {data.items.map((u) => <UserRow key={u.id} u={u} isSelf={u.id === me?.id} onUpdate={update} />)}
            </tbody>
          </table>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </section>
      ) : null}
      <UserModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(name) => {
          setCreating(false);
          toast.success(`Compte de ${name} créé.`);
          reload();
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- Audit log
export function AuditPage() {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState(todayIso(-7));
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi(
    () => api<Page<AuditEntry>>('/audit-logs', { query: { action, from, page, pageSize: 25 } }),
    [action, from, page],
  );
  return (
    <>
      <PageHeader title="Journal d'audit" subtitle="Trace inaltérable des actions sensibles : qui, quoi, quand." />
      <form className="filters card" aria-label="Filtres du journal" onSubmit={(e) => e.preventDefault()}>
        <Field label="Action" id="auditAction">
          <select id="auditAction" value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }}>
            <option value="">Toutes</option>
            {['LOGIN_SUCCEEDED', 'LOGIN_FAILED', 'PATIENT_REGISTERED', 'MEDICAL_RECORD_VIEWED', 'APPOINTMENT_BOOKED', 'APPOINTMENT_CANCELLED', 'PRESCRIPTION_SIGNED', 'USER_CREATED', 'USER_UPDATED'].map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field label="Depuis" id="auditFrom"><input id="auditFrom" type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></Field>
      </form>
      <Alert message={error} />
      <Loading when={loading} />
      {data ? (
        <section className="card">
          <table>
            <caption className="sr-only">Actions sensibles tracées</caption>
            <thead><tr><th scope="col">Quand</th><th scope="col">Qui</th><th scope="col">Action</th><th scope="col">Cible</th><th scope="col">Détails</th></tr></thead>
            <tbody>
              {data.items.map((e) => (
                <tr key={e.id}>
                  <td>{formatDateTime(e.at)}</td>
                  <td>{e.actor ? `${e.actor.fullName} (${ROLE_LABELS[e.actor.role]})` : '—'}</td>
                  <td><code className="code-pill">{e.action}</code></td>
                  <td>{e.entityType} <small className="muted">{e.entityId.slice(0, 8)}</small></td>
                  <td><small className="muted">{e.details ? JSON.stringify(e.details) : ''}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </section>
      ) : null}
    </>
  );
}
