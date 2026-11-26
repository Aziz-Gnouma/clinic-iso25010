/* Loaded before every integration test file: points the app at the dedicated test database. */
const base = process.env.TEST_DATABASE_BASE ?? 'postgresql://mediclinic:mediclinic_dev_pwd@localhost:5433';
process.env.DATABASE_URL = `${base}/mediclinic_test?schema=public`;
process.env.JWT_SECRET = 'integration_test_secret_0123456789_abcdefghij';
process.env.JWT_TTL = '15m';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.API_RATE_LIMIT = '100000';
