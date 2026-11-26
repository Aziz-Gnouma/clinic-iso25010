/** Unit tests: domain + use cases, no I/O. @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test/unit'],
  testMatch: ['**/*.spec.ts'],
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/application/**/*.ts', '!src/**/*.repository.ts'],
  coverageDirectory: '<rootDir>/reports/coverage/unit',
  coverageReporters: ['text-summary', 'lcov', 'html', 'json-summary'],
  reporters: ['default', ['jest-junit', { outputDirectory: 'reports/junit', outputName: 'unit.xml' }]],
  coverageThreshold: {
    './src/domain/': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/application/': { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
};
