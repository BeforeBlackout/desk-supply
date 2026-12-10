import { defineConfig } from 'oxlint';
import rootConfig, { categories, ignorePatterns } from '../../oxlint.config.ts';

// Oxlint's jsx-a11y plugin defaults, minus anchor-ambiguous-text (off there too).
const jsxA11yRules = [
  'alt-text',
  'anchor-has-content',
  'anchor-is-valid',
  'aria-activedescendant-has-tabindex',
  'aria-props',
  'aria-proptypes',
  'aria-role',
  'aria-unsupported-elements',
  'autocomplete-valid',
  'click-events-have-key-events',
  'control-has-associated-label',
  'heading-has-content',
  'html-has-lang',
  'iframe-has-title',
  'img-redundant-alt',
  'interactive-supports-focus',
  'label-has-associated-control',
  'lang',
  'media-has-caption',
  'mouse-events-have-key-events',
  'no-access-key',
  'no-aria-hidden-on-focusable',
  'no-autofocus',
  'no-distracting-elements',
  'no-interactive-element-to-noninteractive-role',
  'no-noninteractive-element-interactions',
  'no-noninteractive-element-to-interactive-role',
  'no-noninteractive-tabindex',
  'no-redundant-roles',
  'no-static-element-interactions',
  'prefer-tag-over-role',
  'role-has-required-aria-props',
  'role-supports-aria-props',
  'scope',
  'tabindex-no-positive',
] as const;

export default defineConfig({
  extends: [rootConfig],
  plugins: ['react', 'nextjs', 'jsx-a11y'],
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
    'jsx-a11y': {
      components: {
        Link: 'a',
        Image: 'img',
      },
    },
  },
  rules: {
    'react/react-in-jsx-scope': 'off',
    ...Object.fromEntries(jsxA11yRules.map((name) => [`jsx-a11y/${name}`, 'error'])),
  },
});
