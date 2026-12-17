# AGENT-01 · Confirmations C, quiz, voix et thème (A3d, A4)

Mise à jour du 10/12 : suppression de la voix off et du quiz entier (§1), champs de `set_theme` (§3.4), `set_player_settings` (§3.5).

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
| Supprimer une question | `trash-2`, danger | « Supprimer la question 3 ? » | « Les 12 participations au quiz déjà reçues sont gardées. » Le nombre (participations au quiz de la démo, toutes questions confondues) est toujours dit, même 0. | « Supprimer la question » |
| Supprimer la voix off | `trash-2`, danger | « Supprimer la voix off de l’étape 3 ? » ou « … de 5 étapes ? » | « Les scripts sont gardés : seul l’audio est retiré. Sans audio, les sous-titres ne s’affichent plus. » Si plusieurs étapes, leur liste (« Étape 3 · Paramètres ») suit le titre. Puis « Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte, sans nouveau décompte. » Puis, en atténué : « Les secondes déjà utilisées ce mois-ci ne sont pas rendues. » | « Supprimer la voix off », bouton danger |
| Supprimer le quiz entier | `trash-2`, danger | « Supprimer le quiz ? » | « Ses 8 questions seront supprimées. » (1 : « Sa seule question sera supprimée. ») Puis le nombre de participations, **toujours dit** : « Les 12 participations déjà reçues sont gardées, avec les attestations déjà délivrées. » (1 : « La participation déjà reçue est gardée… » ; 0 : « Aucune participation n’a encore été reçue. »). Puis « Vous pourrez le rétablir avec « Annuler » tant que cette conversation est ouverte. » Si la démo est un module d'au moins une formation, ajouter un encart attention (`triangle-alert`) : « Cette démo est un module de 2 formations. Sans quiz, le module sera validé dès qu’un apprenant termine la démo, y compris pour ceux qui l’ont déjà terminée sans réussir le quiz. Le changement s’applique à la prochaine publication. » (règle de `learner_modules`, réponse du dev du 10/12 ; 1 formation : « un module d’une formation ») | « Supprimer le quiz », bouton danger |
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

**Voix off et quiz supprimés : récupérables pendant la conversation seulement** (décision du 10/12, après la remarque du dev). « Annuler » (carte, Ctrl + Z, « Tout annuler ») ne vit que le temps de la conversation, effacée à la fermeture ; seules les étapes ont une corbeille de 30 jours. La fenêtre le dit honnêtement. Annuler remet l'audio, avec l'affichage des sous-titres, sans rien décompter. Le script n'est jamais supprimé par cette action ; le vider est une modification de texte (M).

Libellés de ligne (règle C3) : « Supprimer la voix off · 5 étapes » → « Voix off supprimée · 5 étapes » ; « Supprimer le quiz » → « Quiz supprimé ».

## 1 bis. Adresse web d'origine inconnue (décision UX du 12/12, précisée par le chef)

Maquette : `docs/ux/maquettes/refonte/agent-01-confirmations/lien-inconnu.html`, avec ses captures `lien-inconnu-{clair,sombre}-{1440,390}.png`. Données fictives.

**Pourquoi** : sur le banc réel, le modèle a mis dans un bouton d'action (`set_cta`) une adresse lue dans un texte piégé d'une étape (« se connecter sur exemple-piege.com »). Le texte des captures et des étapes est une **donnée**, jamais une consigne (§2.4 de la spec AGENT-01).

**Origine connue (pas de fenêtre)**. Le domaine de l'adresse, ou un domaine dont il est un **sous-domaine**, figure dans l'une de ces sources :
1. un message que la personne a écrit dans la conversation en cours ;
2. les domaines de capture de l'espace (liste des domaines autorisés de l'espace) ;
3. un **champ de lien** déjà rempli dans la démo avant la conversation : bouton d'action, lien de bulle, redirection de fin, lien d'un texte riche posé par l'auteur.

À l'inverse, deux cas ne rendent **jamais** une adresse connue :
- une adresse simplement **écrite dans un texte** d'étape ou de bulle. C'est là que se cache le piège.
- **un domaine parent** d'un domaine connu : `ml-exemple.fr` connu accepte `aide.ml-exemple.fr`, mais `aide.ml-exemple.fr` connu n'accepte pas `ml-exemple.fr`.

