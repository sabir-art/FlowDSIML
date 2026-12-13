# AGENT-03 : rétablir pendant 30 jours ce que l'assistant a supprimé

13/12/2026 · UX · demandé par le chef. Source : `docs/tech/dettes.md`, ligne du 10/12 « Rétablir après la session », option b.

## Le problème

- « Annuler » (sur la carte, « Tout annuler », Ctrl + Z) ne marche que tant que la conversation est ouverte.
- Une fois le panneau fermé :
  - une **voix off** ou un **quiz** supprimés par l'assistant sont perdus ;
  - les **étapes** ont bien une suppression douce de 30 jours côté serveur (`restore_step`), mais aucun écran ne permet de les rétablir après la session.

## La décision

1. **Un seul endroit pour tout rétablir : l'Historique de la démo.** Il existe déjà, il garde chaque action de l'assistant au-delà de la session, et il nomme déjà « Étapes supprimées », « Questions supprimées », « Voix off supprimée », « Quiz supprimé ». On y ajoute « Rétablir » sur ces lignes.
2. **Un rappel dans l'outil, quand il est vide** : Voix off et Quiz. C'est là que la personne remarque le manque. Les étapes n'en ont pas : une étape supprimée n'a plus d'outil où s'afficher.
3. **Pas de toast nouveau.** Le toast arrive au moment de la suppression, quand « Annuler » suffit encore. Il n'aide pas trois jours plus tard.
4. **Les fenêtres de confirmation disent à nouveau « pendant 30 jours »**, et disent où.

Données côté serveur, comme le propose le dev :
- **quiz et questions** : suppression douce (`deleted_at`), purge après 30 jours, avec migration et pgTAP ;
- **voix off** : l'ancien audio est gardé 30 jours (il l'est déjà par `voice_orphans_scan`) et reste relié à l'étape et à l'entrée d'historique ;
- **étapes** : `restore_step`, qui existe déjà.

## 1. Historique : le bouton « Rétablir »

