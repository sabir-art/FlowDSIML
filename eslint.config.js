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
    // Audit 4.2 : les scripts e2e (CommonJS, lancés par node) sont analysés avec les règles de base : variable
    // non définie, variable inutile, expression sans effet. Ce qui y est voulu est permis ici, pas ailleurs.
    files: ['apps/*/e2e/**/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off', // CommonJS : « require » est la façon d'importer
      'no-empty': ['error', { allowEmptyCatch: true }], // « catch {} » : une attente qui peut échouer sans gravité
      'no-irregular-whitespace': ['error', { skipRegExps: true }], // espaces insécables cherchées exprès dans les textes
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true, caughtErrors: 'none' },
      ],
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
