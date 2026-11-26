type Env = Record<string, unknown>;

const DURATION = /^\d+[smhd]$/;

type EnvKey = 'DATABASE_URL' | 'JWT_SECRET' | 'JWT_TTL' | 'CORS_ORIGIN';

// SAST triage: `key` is a closed union of constant names, never user input -> not an injection sink.
// eslint-disable-next-line security/detect-object-injection
const text = (env: Env, key: EnvKey): string => { const v = env[key]; return typeof v === 'string' ? v : ''; };
const positiveInt = (value: unknown): boolean => Number.isInteger(Number(value)) && Number(value) >= 1;

/** Each rule returns an error message when the configuration is invalid. */
const RULES: ReadonlyArray<(env: Env) => string | null> = [
  (env) => (text(env, 'DATABASE_URL').startsWith('postgresql://') ? null : 'DATABASE_URL must be a postgresql:// URL'),
  (env) => (text(env, 'JWT_SECRET').length >= 32 ? null : 'JWT_SECRET must be at least 32 characters'),
  (env) => (DURATION.test(text(env, 'JWT_TTL') || '30m') ? null : 'JWT_TTL must look like 30m, 1h, ...'),
  (env) => (positiveInt(env.LOGIN_RATE_LIMIT ?? 20) ? null : 'LOGIN_RATE_LIMIT must be a positive integer'),
  (env) => (positiveInt(env.API_RATE_LIMIT ?? 3000) ? null : 'API_RATE_LIMIT must be a positive integer'),
];

/** Fail fast at startup on missing or weak configuration (Security + Reliability). */
export function validateEnv(env: Env): Env {
  const errors = RULES.map((rule) => rule(env)).filter((e): e is string => e !== null);
  if (errors.length > 0) throw new Error(`Invalid configuration:\n - ${errors.join('\n - ')}`);
  return {
    ...env,
    JWT_TTL: text(env, 'JWT_TTL') || '30m',
    LOGIN_RATE_LIMIT: Number(env.LOGIN_RATE_LIMIT ?? 20),
    API_RATE_LIMIT: Number(env.API_RATE_LIMIT ?? 3000),
    PORT: Number(env.PORT ?? 3000),
    CORS_ORIGIN: text(env, 'CORS_ORIGIN') || 'http://localhost:8080',
  };
}
