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
    // The shop's effects set state while they read localStorage, price the cart,
    // load the catalog, look up a customer, and quote an order. Rewriting them
    // would change that timing. See the unit 13 open question.
    'react/set-state-in-effect': 'off',
  },
});
