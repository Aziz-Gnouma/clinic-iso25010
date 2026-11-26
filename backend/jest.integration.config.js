/** Integration tests: real NestJS app + real PostgreSQL (database `mediclinic_test`). @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test/integration'],
  testMatch: ['**/*.int-spec.ts'],
  setupFiles: ['<rootDir>/test/integration/setup/env.ts'],
  globalSetup: '<rootDir>/test/integration/setup/global-setup.ts',
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/infrastructure/seed/**'],
  coverageDirectory: '<rootDir>/reports/coverage/integration',
  coverageReporters: ['text-summary', 'lcov', 'html', 'json-summary'],
  reporters: ['default', ['jest-junit', { outputDirectory: 'reports/junit', outputName: 'integration.xml' }]],
};
