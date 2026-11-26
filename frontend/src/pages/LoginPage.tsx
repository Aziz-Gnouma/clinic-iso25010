import { CalendarCheck2, LockKeyhole, ShieldCheck, Stethoscope } from 'lucide-react';
import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAction } from '../api/useApi';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Layout';
import { Alert, Field } from '../components/ui';

// three.js is only downloaded on the login screen.
const Scene3D = lazy(() => import('../components/Scene3D'));

const HIGHLIGHTS = [
  { icon: CalendarCheck2, text: 'Agenda sans double réservation, garanti par la base de données' },
  { icon: Stethoscope, text: 'Dossier médical et ordonnances signées, réservés au médecin traitant' },
  { icon: ShieldCheck, text: 'Chaque action sensible tracée dans un journal inaltérable' },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { pending, error, run } = useAction();

  if (user) return <Navigate to="/" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => login(email, password));
  };

  return (
    <main id="main" className="login-page">
      <section className="login-hero" aria-labelledby="hero-title">
        <div className="hero-glow" aria-hidden="true" />
        <Suspense fallback={null}>
          <Scene3D />
        </Suspense>
        <div className="hero-copy">
          <p className="eyebrow">Clinique connectée</p>
          <h2 id="hero-title">
            Le parcours patient,
            <br />
            <span className="gradient-text">de l’accueil à l’ordonnance.</span>
          </h2>
          <ul className="hero-points">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <span className="hero-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="login-panel">
        <form className="login-card glass" onSubmit={submit} aria-labelledby="login-title">
          <div className="login-brand">
            <Logo />
            <h1 id="login-title">MediClinic</h1>
          </div>
          <p className="muted">Connectez-vous à votre espace sécurisé.</p>
          <Alert message={error} />
          <Field label="Adresse e-mail" id="email">
            <input id="email" type="email" autoComplete="username" required placeholder="nom@mediclinic.tn" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Mot de passe" id="password">
            <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <button type="submit" className="primary block" disabled={pending}>
            {pending ? 'Connexion…' : 'Se connecter'}
          </button>
          <p className="secure-note">
            <LockKeyhole size={14} aria-hidden="true" /> Session chiffrée · verrouillage après 5 échecs
          </p>
        </form>
      </section>
    </main>
  );
}
