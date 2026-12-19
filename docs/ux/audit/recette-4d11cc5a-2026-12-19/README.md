# Recette claude/dev-mvp e359146e..4d11cc5a (constats r109 et reprise r098) · 19/12

J'ai lancé en local, en clair et en sombre :
- `extension`, `centre-guide`, `etapes-menu`, `center`, `aide`, `voix-off`, `dashboard` : 0 échec ;
- `assistance-ia` : **1 échec** (voir plus bas) ;
- un script à moi qui compte les « Bientôt » sur 9 écrans : **0 partout**.

La CI était en cours pendant la recette.

**À savoir pour l'intégration.** `claude/dev-mvp` n'est pas rebasée sur `main` (c8f1a8df), qui contient déjà les lots de l'extension. Un diff à deux points depuis main fait donc croire que des e2e de l'extension disparaissent. Le diff à trois points ne touche pas l'extension. Il faut fusionner et vérifier la CI sur le résultat de la fusion.

| Constat | Verdict | Ce que j'ai vu |
| --- | --- | --- |
| r118 · bouton de langue du lecteur | **OK** | Il est caché, et les pages publiques restent en français même avec un navigateur en anglais (8e17815e). |
| r110 et r122 · page Extension | **OK** | « Installez l’extension », l'état réel « Pas encore installée sur ce navigateur », « Ce qu’elle fait » au présent, et sans lien configuré, « Votre administrateur vous donnera le lien d’installation. ». L'e2e couvre l'état installée (`_extension.png`). |
| r112 · « Publier le centre » grisé | **OK** | « Créez une formation pour publier » est écrit à gauche du bouton (`c-center.png`). |
| r114 · menu grisé | **OK** | « Copier le lien » et « Afficher sur la page publique » disent « Publiez la démo d’abord » sous leur libellé (`menu-carte.png`). |
| r115 · Médiathèque | **OK** | Les tuiles sont Image, Logo, Police, avec le texte accordé (`c-media.png`). |
| r111 · guide du Centre | **OK** | « Dans **Sections**, cochez-la et choisissez l’ordre. » |
| r117 · KPI de Démos et d'Analytics | **OK, vérifié en base** | Un test pgTAP prouve que Démos et Analytics lisent les mêmes chiffres. Sur le faux Supabase, ils diffèrent encore (120 contre 267 vues, `r117.png`), parce que le banc renvoie deux jeux fictifs. **P3 banc** : aligner les deux réponses du faux Supabase, pour que la recette visuelle ne trompe plus. |
| r113 et r127 · « Bientôt » | **OK** | Il n'y en a plus aucun : Archiver est caché en attendant r107, Intégrations ne garde que Webhooks, Clés d'API et Slack, l'accès du Centre a deux choix, et « Aperçu enrichi » n'est plus là (`_settings_integrations-sombre.png`). **P3** : en bas d'Intégrations, « Besoin d’une autre connexion ? Renseigner le lien du support » s'adresse à l'administrateur de la plateforme, pas au client. Si aucun lien de support n'est configuré, il ne faut rien afficher. S'il l'est, écrire « Besoin d’une autre connexion ? Écrivez-nous. » |
| r098 · reprise | **OK** | Le filet est au-dessus de Transcription, l'aide dit « Avec Camille », et le bouton dit « Générer une voix à partir de la transcription ». |

## Test à mettre à jour

`assistance-ia.e2e` échoue : `NOT OK - Images générées en Bientôt` (l. 117). Il attend encore une entrée « Bientôt », que r113 a retirée. L'interface est juste ; il faut mettre l'attente à jour (0 entrée `.is-soon`). Je ne sais pas si une part de la CI le lance sous ce nom. Si oui, elle sera rouge.

## Suite · f4b46fa3 (r116) et 62a7d75d

- **r116 : OK.** À 390 px, « 2/6 » reste visible à côté de l'anneau. Le bouton fait 40 px de haut, avec une cible de 44 px (`r116-390.png`). **L'écart du dev est validé** : le nom accessible est « Prise en main 2/6, 2 étapes sur 6 ». Il contient le texte visible, comme le demande WCAG 2.5.3 (axe le vérifie), et la seconde partie le dit en mots.
- **Le test `assistance-ia` est mis à jour** : il attend 0 entrée « Bientôt » (62a7d75d). Je l'ai relancé : **44 ok**. La reprise n° 1 est levée.
