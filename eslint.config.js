import js from '@eslint/js';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/dist/**', '**/dev-dist/**', 'design/**', 'test-results/**', 'playwright-report/**', '.data/**'] },
  js.configs.recommended,
  ts.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { files: ['apps/web/src/**'], ...hooks.configs.flat['recommended-latest'] },
  { files: ['scripts/*.mjs'], rules: { '@typescript-eslint/no-unused-vars': 'off', 'no-unused-vars': 'off' } },
);
