import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { APPOINTMENT_LABELS, PRESCRIPTION_LABELS } from '../api/format';
import type { AppointmentStatus, PrescriptionStatus } from '../api/types';

export function Alert({ message, kind = 'error' }: { message: string | null | undefined; kind?: 'error' | 'success' }) {
  if (!message) return null;
  const Icon = kind === 'error' ? AlertCircle : CheckCircle2;
  return (
    <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function Loading({ when }: { when: boolean }) {
  return when ? (
    <div className="loading" aria-live="polite">
      <span className="spinner" aria-hidden="true" /> Chargement…
    </div>
  ) : null;
}

export function StatusBadge({ status }: { status: AppointmentStatus | PrescriptionStatus }) {
  const label = (APPOINTMENT_LABELS as Record<string, string>)[status] ?? (PRESCRIPTION_LABELS as Record<string, string>)[status];
  return <span className={`badge badge-${status.toLowerCase()}`}>{label}</span>;
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted">
        {total} résultat{total > 1 ? 's' : ''} · page {page} / {pages}
      </span>
      <div className="pagination-buttons">
        <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1}>
          Précédent
        </button>
        <button type="button" onClick={() => onChange(page + 1)} disabled={page >= pages}>
          Suivant
        </button>
      </div>
    </nav>
  );
}

export function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      <div className="page-actions">{children}</div>
    </div>
  );
}
