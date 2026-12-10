import { defineConfig } from 'oxlint';

export const categories = {
  correctness: 'error',
  suspicious: 'error',
  style: 'off',
  pedantic: 'off',
  nursery: 'off',
  restriction: 'off',
} as const;

export const ignorePatterns = [
  '**/dist/**',
  '**/.next/**',
  '**/out/**',
  '**/build/**',
  '**/coverage/**',
  '**/.turbo/**',
  '**/playwright-report/**',
  '**/test-results/**',
  '**/next-env.d.ts',
];

export default defineConfig({
  categories,
  ignorePatterns,
  plugins: ['eslint', 'typescript', 'oxc'],
  env: {
    node: true,
  },
  rules: {
    'typescript/no-explicit-any': 'off',
    'typescript/no-floating-promises': 'error',
    'typescript/no-extraneous-class': [
      'error',
      { allowWithDecorator: true, allowEmpty: true, allowConstructorOnly: true },
    ],
    // Record models merge a class with an interface so fields are listed once.
    'typescript/no-unsafe-declaration-merging': 'off',
    'no-console': 'off',
  },
  overrides: [
    {
      files: ['**/*.test.ts'],
      plugins: ['eslint', 'typescript', 'oxc', 'vitest'],
    },
  ],
});