Lignes concernées : `delete_steps`, `delete_questions`, `delete_quiz`, `delete_voice`, et la voix remplacée par `generate_voice` (l'ancien audio).

| Élément | Contenu |
|---|---|
| Bouton | « Rétablir », secondaire, petit, à côté de « Voir ». Nom accessible : « Rétablir : Voix off supprimée, étape 3 » |
| Délai | Sous la ligne, en atténué : « Rétablissable jusqu’au 12 janvier 2027 » (date longue, avec « 1er » si besoin) |
| Après | Le bouton disparaît et la ligne affiche « Rétablie par vous le 14 décembre ». Toast : « Voix off rétablie. », avec le lien « Aller à l’étape 3 » |
| Délai passé | Plus de bouton, ligne en atténué : « Supprimé définitivement » |
| Droits | Les personnes qui peuvent modifier la démo. Les lecteurs voient l'historique, sans bouton |

**Ce que fait « Rétablir »**

- **Étapes** :
  - elles reviennent à leur position d'origine, ou à la fin si la démo a beaucoup changé ;
  - si la démo est publiée, elles reviennent dans le **brouillon**, et la fenêtre de publication les compte (« 2 étapes ajoutées ») ;
  - toast : « 2 étapes rétablies. »
- **Questions et quiz** :
  - si le quiz existe encore, les questions reviennent à leur place, ou à la fin ;
  - si un nouveau quiz a été créé depuis, elles sont ajoutées **à la fin** de ce quiz, sans rien remplacer ;
  - toast : « 3 questions rétablies. » ou « Quiz rétabli. »
- **Voix off** :
  - si l'étape n'a pas de voix off, l'ancien audio revient tout de suite, avec son script et ses réglages ;
  - si l'étape a reçu **une nouvelle voix** depuis, on demande confirmation (fenêtre MODAL-01, ton neutre, pas danger) :
    - titre « Remplacer la voix off actuelle ? » ;
    - corps « La voix off actuelle de l’étape 3 sera remplacée par l’ancienne. Vous pourrez la rétablir à son tour pendant 30 jours. » ;
    - boutons « Annuler » (focus) et « Rétablir l’ancienne voix » ;
    - la voix remplacée entre à son tour dans l'Historique, rétablissable.
- **Cas impossibles** : le bouton est en `aria-disabled`, avec la raison en infobulle et dans `aria-describedby` :
  - l'étape de la voix off ou des questions est elle-même supprimée : « L’étape a été supprimée : rétablissez-la d’abord. » ;
  - quota de stockage plein, si le rétablissement en ajoute : texte `usage.effect.storage` existant ;
  - **fichier audio introuvable** (purgé ou perdu, le serveur répond `VOICE_FILE_MISSING` et ne pose aucune voix vide) : « L’audio de cette voix off n’existe plus : elle ne peut pas être rétablie. » (`history.voiceFileMissing`, complément du 13/12) :
    - si le serveur le sait à l'affichage, le bouton est désactivé d'emblée, avec cette raison ;
    - si on ne le découvre qu'au clic, un toast d'erreur affiche la même phrase, puis le bouton passe en désactivé avec cette raison. Rien d'autre ne change dans la démo.

## 2. Rappel dans l'outil

**Voix off**, sur une étape sans voix dont un audio a été supprimé il y a moins de 30 jours :
- en haut de l'outil, une ligne d'information : « La voix off de cette étape a été supprimée le 12 décembre. » ;
- puis le bouton lien « Rétablir », qui fait la même chose que dans l'Historique.

**Quiz**, dans l'état vide de l'outil, si un quiz a été supprimé il y a moins de 30 jours :
- « Le quiz de cette démo a été supprimé le 12 décembre. » ;
- puis « Rétablir le quiz », secondaire, à côté de l'action principale existante « Créer un quiz ».

Ces deux rappels disparaissent après le rétablissement, ou à la fin des 30 jours. **Ils ne s'affichent pas quand il n'y a rien à rétablir**, par exemple si l'audio est introuvable (`VOICE_FILE_MISSING`) : on ne propose pas un bouton toujours désactivé dans l'outil. L'explication reste dans l'Historique.

## 3. Fenêtres de confirmation (AGENT-01 §1)

Ces phrases remplacent « tant que cette conversation est ouverte » :

| Fenêtre | Phrase |
|---|---|
| Supprimer des étapes | « Vous pourrez les rétablir pendant 30 jours, depuis l’Historique. » |
| Supprimer des questions | « Vous pourrez les rétablir pendant 30 jours, depuis l’Historique. » |
| Supprimer le quiz | « Sa seule question sera supprimée. » / « Ses 4 questions seront supprimées. » (inchangé), puis « Vous pourrez le rétablir pendant 30 jours, depuis l’Historique ou l’outil Quiz. » |
| Supprimer la voix off | « Vous pourrez la rétablir pendant 30 jours, depuis l’Historique ou l’outil Voix off. » La mention « sans nouveau décompte » reste |
| Remplacer la voix off (`generate_voice`) | « L’ancienne voix reste rétablissable pendant 30 jours. » |

Sur la carte d'actions, la note après une suppression : « Rétablissable pendant 30 jours, depuis l’Historique. »

## 4. Textes (FR)

| Clé (proposée) | Texte |
|---|---|
| `history.restore` | Rétablir |
| `history.restoreLabel` | Rétablir : {{what}} |
| `history.restoreUntil` | Rétablissable jusqu’au {{date}} |
| `history.restoredOn` | Rétablie par vous le {{date}} (`_m` : Rétabli, `_pl` : Rétablies) |
| `history.purged` | Supprimé définitivement |
| `history.restoreBlockedStep` | L’étape a été supprimée : rétablissez-la d’abord. |
| `history.voiceFileMissing` | L’audio de cette voix off n’existe plus : elle ne peut pas être rétablie. |
| `history.restored.steps_one` / `_other` | 1 étape rétablie. / {{count}} étapes rétablies. |
| `history.restored.questions_one` / `_other` | 1 question rétablie. / {{count}} questions rétablies. |
| `history.restored.quiz` | Quiz rétabli. |
| `history.restored.voice` | Voix off rétablie. |
| `history.goToStep` | Aller à l’étape {{n}} (existant : `history.goTo`) |
| `voice.deletedNotice` | La voix off de cette étape a été supprimée le {{date}}. |
| `quiz.deletedNotice` | Le quiz de cette démo a été supprimé le {{date}}. |
| `quiz.restore` | Rétablir le quiz |
| `history.replaceVoice.title` | Remplacer la voix off actuelle ? |
| `history.replaceVoice.body` | La voix off actuelle de l’étape {{n}} sera remplacée par l’ancienne. Vous pourrez la rétablir à son tour pendant 30 jours. |
| `history.replaceVoice.confirm` | Rétablir l’ancienne voix |

## 5. Recette

1. **Étapes** : l'assistant supprime 2 étapes, on ferme le panneau puis on rouvre la démo. Dans l'Historique, « Rétablir » les remet à leur place. Si la démo est publiée : brouillon, et « 2 étapes ajoutées » à la publication.
2. **Quiz** :
   - supprimé, puis rétabli depuis l'Historique, puis depuis l'outil Quiz vide ;
   - avec un nouveau quiz créé entre-temps : les questions sont ajoutées à la fin, sans rien remplacer.
3. **Voix off** :
   - supprimée, puis rétablie depuis l'outil Voix off ;
   - régénérée, puis l'ancienne rétablie : fenêtre « Remplacer la voix off actuelle ? », et la voix remplacée entre dans l'Historique.
4. **Voix off d'une étape supprimée** : bouton désactivé, avec la raison.
5. **Au-delà de 30 jours** (date simulée) : plus de bouton, « Supprimé définitivement », plus de rappel dans les outils.
6. **Lecteur** : l'Historique est visible, sans « Rétablir ».
7. **Fenêtres de confirmation** : la phrase « pendant 30 jours, depuis l’Historique » s'affiche dans les 5 cas du §3.
8. axe vert sur l'Historique, la fenêtre « Remplacer la voix off actuelle ? » et les deux rappels, en clair et en sombre.

## 6. Hors périmètre, à trancher plus tard

- Les suppressions faites **à la main** dans l'éditeur, sans l'assistant, n'apparaissent pas dans l'Historique : il ne liste que l'assistant.
  - Les étapes ont la même suppression douce, mais aucun écran ne permet de les rétablir après la session.
  - Si le chef le souhaite : une « Corbeille de la démo », qui reprendrait les règles du §1 pour toutes les suppressions. C'est un lot à part.

## 7. Complément du 13/12 : les bulles (repères)

Les bulles supprimées par l'assistant (`delete_hotspots`) vont, elles aussi, à la corbeille pendant 30 jours et se rétablissent depuis l'Historique. Les règles du §1 s'appliquent, avec les précisions ci-dessous. L'anglais est **provisoire** (D5 : outil 100 % français), sur le même modèle que §1 bis d'AGENT-01.

**Ce que fait « Rétablir »**
- Les bulles reviennent sur leur étape, à leur place et avec leur ordre dans l'étape.
- Leurs liens vers d'autres étapes reviennent aussi, s'ils mènent à une étape qui existe encore. Sinon, la bulle revient **sans lien**, et le toast le dit.
- Il n'y a pas de rappel dans un outil (pas d'équivalent du §2) : le panneau Bulle n'a pas d'état vide propre.

