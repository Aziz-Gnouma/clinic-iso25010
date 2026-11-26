import {
  CalendarDays,
  ClipboardList,
  FileHeart,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Pill,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ROLE_LABELS } from '../api/format';
import type { Role } from '../api/types';
import { useAuth } from '../auth/AuthContext';

const NAV: Array<{ to: string; label: string; icon: LucideIcon; roles: Role[] }> = [
  { to: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard, roles: ['ADMIN', 'RECEPTIONIST', 'DOCTOR'] },
  { to: '/patients', label: 'Patients', icon: Users, roles: ['ADMIN', 'RECEPTIONIST', 'DOCTOR'] },
  { to: '/appointments', label: 'Rendez-vous', icon: CalendarDays, roles: ['ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'] },
  { to: '/prescriptions', label: 'Ordonnances', icon: ClipboardList, roles: ['ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'] },
  { to: '/my-record', label: 'Mon dossier', icon: FileHeart, roles: ['PATIENT'] },
  { to: '/medications', label: 'Médicaments', icon: Pill, roles: ['ADMIN'] },
  { to: '/users', label: 'Utilisateurs', icon: ShieldCheck, roles: ['ADMIN'] },
  { to: '/audit', label: "Journal d'audit", icon: ScrollText, roles: ['ADMIN'] },
];

const initials = (name: string) =>
  name
    .replace(/^Dr\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

export function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <span className="logo-mark">
        <span />
        <span />
      </span>
    </span>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <aside className="sidebar">
        <div className="brand">
          <Logo />
          <span className="brand-name">
            Medi<strong>Clinic</strong>
          </span>
        </div>
        <nav aria-label="Navigation principale">
          <ul>
            {NAV.filter((item) => item.roles.includes(user.role)).map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to}>
                  <Icon size={18} strokeWidth={2} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="user-card">
          <span className="avatar" aria-hidden="true">
            {initials(user.fullName)}
          </span>
          <span className="user-meta">
            <span className="user-name">{user.fullName}</span>
            <span className="user-role">{ROLE_LABELS[user.role]}</span>
          </span>
          <button type="button" className="icon-button" onClick={logout} aria-label="Se déconnecter" title="Se déconnecter">
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </aside>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
