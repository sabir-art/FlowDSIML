import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { assertBuildEnv } from '../../packages/core/src/buildEnv';
import { fontPreload } from '../../packages/core/src/fontPreload';
import { shareCard } from '../../packages/core/src/shareCard';
import { compactScripts, htmlStepFile } from './vite.scripts';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    // Adresse et clé publique Supabase : obligatoires au build, sans valeur par défaut dans le code
    {
      name: 'require-env',
      apply: 'build',
      configResolved: (c) => assertBuildEnv(c.env, ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']),
    },
    compactScripts(),
    htmlStepFile(),
    preact(),
    // P2 : police du texte (sous-ensemble latin) préchargée dès le HTML
    fontPreload('plus-jakarta-sans-latin-wght'),
    // Lien collé dans une messagerie : titre, phrase et image, sans marque
    shareCard(),
  ],
  build: {
    target: 'es2020',
    // P2 : une police reste un fichier à part (téléchargée seulement si la page a ces caractères), jamais en base64
    assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? false : undefined),
  },
  test: { environment: 'jsdom' },
});
