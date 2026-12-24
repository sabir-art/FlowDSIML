-- r013, envoi rejouable des pages HTML (docs/tech/capture-en-direct.md §3) : html-ingest nomme le fichier d'après
-- l'étape à remplir. Tant que l'étape n'existe pas, un nouvel envoi remplace la page, donc aussi son rapport
-- d'analyse. Seul le rôle de service écrit dans cette table (RLS sans politique, aucun droit pour l'app).
grant update on public.html_page_security to service_role;
