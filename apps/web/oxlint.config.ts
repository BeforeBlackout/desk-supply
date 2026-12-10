import { defineConfig } from 'oxlint';
import rootConfig, { categories, ignorePatterns } from '../../oxlint.config.ts';

export default defineConfig({
  extends: [rootConfig],
  plugins: ['react', 'nextjs'],
  categories,
  ignorePatterns,
  env: {
    browser: true,
  },
  settings: {
    next: {
      rootDir: 'apps/web',
    },
    react: {
      version: '19.3.1',
    },
  },
  rules: {
    'react/react-in-jsx-scope': 'off',
  },
});
