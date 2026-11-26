import type { Session } from './types';

const SESSION_KEY = 'mediclinic.session';
export const SESSION_EXPIRED_EVENT = 'mediclinic:session-expired';

/**
 * Session lives in sessionStorage (cleared when the tab closes). XSS exposure is mitigated
 * by a strict Content-Security-Policy (script-src 'self') served by nginx and by React escaping.
 */
export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null): void {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}

/** User-facing messages for the documented business rules (BR-xx). */
const RULE_MESSAGES: Record<string, string> = {
  'BR-01': 'Le médecin a déjà un rendez-vous sur ce créneau.',
  'BR-02': 'Le patient a déjà un rendez-vous sur ce créneau.',
  'BR-03': 'Créneau invalide : futur, du lundi au samedi 08:00–18:00, par pas de 15 minutes.',
  'BR-04': "Un patient ne peut annuler qu'au moins 24 h avant le rendez-vous.",
  'BR-05': "Une ordonnance nécessite un rendez-vous terminé, par le médecin de ce rendez-vous.",
  'BR-06': 'Ordonnance non modifiable ou invalide (brouillon uniquement, 1 à 10 lignes, sans doublon).',
  'BR-07': 'Un patient avec ce CIN ou cet e-mail existe déjà.',
  'BR-08': 'Le patient a déjà 3 rendez-vous à venir.',
  'BR-09': "L'absence ne peut être déclarée qu'après la fin du créneau.",
  'BR-10': 'Les notes sont réservées au médecin du rendez-vous, après l’arrivée du patient.',
  STATE_TRANSITION: "Cette action n'est pas possible dans l'état actuel.",
  FORBIDDEN: "Vous n'avez pas les droits pour cette action.",
  IN_USE: 'Élément utilisé par d’autres données : suppression impossible.',
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, query?: Query): string {
  const params = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return `/api${path}${qs ? `?${qs}` : ''}`;
}

async function toError(res: Response): Promise<ApiError> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string | string[] };
  const raw = Array.isArray(data.message) ? data.message.join(', ') : (data.message ?? res.statusText);
  const friendly = data.error ? RULE_MESSAGES[data.error] : undefined;
  return new ApiError(res.status, data.error, friendly ? `${friendly} (${data.error})` : raw);
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; query?: Query } = {}): Promise<T> {
  const session = loadSession();
  const res = await fetch(buildUrl(path, options.query), {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (res.status === 401 && session) {
    saveSession(null);
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
