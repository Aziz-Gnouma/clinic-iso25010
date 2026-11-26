import { Activity, CalendarRange, CheckCircle2, ClipboardSignature, type LucideIcon, UserRoundX, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { APPOINTMENT_LABELS, todayIso } from '../api/format';
import type { AppointmentStatus, DashboardSummary, Doctor } from '../api/types';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { Bars, Columns3D, Donut } from '../components/charts';
import { Tilt } from '../components/Tilt';
import { Alert, Field, Loading, PageHeader } from '../components/ui';

const STATUS_COLORS: Record<AppointmentStatus, string> = {
  REQUESTED: '#8b5cf6',
  CONFIRMED: '#3b82f6',
  CHECKED_IN: '#f59e0b',
  COMPLETED: '#10b981',
  CANCELLED: '#94a3b8',
  NO_SHOW: '#ef4444',
};

function Kpi({ label, value, icon: Icon, tone }: { label: string; value: string | number; icon: LucideIcon; tone: string }) {
  return (
    <Tilt className={`kpi tone-${tone}`}>
      <span className="kpi-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </Tilt>
  );
}

function Panel({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  const id = `panel-${title.replace(/\W+/g, '-')}`;
  return (
    <section className={`card panel${wide ? ' wide' : ''}`} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

function DashboardFilters(props: {
  from: string; to: string; doctorId: string; showDoctor: boolean; doctors: Doctor[] | undefined;
  onFrom: (v: string) => void; onTo: (v: string) => void; onDoctor: (v: string) => void;
}) {
  return (
    <form className="filters card" aria-label="Filtres du tableau de bord" onSubmit={(e) => e.preventDefault()}>
      <Field label="Du" id="from">
        <input id="from" type="date" value={props.from} onChange={(e) => props.onFrom(e.target.value)} />
      </Field>
      <Field label="Au" id="to">
        <input id="to" type="date" value={props.to} onChange={(e) => props.onTo(e.target.value)} />
      </Field>
      {props.showDoctor ? (
        <Field label="Médecin" id="doctor">
          <select id="doctor" value={props.doctorId} onChange={(e) => props.onDoctor(e.target.value)}>
            <option value="">Tous les médecins</option>
            {props.doctors?.map((d) => (
              <option key={d.id} value={d.id}>{d.user.fullName}</option>
            ))}
          </select>
        </Field>
      ) : null}
    </form>
  );
}

function Overview({ data }: { data: DashboardSummary }) {
  const slices = (Object.keys(STATUS_COLORS) as AppointmentStatus[])
    .map((s) => ({ label: APPOINTMENT_LABELS[s], value: data.appointments.byStatus[s] ?? 0, color: STATUS_COLORS[s] }))
    .filter((s) => s.value > 0);

  return (
    <>
      <div className="kpis">
        <Kpi label="Rendez-vous sur la période" value={data.appointments.total} icon={CalendarRange} tone="blue" />
        <Kpi label="Taux de réalisation" value={`${data.appointments.completionRate} %`} icon={CheckCircle2} tone="green" />
        <Kpi label="Taux d'absence" value={`${data.appointments.noShowRate} %`} icon={UserRoundX} tone="red" />
        <Kpi label="Ordonnances signées" value={data.totals.signedPrescriptions} icon={ClipboardSignature} tone="violet" />
        <Kpi label="Patients enregistrés" value={data.totals.patients} icon={Users} tone="teal" />
      </div>
      <div className="dashboard-grid">
        <Panel title="Activité quotidienne" wide>
          <Columns3D label="Rendez-vous par jour" points={data.daily.slice(-14).map((d) => ({ label: d.day, value: d.total }))} />
        </Panel>
        <Panel title="Rendez-vous par statut">
          <Donut slices={slices} centerLabel="rendez-vous" />
        </Panel>
        <Panel title="Rendez-vous par médecin">
          <Bars rows={data.perDoctor.map((d) => ({ label: d.doctorName, value: d.total }))} />
        </Panel>
        <Panel title="Médicaments les plus prescrits">
          <Bars rows={data.topMedications.map((m) => ({ label: m.name, value: m.prescribed }))} />
        </Panel>
      </div>
    </>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState(todayIso(-30));
  const [to, setTo] = useState(todayIso(1));
  const [doctorId, setDoctorId] = useState('');
  const doctors = useApi(() => api<Doctor[]>('/doctors'), []);
  const { data, error, loading } = useApi(
    () => api<DashboardSummary>('/dashboard', { query: { from, to, doctorId } }),
    [from, to, doctorId],
  );

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle={`Bonjour ${user?.fullName ?? ''} — voici l’activité de la clinique.`}>
        <span className="live-pill"><Activity size={14} aria-hidden="true" /> Données en temps réel</span>
      </PageHeader>
      <DashboardFilters
        from={from} to={to} doctorId={doctorId} showDoctor={user?.role !== 'DOCTOR'} doctors={doctors.data}
        onFrom={setFrom} onTo={setTo} onDoctor={setDoctorId}
      />
      <Alert message={error} />
      <Loading when={loading} />
      {data ? <Overview data={data} /> : null}
    </>
  );
}