**Textes**

| Clé | FR | EN (provisoire) |
|---|---|---|
| `agent.confirm.delete_hotspots.body_one` | Vous pourrez la rétablir pendant 30 jours, depuis l’Historique. | You can restore it for 30 days from the History. |
| `agent.confirm.delete_hotspots.body_other` | Vous pourrez les rétablir pendant 30 jours, depuis l’Historique. | You can restore them for 30 days from the History. |
| Ligne d'Historique (`agent.history.delete_hotspots_one` / `_other`, existantes) | Bulle supprimée / Bulles supprimées, puis la ligne « Étape 3 » comme pour la voix off | Bubble deleted / Bubbles deleted |
| `history.restoreLabel` (existante), nom accessible | Rétablir : Bulles supprimées, étape 3 | Restore: Bubbles deleted, step 3 |
| `history.restoredOn` (existante) | Rétablie par vous le … / Rétablies par vous le … | Restored by you on … |
| `history.restored.hotspots_one` | 1 bulle rétablie. | 1 bubble restored. |
| `history.restored.hotspots_other` | {{count}} bulles rétablies. | {{count}} bubbles restored. |
| `history.restored.hotspotsUnlinked` (ajoutée au toast) | Une bulle reliée à une étape supprimée revient sans lien. / `_other` : {{count}} bulles reliées à une étape supprimée reviennent sans lien. | A bubble linked to a deleted step comes back without its link. / {{count}} bubbles linked to a deleted step come back without their link. |
| Lien du toast (`history.goTo`, existant) | Aller à l’étape 3 | Go to step 3 |

**Refus**
- **Étape de la bulle supprimée** : on reprend le texte existant `history.restoreBlockedStep`, « L’étape a été supprimée : rétablissez-la d’abord. » (EN : “The step was deleted: restore it first.”). Pas de nouveau texte : la règle est la même que pour la voix off et les questions.
- **Bulles déjà en place** (rétablies par « Annuler » pendant la session) : « Déjà en place. » (`history.alreadyBack`, recette 3bd578d1).

**Recette**
1. L'assistant supprime 2 bulles de l'étape 3, on ferme puis on rouvre la démo. « Rétablir » les remet à leur place, et le toast dit « 2 bulles rétablies. » avec « Aller à l’étape 3 ».
2. Une bulle reliée à l'étape 5 alors que l'étape 5 a été supprimée : elle revient sans lien, et le toast ajoute la phrase « … revient sans lien ».
3. L'étape 3 est supprimée : le bouton est désactivé, avec la raison.
4. La fenêtre de `delete_hotspots` affiche « pendant 30 jours, depuis l’Historique ». La note de la carte est celle du §3.
