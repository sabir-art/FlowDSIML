# Recette réelle : déclencheurs de Mouvement de l'orbe v4, 8d4978b

**Référence** : `plan-de-recette.md` (16 points ; les points 8 et 9 de la voix off sont retirés à la demande du chef) et `docs/ux/propositions/orbe-v4-integration/mouvement/proposition.md`.

**Banc** :
- `claude/dev-mvp` à 8d4978b (commits 5f223be et 8d4978b) ;
- app et lecteur lancés comme en CI ; faux backend et données fictives ;
- Chromium en clair et en sombre (1280 × 800 pour le lecteur, 1440 × 900 pour l'éditeur).

**Mesure** :
- un `MutationObserver` sur `data-state` relève chaque état avec son instant ;
- l'état de la voix (`audio.paused`) et celui de l'enregistrement (« Enregistrement… », puis « Enregistré ») sont relevés au même instant ;
- la sonde du moteur (`probe()`) mesure le déplacement.

**Tests** : e2e `orbe-lecteur` **29/29** et `orbe-assistant-voix` **15/15**, plus mes sondes, indépendantes de l'e2e.

## Verdict : VERT

| # | Point | Verdict | Mesure (clair ; le sombre donne les mêmes suites, à ±20 ms) |
| --- | --- | --- | --- |
| 1 | Lecteur : étape suivante | **VERT** | Flèche, vers une étape à voix automatique : Parole 1,52 s → **Mouvement 0,91 s** → Parole. Bouton « Étape suivante », vers une étape sans voix automatique : Parole 1,79 s → **Mouvement 0,91 s** → Arrêt. La voix de l'étape quittée est coupée : 150 ms après le clic, la seule voix qui joue est celle de l'étape nouvelle (position 0,15 s). |
| 2 | Lecteur : étape précédente | **VERT** | Arrêt → **Mouvement 0,90 s** → Parole. |
| 3 | Lecteur : page du Sandbox | **VERT** | Lien relié (Accueil → Agenda) : Arrêt → **Mouvement 0,90 s** → Arrêt. Lien non relié : aucun Mouvement ; le message existant « Aucun lien à cet endroit » s'affiche. |
| 4 | Pas de Mouvement sans changement d'écran | **VERT** | Pause, reprise, sous-titres (C), survol et focus de l'orbe : Pause → Parole, jamais Mouvement. Rien non plus au premier affichage. |
| 5 | Glissement et écart automatique | **VERT** (e2e) | Inchangés : e2e `orbe-lecteur`, sections 7 et 8. |
| 6 | Assistant : Appliquer | **VERT** | Arrêt → **Mouvement 0,66 s** → Arrêt. Mouvement commence avec « Enregistrement… » et s'arrête juste après « Enregistré » (0,62 s plus tard). Le texte est bien enregistré. « Ignorer » ne déclenche rien. |
| 7 | Assistant : pas de confusion | **VERT** | Conversation : Réception 0,39 s → Réflexion 0,84 s → Parole 1,19 s → Arrêt. Jamais Mouvement. (Recherche n'est pas signalée par le faux backend.) |
| 8–9 | Voix off | retirés | Pas de « Générer toute la démo » dans le produit. |
| 10 | Durée | **VERT** | Toutes les mesures sont dans la borne de 0,6 à 4 s : 900 à 911 ms dans le lecteur, 660 ms dans l'assistant, 2,58 s pour la rafale du point 14. |
| 11 | Retour à l'état suivant | **VERT** | Jamais Mouvement deux fois de suite. Retour à l'état d'avant, ou à Parole si la voix de l'étape démarre seule. |
| 12 | Mouvement réduit | **VERT** | Lecteur : `data-state` passe bien à Mouvement, mais le déplacement mesuré par la sonde est de 0 à chaque relevé. Assistant : Mouvement de 0,63 s, puis Arrêt. |
| 13 | Sans WebGL | **VERT** | Globe CSS (`gl: off`) : la suite Arrêt → Mouvement → Arrêt s'affiche, sans aucune erreur. |
| 14 | Performance | **VERT** | 5 changements d'étape en 2 s donnent **un seul** Mouvement, prolongé (2,58 s), puis Arrêt. Pas d'empilement, un seul canvas. |
| 15 | Accessibilité | **VERT** | Mouvement n'est pas annoncé. Le nom du bouton suit la voix (« Écouter la voix off » une fois l'étape changée), et jamais « Mouvement ». Le focus reste sur l'orbe. L'orbe de l'assistant reste décoratif (`aria-hidden`). |
| 16 | Non-régression | **VERT** | Les deux e2e de l'orbe passent : 29 et 15. |

## Remarques pour le jugement du client (non bloquantes)

1. **Assistant : Mouvement court et petit** : 0,66 s sur l'orbe de 28 px de l'en-tête. Le client peut ne pas le remarquer. Si c'est le cas, le minimum de l'assistant pourrait passer à 1 s ; c'est un réglage.
2. **Étape à voix automatique** : la voix commence pendant les 0,9 s de Mouvement, et l'orbe montre Mouvement avant de passer à Parole. Ce choix est cohérent avec la proposition (le changement d'écran d'abord), mais il est à confirmer à l'écoute.
3. **Pastille d'icône pendant Mouvement** : c'est l'icône `move` (flèches en croix), celle du glissement. Après un changement d'étape, elle peut se lire comme « déplacez-moi ». À juger par le client ; une option serait de garder l'icône de la voix pendant un Mouvement de changement d'écran.

## Vidéos pour le client (réelles, en clair, avec un zoom sur l'orbe)

- `videos/lecteur-etape-suivante.mp4` : voix lancée, deux fois Suivant, puis Précédent.
- `videos/lecteur-page-sandbox.mp4` : lien Accueil → Agenda, puis retour.
- `videos/assistant-appliquer.mp4` : question, proposition, Appliquer.

L'état de l'orbe est écrit dans une bulle de banc ajoutée pour la vidéo ; elle n'existe pas dans le produit.

Capture : `captures/lecteur-mouvement-milieu.png` (au milieu d'un Mouvement, zoom ×2,5).

Demandes concernées : orbe v4, déclencheurs de Mouvement (changement d'écran dans le lecteur, Sandbox, Appliquer dans l'assistant, mouvement réduit, sans WebGL, performance, accessibilité) et vidéos pour le client ; voix off retirée du plan.
