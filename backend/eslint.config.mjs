// @ts-check
import security from 'eslint-plugin-security';
import tseslint from 'typescript-eslint';

const FRAMEWORKS = ['@nestjs/*', '@prisma/*', 'express', 'bcrypt*', 'jsonwebtoken', 'passport*'];
const OUTER_LAYERS = ['**/infrastructure/**', '**/presentation/**'];

export default tseslint.config(
  { ignores: ['dist/**', 'reports/**', 'node_modules/**', 'jest.config.js'] },
  ...tseslint.configs.recommended,

  // Maintainability (ISO 25010 §6.7): keep functions small and simple.
  {
    files: ['src/**/*.ts'],
    rules: {
      complexity: ['error', 8],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },

  // Controllers receive their use cases through DI constructors, which the framework calls (never humans):
  // one injected use case per operation keeps each use case single-purpose, at the cost of more constructor params.
  {
    files: ['src/presentation/**/*.controller.ts'],
    rules: { 'max-params': ['error', 7] },
  },

  // SAST: security-focused lint rules (OWASP) on all production code.
  {
    files: ['src/**/*.ts'],
    plugins: { security },
    rules: { ...security.configs.recommended.rules },
  },

  // Clean Architecture dependency rule: the domain depends on nothing.
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: FRAMEWORKS, message: 'Domain must stay framework-free.' },
            { group: ['**/application/**', ...OUTER_LAYERS], message: 'Domain must not depend on outer layers.' },
          ],
        },
      ],
    },
  },

  // The application layer may use the domain, never frameworks or adapters.
  {
    files: ['src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: FRAMEWORKS, message: 'Use cases must stay framework-free: depend on a port instead.' },
            { group: OUTER_LAYERS, message: 'Application must not depend on outer layers.' },
          ],
        },
      ],
    },
  },
);