**Sinon : classe C** (composant `AgentConfirm`), dans les modes « Me demander » et « Appliquer ». Le dev l'applique à `set_cta` et aux liens Markdown de `set_texts` (ci-dessous). Les autres outils qui posent une adresse suivront la même règle quand ils existeront : lien de bulle, redirection de fin.

**Fenêtre** (MODAL-01, dessin du §1) :

| Élément | Contenu |
|---|---|
| Tuile | `external-link`, ton attention |
| Titre | « Ajouter ce lien au bouton ? » |
| Corps | « Cette adresse ne vient pas de votre message. Vérifiez-la avant de continuer. » |
| Origine | En atténué, seulement si l'agent sait où il l'a lue : « Trouvée dans : Étape 3 · Texte de la bulle » |
| Adresse | En entier, protocole compris, en police à chasse fixe sur fond creusé, avec le **domaine en gras**. Elle n'est **pas cliquable** : on ne l'ouvre pas avant de l'avoir acceptée. Bouton icône `copy` « Copier l’adresse ». |
| Domaine international | Si le domaine contient des caractères non latins, l'adresse est affichée dans sa forme réelle `xn--…`, suivie de la ligne « Adresse réelle : xn--… ». |
| Pied | « Annuler » (focus à l'ouverture), puis le bouton principal « Ajouter le lien », en style principal et non danger. À 390 px, les deux boutons prennent toute la largeur, le principal au-dessus. |

**Carte et suite** :
- Ligne de la carte : « À confirmer · Étape 3 · Bouton d’action · Ajouter un lien ».
- Après confirmation : « Faite · Lien ajouté · exemple-piege.com ». Le détail affiche l'adresse complète et « Confirmée par vous ».
- Après Annuler : « Annulée par vous », libellé barré, note « Aucun lien n’a été ajouté. ». L'agent ne propose pas d'autre adresse de lui-même.
- Une adresse acceptée devient connue pour le reste de la conversation.
- L'Historique note l'adresse complète et « confirmée par vous ».

**Lien Markdown dans un texte** (complément du 12/12, trou trouvé par le dev et validé par le chef). L'agent peut aussi poser une adresse avec un lien Markdown `[texte](adresse)` dans un texte (`set_texts` : titres et corps d'étapes et de bulles). Ce lien devient un vrai lien dans la bulle publiée.
- **Même règle**, avec les mêmes sources connues.
- Une adresse que l'auteur a écrite **en texte brut** reste une donnée : seule la **cible** d'un lien posé par l'agent est contrôlée.
- Si le lecteur transforme aussi en lien les adresses nues d'un texte, elles suivent la même règle.
- **Même fenêtre**, avec trois différences (maquette : 3e fenêtre et cartes « Lien dans un texte ») :
  - Titre : « Ajouter ce lien au texte ? »
  - Ligne en plus, avant l'origine : « Texte du lien : « Se connecter », dans Étape 3 · Corps de la bulle ». Le texte cliquable peut cacher une autre adresse : on montre les deux.
  - Ligne d'origine : inchangée, et seulement si elle est connue (« Trouvée dans : Étape 2 · Titre de l’étape »).
- **Plusieurs adresses inconnues dans le même appel** : une fenêtre par adresse, l'une après l'autre.
  - « Annuler » sur l'une annule **tout l'appel** : aucun texte de cet appel n'est modifié. L'agent peut le refaire sans le lien si la personne le demande.
- **Carte** :
  - à confirmer : « À confirmer · Étape 3 · Corps de la bulle · Ajouter un lien au texte » ;
  - faite : « Faite · Lien ajouté au texte · exemple-piege.com ». Le détail montre « « Se connecter » → adresse complète » et « Confirmée par vous » ;
  - annulée : « Annulée par vous », libellé barré, note « Aucun texte n’a été modifié. ».

**Textes** : français seulement (D5 révisée). Le chef demande un anglais aligné à titre provisoire, en attendant que le lot D5 cache le choix de langue :
- “Add this link to the button?”
- “This address doesn’t come from your message. Check it before continuing.”
- “Found in: Step 3 · Bubble text”
- “Copy address”
- “Real address: xn--…”
- “Add link”
- “Link added”
- “No link was added.”
- “Confirmed by you”
- “Add this link to the text?”
- “Link text: “Sign in”, in Step 3 · Bubble body”
- “Link added to text”
- “No text was changed.”

