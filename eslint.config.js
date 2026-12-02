import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.output/**',
      '**/.wxt/**',
      '**/node_modules/**',
      'supabase/functions/**',
      'packages/supabase-types/src/database.ts',
      // Orbe v4 : moteur repris tel quel de la maquette (docs/ux/orbe-v4), comparable ligne à ligne
      'packages/orb/src/engine.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node, chrome: 'readonly' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Audit 2.3 : le code partagé de l'app ne dépend pas des écrans. Ce qui sert à plusieurs écrans vit dans
    // components/, lib/ ou help/ ; ce qui dépend d'un écran vit avec lui (pages/, assistant/).
    files: ['apps/web/src/components/**', 'apps/web/src/lib/**', 'apps/web/src/help/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/pages/**', '**/pages'],
              message:
                'components/, lib/ et help/ n’importent pas pages/ : déplacez ce qui est partagé dans lib/ ou components/.',
            },
          ],
        },
      ],
    },
  },
);
