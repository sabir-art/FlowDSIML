# Recette AGENT-01 §4.1 (c), livraison 2/3 : envoi au serveur, masquage, bloc « données » (claude/dev-mvp a9532867)

Commits : 5abe79a7 (champ fichier en sr-only et nommé), d0a7ee30 (types), a9532867 (fonction `agent-file`, bloc « données », puces, journal). Référence : `specs/agent-01-fichier-joint.md`. Faux Supabase, fichiers fictifs, en clair et en sombre. La CI tournait encore au moment de la recette. Les tests Deno du serveur (`agent-file`, `attachments`) n'ont pas tourné ici : la CI les vérifie.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `assistant-fichiers-envoi.e2e` (livraison 2) | 17 ok | 17 ok |
| `assistant-fichiers.e2e` (livraison 1, non-régression) | 25 ok | 25 ok |

Capture `puces-masquees-refus.png` : dans l'ordre, puces prêtes, puces refusées, puce « · 2 masquées », puis la réponse en clair et en sombre.

## Arbitrage : « [email] » ou « [e-mail masqué] »

On garde **« [email] »**. C'est le jeton du masquage commun à toutes les fonctions IA (`ai/lib.ts › redact`), et les consignes du modèle le connaissent déjà (« garde-les tels quels, n'invente jamais de valeur »). Un libellé propre à l'Assistant créerait deux règles pour la même chose. Ces jetons restent internes : ils ne s'écrivent jamais dans la démo, et l'agent parle d'une donnée masquée en clair. La spec est alignée (`agent-01-fichier-joint.md` §3, AGENT-01 §2.5) : le dev n'a rien à changer.

## Verdict livraison 2 : OK

- Les fichiers partent à `agent-file` dès qu'ils sont joints : rien ne part à l'agent avant l'envoi du message.
- Le message part avec des blocs « file » (identifiants), sans le contenu. Le serveur les remplace par un bloc « données » à chaque tour.
- La puce dit « Prêt · 2 masquées » quand le serveur a masqué des données.
- Pendant la vérification, le message attend, puis part avec le fichier.
- Un refus du serveur fait passer la puce en « Refusé », avec le texte du §5. Envoyer reste possible : le message part sans ce fichier.
- Échec réseau : le texte du §5 s'affiche, puis « Réessayer » fait passer la puce en « Prêt ».
- La bulle du message montre les fichiers en puces non modifiables. Le journal affiche « Fichier lu : « contacts-relances.txt » », « Fichier lu : « offre.pdf » (3 pages) » et « Données personnelles masquées avant l'envoi (2) ». Axe ne signale aucune violation.
- Une consigne cachée dans un fichier est signalée et non suivie, et la tâche continue.
- Si le réglage est coupé entre-temps, la note « Les fichiers joints sont désactivés pour cet espace. » s'affiche.
- À la fermeture du panneau, les fichiers sont effacés, et le serveur les garde 24 h au plus.

## Restes de la livraison 1 : pas faits

- **P2, puce refusée** : la raison est toujours en rouge, sur 4 lignes dans 240 px. Il faut la couleur de texte et la puce sur toute la largeur du champ (spec §4.2).
- **P3, puces courtes** : elles s'empilent toujours (« notes-reunion.md » sous « capture.png »). Elles doivent se suivre sur une ligne tant qu'il y a la place. À cause des 240 px, « contacts-relances.txt » est aussi coupé en « contacts-r… » à côté de « · 2 masquées ».

Restent pour la livraison 3 : les PDF (texte extrait) et les images (floutage des données détectées, ré-encodage sans EXIF), la carte « [adresse retirée] » pour une adresse trouvée dans un fichier, et le CSV de 200 contacts (§6, cas 6, que l'e2e de cette livraison ne couvre pas encore explicitement).