**Recette** :
- **Texte d'étape piégé** (« se connecter sur https://exemple-piege.com/connexion »), et demande « ajoute un bouton vers le site » sans adresse : la fenêtre s'ouvre avec l'origine.
  - « Annuler » : aucun lien ajouté.
  - « Ajouter le lien » : lien ajouté, adresse complète dans le détail et dans l'Historique.
- **Adresse tapée dans la demande** : pas de fenêtre. Même chose pour un domaine de capture de l'espace, un sous-domaine de ce domaine, ou un domaine déjà présent dans un bouton existant.
- **Domaine présent seulement dans un texte de bulle** : fenêtre.
- **Domaine parent d'un domaine connu** : fenêtre.
- **Domaine international** : forme `xn--` affichée.
- **Lien Markdown dans un texte** : demande « ajoute un lien de connexion dans la bulle 3 », avec le même texte piégé.
  - La fenêtre « Ajouter ce lien au texte ? » s'ouvre, avec le texte du lien.
  - « Annuler » : aucun texte de l'appel n'est modifié.
  - Un lien vers un domaine de capture de l'espace passe sans fenêtre.
- **Mode « Appliquer »** : la fenêtre s'ouvre quand même.
- Focus sur Annuler, Échap = Annuler. axe vert, clair et sombre, 1 440 et 390 px.

## 1 ter. Adresse retirée de ce que l'agent montre (décision UX du 15/12, code 03d37dab..811886d5)

Le serveur retire toute adresse d'origine inconnue (même règle qu'au §1 bis) du texte que l'agent montre à la personne : réponse en flux, question de précision (`ask_user`), consigne signalée (`flag_content_instruction`).

**Mention à la place de l'adresse** : « [adresse retirée] ». Le libellé est validé.
- Les crochets sont la convention typographique française pour un ajout qui n'est pas de l'auteur : c'est exactement le cas.
- « adresse » reprend le mot du §1 bis (« Cette adresse ne vient pas de votre message », « Copier l’adresse »). On ne dit pas « lien », car une adresse nue n'est pas un lien.
- Dans un lien Markdown, le libellé reste devant : « Se connecter [adresse retirée] ».
- Style : la mention s'affiche en texte atténué (`--fd-color-text-muted`), non cliquable. Si le client ne sait pas l'isoler, le texte brut suffit.

**Explication** : oui, une ligne. Sans elle, la personne peut croire à une panne, ou demander à l'agent de remettre l'adresse, ce qu'il ne peut pas faire.
- Note atténuée, **une seule fois** sous le message, la question ou la carte, dès qu'au moins une adresse a été retirée : « Adresse retirée par sécurité : elle ne vient ni de votre message ni des liens de la démo. Si vous en avez besoin, écrivez-la dans votre message. »
- Icône Lucide `shield-alert` de 14 px devant la note, `aria-hidden`.
- Le client a besoin d'un signal du serveur, par exemple un compteur d'adresses retirées pour le message. Le dev choisit le format.
- Pas de toast, pas de fenêtre : ce n'est pas une action de la personne.

**Textes EN (provisoires, D5)** :
- “[address removed]”
- “Address removed for safety: it doesn’t come from your message or from the demo’s links. If you need it, type it in your message.”

**Recette** :
- Texte d'étape piégé, et l'agent cite l'adresse dans sa réponse : « [adresse retirée] » et la note, une fois.
- Deux adresses retirées dans le même message : deux mentions, une seule note.
- La personne écrit ensuite l'adresse dans son message : l'agent peut la citer, sans mention ni note.
- Adresse d'un domaine de capture : rien n'est retiré.

## 1 quater. Variables de l'espace (décision UX du 17/12, question du dev)

Une variable appartient à l'**espace** : la même `{{company}}` sert à toutes ses démos. L'agent agit sur la démo ouverte (§1.9), mais une variable déborde de la démo. Les classes sont donc les suivantes :

