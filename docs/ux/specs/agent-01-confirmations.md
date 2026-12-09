# AGENT-01 · Confirmations C, quiz, voix et thème (A3d, A4)

Maquette : `docs/ux/maquettes/refonte/agent-01-confirmations/confirmations.html`. Captures : `confirmations-clair.png`, `confirmations-sombre.png`. Données fictives.

Ce document complète AGENT-01 §1.1, §1.4, §2.2 et §2.7, sans rien en changer. La carte d'actions garde le dessin livré en A3a et A3b.

## 1. Fenêtres de confirmation (classe C)

Règles communes, déjà posées en §1.1 :
- toujours une fenêtre MODAL-01, en mode « Me demander » comme en mode « Appliquer » ;
- une fenêtre couvre une seule action, telle qu'affichée ;
- une phrase du chat ne remplace jamais le clic.

Dessin : 440 px de large ; tuile de 40 px avec l'icône de l'action ; titre en question ; corps aligné sur le titre ; pied avec « Annuler » puis le bouton principal, **nommé par l'action**.

| Action | Tuile | Titre | Corps | Bouton |
| --- | --- | --- | --- | --- |
| Supprimer des étapes | `trash-2`, danger | « Supprimer 3 étapes ? » | La liste des étapes (« Étape 4 · Paramètres »), puis « Vous pourrez les rétablir avec « Annuler » pendant 30 jours. » | « Supprimer 3 étapes », bouton danger |
| Supprimer une question ou un quiz | `trash-2`, danger | « Supprimer la question 3 ? » | « Les 12 participations au quiz déjà reçues sont gardées. » Le nombre (participations au quiz de la démo, toutes questions confondues) est toujours dit, même 0. | « Supprimer la question » |
| Supprimer des bulles | `trash-2`, danger | « Supprimer 2 bulles ? » | La liste (« Étape 1 · Bulle 2 »), puis « Vous pourrez les rétablir avec « Annuler ». » (une bulle : « la rétablir ») | « Supprimer 2 bulles » |
| Publier | — | **Pas de fenêtre propre à l'agent** (décision du 09/12, recette C2). L'agent ouvre directement le dialogue de publication de l'éditeur, qui fait office de confirmation C : « À compléter » (résultat de « Vérifier »), zones floutées, cases à cocher, mot de passe. Le résumé des différences avec la version en ligne y sera ajouté quand il existera (dette). | Celui du dialogue : « Publier en public », etc. |
| Dépublier | `rocket` | « Dépublier « Démo CRM » ? » | « Le lien affichera « Démo indisponible » jusqu’à la prochaine publication. » | « Dépublier » |
| Mot de passe | `lock` | « Protéger la démo par un mot de passe ? » | « L’accès passera à « Avec un mot de passe ». Tapez-le vous-même : l’assistant ne le voit pas et ne le garde pas. » Puis le champ (§2). | « Enregistrer le mot de passe » |
| Mode d'accès, lien, domaines | `lock` | « Passer l’accès à « Équipe seulement » ? », « Désactiver ce lien ? »… | Ce qui change pour les personnes qui ont déjà le lien. | Le verbe : « Changer l’accès », « Désactiver le lien », « Autoriser 2 domaines » |
| Voix off (quota en secondes) | `audio-lines` | « Générer la voix off de 5 étapes ? » | « Les scripts actuels des 5 étapes seront lus. », puis « L’ancien audio de 2 étapes reste récupérable avec « Annuler ». » (pas de choix de voix ni de vitesse : ces réglages n'existent pas) Ensuite l'encart du coût : « Environ 40 s de voix de synthèse » (estimée à environ 15 caractères par seconde de script), puis en atténué « Restant ce mois-ci : 12 min 30 s ». Le produit compte un **quota mensuel en secondes** par espace, pas des crédits (décision du 09/12, C4). | « Générer · environ 40 s » |
| Voix off, solde insuffisant | `audio-lines` | Le même titre | L'encart passe en danger (`circle-alert`) : « Environ 40 s nécessaires, 25 s restantes ce mois-ci. », puis « Le propriétaire de l’espace peut augmenter le quota. » | « Générer · environ 40 s », désactivé |

- **Annuler** ferme la fenêtre. La ligne de la carte devient « Annulée par vous », en gris. La note dit ce qui n'a pas eu lieu (« Rien n’a été publié. ») et la carte n'a pas de « Tout annuler ».
- **Échap** et la croix équivalent à Annuler. Le focus revient au champ du composeur.
- Le focus s'ouvre sur **Annuler**, et non sur le bouton principal. Seul le mot de passe fait exception : le focus va dans le champ.

## 2. Mot de passe tapé par la personne

- Le champ est le `PasswordInput` commun, **tel quel**, comme dans Partager › Accès (doc tech §1.4).
  - L'œil n'apparaît qu'après une frappe.
  - `autocomplete="new-password"`.
  - Libellé « Mot de passe ».
  - L'aide sous le champ dit « 8 caractères au moins. ». Le placeholder reprend la règle : « 8 caractères au moins ».
- Le bouton « Enregistrer le mot de passe » reste désactivé tant que la règle n'est pas remplie. Entrée enregistre quand il est actif.
- La valeur ne passe jamais par le modèle et n'apparaît ni dans la carte, ni dans le journal, ni dans l'Historique. La ligne de la carte dit seulement « Mot de passe enregistré · Accès ».
- Si la démo a déjà un mot de passe, le titre devient « Changer le mot de passe de la démo ? », avec « L’ancien mot de passe ne marchera plus. » Le bouton ne change pas.

## 3. Carte d'actions : nouveaux états

| État | Couleur du point | Texte | Ce que la ligne propose |
| --- | --- | --- | --- |
| À confirmer | attention | « À confirmer » | Pas de bouton : la fenêtre reste ouverte tant que la ligne est « À confirmer », et la fermer annule (décision du 09/12, recette C1). |
| En cours | info | « En cours » | Jauge de 4 px, puis « 2 sur 5 · environ 40 s ». « Arrêter » du composeur interrompt la suite ; ce qui est déjà généré reste. |
| Annulée par vous | atténuée | « Annulée par vous » | Une note seulement. |
| Échouée | danger | « Échouée » | La raison en clair, avec `circle-alert`, et « Rien n’a été décompté. » quand c'est le cas. |

« Tout annuler » n'apparaît dans le pied que si au moins une ligne est « Faite ».

**Libellé d'une ligne C** (décision du 09/12, recette C3) : il est à l'infinitif tant que la ligne est « À confirmer » (« Enregistrer le mot de passe », « Supprimer 2 étapes »), puis au participe une fois « Faite » (« Mot de passe enregistré », « 2 étapes supprimées »). En « Annulée par vous », il garde l'infinitif, barré léger.

Domaines autorisés, texte de la fenêtre : « Seules les personnes qui confirment une adresse e-mail de ces domaines pourront voir la démo. »

### 3.1 Quiz

- Question ajoutée ou modifiée : dans « Détails », l'intitulé en gras, puis les réponses en liste. La bonne réponse est marquée « Bonne réponse » en succès, et pas seulement par la couleur.
- Explication ou réponses modifiées : l'avant barré, puis l'après, comme pour les textes.
- Supprimer une question ou le quiz : fenêtre C (§1), la ligne reste « À confirmer » tant qu'elle est ouverte.

### 3.2 Voix off

- Script modifié (classe M) : l'avant barré, puis l'après.
- Génération (classe C) : ligne « En cours » avec la jauge. Une fois finie : « Faite », avec un lien « Écouter l’étape 1 » (`play`) qui lit l'extrait **dans le panneau**, sans ouvrir l'outil Voix off. La note dit la durée réellement générée : « 38 s de voix générées ». La voix est celle retenue pour l'espace dans l'outil Voix off.
- Échec : « Voix off non générée », la raison, et « Rien n’a été décompté. ».

### 3.3 Thème de la démo

- Couleur : pastille de 16 px et valeur hexadécimale, avant barré → après.
- Police : le nom de la police écrit dans cette police, avant → après.
- Arrondi des bulles : la valeur en px, dans un mini-aperçu de bulle qui a cet arrondi, avant → après (« 20 px → 8 px »). Il n'y a pas d'autre style de bulle.
- Voix off réglée (lecteur audio Bulle ou Orbe, sous-titres, affichage et place de l'orbe) : « Lecteur audio : Bulle → Orbe », en texte, avant barré → après.
- Le thème de l'espace et les autres démos restent hors de portée (X, §1.0).

## 4. Textes EN (britannique)

« Delete 3 steps? » · « You can restore them with “Undo” for 30 days. » · « Publish “Demo CRM”? » · « 2 items to check » · « People who have the link will see this version straight away. » · « Protect the demo with a password? » · « Access will change to “With a password”. Type it yourself: the assistant cannot see it and does not keep it. » · « Password » · « At least 8 characters. » · « Save password » · « Generate the voice-over for 5 steps? » · « About 40 s of synthetic voice » · « Left this month: 12 min 30 s » · « About 40 s needed, 25 s left this month. » · « The workspace owner can raise the quota. » · « Generate · about 40 s » · « 38 s of voice generated » · « To confirm » · « Confirm… » · « In progress » · « Cancelled by you » · « Nothing was published. » · « Failed » · « Nothing was counted. » · « Listen to step 1 » · « Correct answer »
