import { defineConfig } from 'oxlint';
import rootConfig, { categories, ignorePatterns } from '../../oxlint.config.ts';

export default defineConfig({
  extends: [rootConfig],
  plugins: [],
  categories,
  ignorePatterns,
  env: {
    node: true,
  },
});