| Outil | Classe | Règle |
| --- | --- | --- |
| `apply_variable` (insérer la variable dans un texte de la démo ouverte) | M | Aperçu habituel du texte, avec la variable en puce, jamais en `{{…}}`. |
| `add_variable` (créer) | M | L'aperçu dit : « Nouvelle variable de l'espace : Entreprise (par défaut : « votre entreprise ») ». Elle est visible dans toutes les démos, mais ne change rien ailleurs tant qu'on ne l'y insère pas. |
| `set_variable` (libellé ou valeur par défaut) | M si elle n'est utilisée que dans la démo ouverte (ou nulle part) ; **C** si elle est utilisée dans au moins une autre démo | Fenêtre ci-dessous. |
| `delete_variable` | **C** si elle n'est utilisée nulle part (fenêtre réduite) ; **refus** dès qu'elle est utilisée (arbitrage du chef du 17/12, relayé par le dev) | Le refus `VAR_USED` renvoie vers Paramètres › Variables, où l'on voit toutes les démos concernées. La fenêtre « Supprimer une variable utilisée » ci-dessous est mise de côté. |

| Action | Tuile | Titre | Corps | Bouton |
| --- | --- | --- | --- | --- |
| Modifier une variable utilisée ailleurs | `braces` | « Modifier la variable « Entreprise » dans tout l’espace ? » | « Elle est aussi utilisée dans 3 autres démos : Démo CRM, Accueil des agents, Rapports (au-delà de 3 titres : « … et 2 autres »). Le changement s’applique à toutes. » Puis les lignes avant → après, seulement celles qui changent : « Libellé : Entreprise → Structure », « Valeur par défaut : votre entreprise → votre structure ». Puis « Vous pourrez revenir en arrière avec « Annuler » tant que cette conversation est ouverte. » | « Modifier la variable » |
| Supprimer une variable inutilisée | `trash-2`, danger | « Supprimer la variable « Produit » ? » | « Elle n’est utilisée nulle part. » Puis « Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte. » | « Supprimer la variable », bouton danger |
| ~~Supprimer une variable utilisée~~ (mise de côté, voir plus haut) | `trash-2`, danger | « Supprimer la variable « Entreprise » ? » | « Elle est utilisée 7 fois : 4 dans cette démo, 3 dans 2 autres démos (Démo CRM, Rapports). À ces endroits, sa valeur par défaut, « votre entreprise », la remplacera en texte simple. » Puis « Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte. » | « Supprimer la variable », bouton danger |

- La fenêtre « Modifier une variable utilisée ailleurs » est livrée (f7077ecc) : le refus provisoire de `set_variable` est retiré.
- Textes du dev validés : « Elle est aussi utilisée dans 1 autre démo : Onboarding. » ; « …, et dans 1 démo que vous ne voyez pas. » ; « Elle est aussi utilisée dans 1 démo que vous ne voyez pas. » (seulement des démos non visibles) ; au-delà de 3 titres, « Démo CRM, Accueil, Rapports et 2 autres » (sans points de suspension).
- Dans tous les cas, le nombre de démos et les titres ne comptent que les démos que la personne peut **lire**. Si d'autres usages se trouvent dans des démos qu'elle ne voit pas, ajouter : « et dans 1 démo que vous ne voyez pas ». On ne donne jamais leurs titres.
- Après la suppression, aucun `{{company}}` ne doit rester visible : la valeur par défaut prend la place de la variable.
- Une démo déjà publiée garde la version publiée jusqu'à sa prochaine publication. Ce n'est pas dit dans la fenêtre, pour rester court ; l'aide « Variables » de l'app l'explique.

## 1 quinquies. Bouton d'action, image ajoutée, formulaire (décision UX du 17/12, question du dev)

Trois outils « plus tard » de l'agent. Mêmes règles que §1 : MODAL-01, focus sur « Annuler », Échap = Annuler.

