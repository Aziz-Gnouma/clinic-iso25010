import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

/* =====================================================================
   Modal — native <dialog>: focus trap, Esc to close, inert background
   and correct ARIA semantics come from the browser itself.
   ===================================================================== */

export type Tone = 'primary' | 'danger' | 'success';
const TONE_ICON: Record<Tone, LucideIcon> = { primary: Info, danger: AlertTriangle, success: CheckCircle2 };

interface ModalProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
  size?: 'sm' | 'md' | 'lg';
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ open, title, description, tone = 'primary', icon, size = 'md', onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const Icon = icon ?? TONE_ICON[tone];

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Focus the first field; for plain confirmations, the safe "Annuler" button (never the destructive action).
      const target = dialog.querySelector<HTMLElement>('.modal-body input, .modal-body select, .modal-body textarea, .modal-footer button');
      target?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal modal-${size}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault(); // Esc: let React state drive the closing
        onClose();
      }}
    >
      {open ? (
        <div className="modal-card">
          <header className="modal-header">
            <span className={`modal-icon tone-${tone}`} aria-hidden="true">
              <Icon size={22} />
            </span>
            <div className="modal-titles">
              <h2 id={titleId}>{title}</h2>
              {description ? <p id={descId}>{description}</p> : null}
            </div>
            <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** Standard footer: secondary "Annuler" + primary/danger action. */
export function ModalFooter({ onCancel, submitLabel, pending, tone = 'primary' }: { onCancel: () => void; submitLabel: string; pending?: boolean; tone?: Tone }) {
  return (
    <footer className="modal-footer">
      <button type="button" onClick={onCancel}>
        Annuler
      </button>
      <button type="submit" className={tone === 'danger' ? 'danger' : 'primary'} disabled={pending}>
        {pending ? 'Patientez…' : submitLabel}
      </button>
    </footer>
  );
}

/* =====================================================================
   Confirm dialog — `await confirm({...})` returns the typed text
   ('' when there is no input) or null when cancelled.
   ===================================================================== */

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  tone?: Tone;
  input?: { label: string; placeholder?: string; multiline?: boolean };
}

type Pending = ConfirmOptions & { resolve: (value: string | null) => void };
const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<string | null>) | null>(null);

function ConfirmBody({ pending, onDone }: { pending: Pending; onDone: (value: string | null) => void }) {
  const [value, setValue] = useState('');
  const fieldId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onDone(pending.input ? value.trim() : '');
  };
  const fieldProps = { id: fieldId, required: true, value, placeholder: pending.input?.placeholder, onChange: (e: { target: { value: string } }) => setValue(e.target.value) };

  return (
    <form onSubmit={submit}>
      {pending.input ? (
        <div className="modal-body">
          <div className="field">
            <label htmlFor={fieldId}>{pending.input.label}</label>
            {pending.input.multiline ? <textarea rows={4} maxLength={5000} {...fieldProps} /> : <input maxLength={500} {...fieldProps} />}
          </div>
        </div>
      ) : null}
      <ModalFooter onCancel={() => onDone(null)} submitLabel={pending.confirmLabel} tone={pending.tone} />
    </form>
  );
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<string | null>((resolve) => setPending({ ...options, resolve })),
    [],
  );
  const done = (value: string | null) => {
    pending?.resolve(value);
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal open={pending !== null} title={pending?.title ?? ''} description={pending?.message} tone={pending?.tone ?? 'primary'} size="sm" onClose={() => done(null)}>
        {pending ? <ConfirmBody pending={pending} onDone={done} /> : null}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}

/* =====================================================================
   Toasts — polite live region, auto-dismiss after 4.5 s.
   ===================================================================== */

interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}
const ToastContext = createContext<{ success: (t: string) => void; error: (t: string) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const push = useCallback((kind: Toast['kind'], text: string) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((list) => [...list, { id, kind, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);
  const api = useMemo(() => ({ success: (t: string) => push('success', t), error: (t: string) => push('error', t) }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.kind === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
