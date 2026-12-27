// Garde de la suppression douce des étapes (docs/tech/assistant-agent.md §1.7, option A) : la dernière définition de
// chaque fonction SQL qui LIT public.steps (from / join) passe par public.live_steps(), sauf exception listée ici avec
// sa raison. Sans cette garde, une nouvelle version de publish_demo qui oublierait le filtre ferait réapparaître une
// étape supprimée dans une démo publiée.
// `node scripts/check-live-steps.mjs` : échoue en listant les fonctions fautives.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Lectures permises de public.steps, étape supprimée comprise. */
export const EXCEPTIONS = {
  'public.live_steps': 'la source du filtre',
  'public.soft_delete_steps': 'met à la corbeille',
  'public.restore_step': 'restaure depuis la corbeille',
  'private.apply_draft': 'revient à une version : reprend aussi ses étapes mises à la corbeille',
  'public.purge_deleted_steps': 'purge la corbeille',
  'public.inherit_from_step': 'déclencheur : hérite des champs d’une étape donnée',
  'public.quiz_questions_check_step': 'déclencheur : appartenance d’une question à son étape',
  'public.demo_versions_alt': 'contrôle d’une version publiée (instantané)',
  'public.demo_versions_check_capture': 'contrôle d’une version publiée (instantané)',
  'public.demo_versions_voice': 'contrôle d’une version publiée (instantané)',
  'private.manifest_data_outdated':
    'démo en ligne : origine d’une étape publiée, encore montrée même si le brouillon l’a mise à la corbeille',
  'private.manifest_videos_outdated': 'démo en ligne : même raison, pour l’origine d’une vidéo',
  'public.media_usage': 'médias encore utilisés par une étape restaurable : ne pas les dire libres',
  'public.media_file_demos': 'médias encore utilisés par une étape restaurable',
  'public.orphan_videos': 'vidéos d’une étape restaurable : pas orphelines avant la purge',
  'public.voice_orphans_scan':
    'audios d’une étape restaurable : pas orphelins avant la purge de la corbeille',
  'public.restore_original_sizes': 'maintenance des images, corbeille comprise',
  'public.ab_start': 'test A/B sur une étape choisie dans l’éditeur (déjà visible)',
  'public.live_demo': 'présence en direct, sans contenu',
  'private.live_space_at': 'présence en direct, sans contenu (live_space à heure donnée)',
  'public.digest_claim': 'résumé des commentaires : historique',
  'public.step_comments_context': 'commentaires : historique d’une étape',
  'public.workspace_leads_search': 'analytics : historique (lue par workspace_leads)',
  'public.workspace_sessions': 'analytics : historique',
  'public.workspace_onboarding': 'prise en main : existence d’au moins une étape',
  // AGENT-03 : corbeilles de l'assistant
  'public.trash_voice': 'garde la voix d’une étape non supprimée (filtre deleted_at écrit dans la requête)',
  'private.step_number':
    'numéro d’une étape parmi les non supprimées (filtre deleted_at écrit dans la requête)',
  'private.log_trashed_steps':
    'écrit la ligne d’historique d’une étape mise à la corbeille : la lit supprimée',
  'public.restore_steps': 'restaure un groupe depuis la corbeille',
  'private.log_old_trash': 'reprend dans l’Historique les étapes déjà à la corbeille',
  'public.restore_agent_action':
    'rétablit depuis la corbeille : voit les étapes supprimées pour les rendre ou refuser',
};

/** Dernière définition de chaque fonction : nom → { file, body }. */
export function latestFunctions(sqlFiles) {
  const latest = {};
  for (const [file, sql] of sqlFiles) {
    const re = /create\s+or\s+replace\s+function\s+([a-z_]+\.[a-z_0-9]+)\s*\(/gi;
    let m;
    while ((m = re.exec(sql))) {
      const rest = sql.slice(m.index);
      const tag = rest.match(/\$([a-z_]*)\$/i);
      if (!tag) continue;
      const start = tag.index + tag[0].length;
      const end = rest.indexOf(tag[0], start);
      latest[m[1].toLowerCase()] = { file, body: rest.slice(start, end) };
    }
  }
  return latest;
}

/** Fonctions qui lisent public.steps sans live_steps() et sans exception. */
export function offenders(latest, exceptions = EXCEPTIONS) {
  return Object.entries(latest)
    .filter(([name, { body }]) => /\b(from|join)\s+public\.steps\b(?!_)/i.test(body) && !exceptions[name])
    .map(([name, { file }]) => `${name} (${file})`);
}

export function migrations(base = root) {
  const dir = join(base, 'supabase/migrations');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')]);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = offenders(latestFunctions(migrations()));
  if (bad.length) {
    console.error(
      `Étapes supprimées : ces fonctions lisent public.steps sans public.live_steps() (ou ajoutez une exception motivée) :\n  ${bad.join('\n  ')}`,
    );
    process.exit(1);
  }
  console.log(
    'Étapes supprimées : toutes les lectures passent par live_steps() ou sont des exceptions motivées.',
  );
}
