-- AGENT-01 §4.1 (c) « Joindre un fichier » (docs/ux/specs/agent-01-fichier-joint.md §4.1) : réglage d'espace
-- « Fichiers joints à l'Assistant », décision du chef du 16/12 : présent dès la première version, activé par défaut,
-- modifiable par un administrateur de l'espace.
--  * C'est une fonction IA de plus, « agentFiles », dans la liste de ai_features() : elle est cochée par défaut
--    (ai_config coche tout sauf voix et sous-titres), écrite par set_ai_settings (admin seulement, clés vérifiées sur
--    cette liste) et lue par ai_status (membres). Aucune table ni colonne nouvelle.
--  * Coupée, ou IA de l'espace coupée : l'interface grise « Joindre un fichier » et la tâche agent refuse tout fichier.
-- Idempotente : create or replace seulement.
create or replace function public.ai_features()
returns text[] language sql immutable set search_path = '' as $$
  select array['write', 'translate', 'suggest', 'generate', 'dataset', 'chart', 'assistant', 'voice', 'captions', 'agent',
               'agentFiles'];
$$;
