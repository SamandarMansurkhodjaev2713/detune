import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'node_modules', '.work', 'art', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...ts.configs.strict,
  {
    files: ['scripts/**'],
    languageOptions: {
      globals: { console: 'readonly', Sound: 'readonly', process: 'readonly', Buffer: 'readonly' },
    },
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
);