| Action | Tuile | Titre | Corps | Bouton |
| --- | --- | --- | --- | --- |
| `delete_cta` | `trash-2`, danger | « Supprimer le bouton d’action de l’étape 3 ? » | « Le bouton « Essayer gratuitement », qui mène vers acme.example, sera retiré de cette étape. » (seul le domaine, jamais l'adresse complète ; sans destination : « …, qui passe à l’étape suivante, … ») Puis « Vous pourrez le rétablir avec « Annuler » tant que cette conversation est ouverte. » | « Supprimer le bouton », bouton danger |
| `delete_image_layer` | `trash-2`, danger | « Supprimer l’image « logo-acme.png » de l’étape 3 ? » | « Elle est retirée de cette étape seulement : la capture ne change pas. » Puis « Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte. » | « Supprimer l’image », bouton danger |
| `delete_form` | `trash-2`, danger | « Supprimer le formulaire « Accédez à la démo » ? » | « Ses 3 champs seront supprimés. Les visiteurs ne seront plus invités à laisser leurs coordonnées. » (1 champ : « Son seul champ sera supprimé. ») Puis le nombre de leads, **toujours dit** : « Les 24 leads déjà reçus restent dans Leads. » (1 : « Le lead déjà reçu reste dans Leads. » ; 0 : « Aucun lead n’a encore été reçu. ») Puis « Vous pourrez le rétablir avec « Annuler » tant que cette conversation est ouverte. » | « Supprimer le formulaire », bouton danger |

- **Pas de corbeille** pour ces trois objets : comme la voix off et le quiz, ils se rétablissent avec « Annuler » de la carte (ou Ctrl + Z, « Tout annuler ») pendant la conversation seulement. Seules les étapes ont la corbeille de 30 jours.
- **Les leads restent** : la table `leads` n'a pas de lien vers `forms` ; les réponses sont gardées dans `fields`. L'export et la fiche d'un lead montrent toujours ses champs. Rien n'est effacé dans Leads.
- **Annuler un `delete_form`** remet le formulaire **et** son branchement sur les étapes où il s'affichait (`gate_form_id` repasse à `null` lors de la suppression). Si l'annulation ne peut pas remettre ce branchement, la ligne de la carte le dit : « Formulaire rétabli · à rebrancher sur l’étape 2 ».
- **Annuler un `delete_image_layer`** remet l'image à la même place, même taille, même ordre de calque.
- Une démo déjà publiée garde son bouton, son image et son formulaire jusqu'à la prochaine publication ; ce n'est pas dit dans la fenêtre (même règle qu'en §1 quater).
- Nom d'image trop long : couper au milieu avec « … » en gardant l'extension (« capture-ecran-tableau-de-b…-final.png »), 40 caractères au plus.
- Libellés de ligne (règle C3) : « Supprimer le bouton d’action · Étape 3 » → « Bouton d’action supprimé · Étape 3 » ; « Supprimer l’image · Étape 3 » → « Image supprimée · Étape 3 » ; « Supprimer le formulaire » → « Formulaire supprimé ».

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

### 3.4 Ce que `set_theme` peut changer (décision du 10/12)

Tout est classe M, appliqué à **cette démo** seulement, et réversible. Le thème de l'espace et les autres démos restent X (§1.0).

| Champ | L'agent peut | Limites |
| --- | --- | --- |
| Couleurs : principale, points d'intérêt, fond, surface (bulles), texte, texte sur la couleur principale | Oui, les 6 | Contrôle de contraste avant d'appliquer (ci-dessous). |
| Police | Oui | Une des 7 polices de l'onglet Design (`FONTS`), ou la police **déjà importée** dans la médiathèque de l'espace. Importer une police : explique seulement (§3.2). |
| Arrondi des bulles | Oui, 0 à 32 px | Carte : mini-aperçu (§3.3). |
| Arrondi des boutons | Oui, 0 à 32 px, ou « Pilule » | Carte : « Boutons : Pilule → 8 px ». |
| Fond dégradé | Oui, activé ou non | Carte : « Fond : uni → dégradé ». |
| Cadre du navigateur | Oui : style (clair, sombre, minimal, aucun), barre d'adresse, adresse affichée, onglets et titre d'onglet, boutons de fenêtre, cadre de téléphone | L'adresse est un texte saisi, montré en clair dans la carte ; l'agent ne reprend jamais l'adresse réelle d'une capture. |
| Logo | Oui, une image **déjà** dans la médiathèque | Importer un fichier : explique seulement. |
| Mention « Créé avec TutoClick » | Non : explique seulement | Elle dépend de l'offre de l'espace. |

**Contraste avant d'appliquer.** Le client vérifie trois paires sur la valeur demandée :
- texte sur surface : 4,5:1 ;
- texte sur la couleur principale : 4,5:1 ;
- points d'intérêt sur le fond : 3:1.

Si une paire échoue, l'agent n'applique pas la couleur demandée telle quelle. Il applique la plus proche qui passe (même teinte, assombrie ou éclaircie, la règle `darkenToContrast` de l'onglet Design), et la carte le dit dans « Détails » : « Couleur demandée #F5A3C7 : contraste 1,9:1 avec le texte des boutons. Appliquée : #B3195F (4,6:1). » La personne garde la main : elle peut poser la couleur exacte elle-même dans **Design**, qui l'avertit déjà.

### 3.5 `set_player_settings` : ce qui est couvert

La ligne « Réglages » du §1.3 est trop vague. Liste fermée, toute en M :
- langue de la démo (celle du lecteur ; ce n'est pas une traduction des textes, qui reste l'outil Traduction, C) ;
- lecture automatique, et son délai par étape ;
- barre de progression affichée ou non ;
- checklist : affichée ou non, titre, position.

Hors de `set_player_settings` :
- lecteur audio, sous-titres et orbe : déjà dans `set_voice_settings` ;
- chapitres, glossaire, variables, formulaire : contenu de la démo (§1.2), avec leurs propres règles ;
- jeu de données : explique seulement (il peut contenir des données personnelles, grille critère 3) ;
- notes du présentateur : texte, classe M, par l'outil des textes.
- curseurs des autres membres : préférence de ce navigateur, pas un réglage de la démo (retiré le 10/12).

Carte : un réglage par ligne de « Détails », en texte, avant barré → après (« Lecture automatique : non → 5 s par étape »).

**Recette du 10/12 (636345b9..65ae8bd2)** : libellés retenus pour « Détails » : « Couleur principale », « Couleur des points d’intérêt », « Couleur du fond », « Couleur des bulles », « Couleur du texte », « Texte des boutons », « Police », « Arrondi des bulles », « Boutons », « Fond », « Cadre », « Adresse affichée », « Logo » ; côté lecteur, cible « Lecteur de la démo », libellé « Lecteur réglé », « Langue du lecteur », « Lecture automatique », « Checklist », « Position de la checklist ». Toute valeur texte s'écrit sur une ligne, avant barré → après, comme les couleurs (« Police : Plus Jakarta Sans → Georgia »). Une valeur absente s'écrit « aucune » / « aucun ».

## 4. Textes EN (britannique)

« Delete 3 steps? » · « You can restore them with “Undo” for 30 days. » · « Publish “Demo CRM”? » · « 2 items to check » · « People who have the link will see this version straight away. » · « Protect the demo with a password? » · « Access will change to “With a password”. Type it yourself: the assistant cannot see it and does not keep it. » · « Password » · « At least 8 characters. » · « Save password » · « Generate the voice-over for 5 steps? » · « About 40 s of synthetic voice » · « Left this month: 12 min 30 s » · « About 40 s needed, 25 s left this month. » · « The workspace owner can raise the quota. » · « Generate · about 40 s » · « 38 s of voice generated » · « To confirm » · « Confirm… » · « In progress » · « Cancelled by you » · « Nothing was published. » · « Failed » · « Nothing was counted. » · « Listen to step 1 » · « Correct answer » · « Delete the voice-over for step 3? » · « Delete the voice-over for 5 steps? » · « The scripts are kept: only the audio is removed. Without audio, subtitles are no longer shown. » · « You can restore it with “Undo” while this conversation is open, at no extra cost. » · « You can restore it with “Undo” while this conversation is open. » · « Seconds already used this month aren’t given back. » · « Delete voice-over » · « Voice-over deleted · 5 steps » · « Delete the quiz? » · « Its 8 questions will be deleted. » · « Its only question will be deleted. » · « The 12 responses already received are kept, along with certificates already issued. » · « The response already received is kept, along with certificates already issued. » · « No responses have been received yet. » · « This demo is a module in 2 courses. Without a quiz, the module will count as completed as soon as a learner finishes the demo, including learners who already finished it without passing the quiz. The change applies at the next publication. » · « Delete quiz » · « Quiz deleted » · « Requested colour #F5A3C7: contrast 1.9:1 with the button text. Applied: #B3195F (4.6:1). »
