# Audit du parcours « première démo » d'un nouveau membre, 10/12/2026

**Périmètre** : `claude/dev-mvp` à 47ccf679 (même contenu que main e2b64812 pour ces écrans). Faux Supabase, données fictives (Acme, Mission Locale Exemple, example.com).

**Parcours** :
1. inscription (`#/signup`) ;
2. assistant de démarrage (`#/onboarding`, 5 étapes) ;
3. espace vide ;
4. « Nouvelle démo », par l'extension ou par import d'images ;
5. éditeur ;
6. première publication ;
7. Partager ;
8. premier visiteur dans le lecteur.

**Conditions** : FR et EN ; 1 440 et 390 px là où l'écran s'utilise (l'éditeur affiche « L’éditeur s’utilise sur ordinateur » sous 1 024 px) ; clair et sombre.

**Tests rejoués** :

| Test | Résultat |
| --- | --- |
| onboarding-import | 54 ok |
| prise-en-main | 27 ok |
| etats-vides | 5 ok |
| publish-player | 14 ok, 1 échec (« lien public » : il attend l'adresse publique du lecteur, réglage de l'environnement de test, pas un défaut du produit) |

S'y ajoutent ma sonde (axe, `lang`, titres, débordement) et mon parcours de l'assistant.

Captures : `captures-premiere-demo-2026-12-10/`.

**Synthèse** :
- axe est vert sur tous les écrans, en clair et en sombre, en FR et en EN. Rien ne déborde à 390 px.
- L'inscription, la fenêtre « Nouvelle démo » (import compris), la fenêtre de première publication et Partager sont solides.
- Les deux P1 sont au même endroit : **le passage de l'assistant à la première démo**. C'est là qu'un nouveau membre se perd.

## P1 : détournent le nouveau membre de sa première démo

### P1-1. La dernière étape de l'assistant suppose l'extension, même quand on l'a écartée

- **Écran** : assistant, étapes 4 et 5 (`assistant-etapes-4-5.png`), à 1 440 et 390 px.
- **Constat** :
  - Étape 4, « Installez l’extension », propose « Importer des captures à la place » et « Continuer sans l’extension ».
  - Quel que soit le choix, l'étape 5, « Lancez votre première capture », donne les gestes de l'extension : « Cliquez sur l’icône TutoClick, puis sur Démarrer ». Son bouton final mène seulement à « Ouvrir mon espace ».
  - Si l'extension est absente, ou si l'on a choisi l'import, la dernière consigne de l'assistant est impossible à suivre.
  - Dans l'environnement de test, l'extension est en plus marquée « Bientôt disponible », car l'adresse du store n'est pas réglée. **À vérifier en production** : si cette adresse manque aussi en ligne, aucun nouveau membre ne peut suivre l'étape 5.
- **Proposition** : l'étape 5 suit le choix de l'étape 4.
  - Extension installée : texte actuel, puis « Ouvrir mon espace ».
  - « Importer des captures à la place » : l'étape 5 devient « Importez vos captures ». On y trouve la zone de dépôt de « Nouvelle démo » (PNG, JPEG ou WebP, une étape par image), puis « Créer la démo », qui ouvre l'éditeur sur la nouvelle démo.
  - « Continuer sans l’extension » : l'étape 5 propose les sources de « Nouvelle démo » (importer, partir d'un modèle, démo vide), avec « Créer ma première démo ».
- **Spec** : oui, courte (ONB-02 : étape 5 selon la source). Je peux l'écrire.

### P1-2. Après l'assistant, l'espace vide pousse vers « Personnaliser l’espace »

- **Écran** : Démos, espace vide (`espace-vide-1440.png`, `390-et-partager.png`).
- **Constat** :
  - Le panneau « Prise en main » met en avant comme **prochaine étape** « Personnaliser l’espace » (logo, couleurs), alors que la démo n'existe pas encore. C'est l'ordre de ma spec L26, et il est mauvais pour un nouveau membre.
  - Au centre, l'état vide « Créez votre première démo » n'a qu'un bouton, « Voir un exemple ». L'action qui crée la démo n'est que dans l'en-tête (« Nouvelle démo »).
  - À 390 px, le panneau couvre tout l'écran à l'arrivée, avec la même « prochaine étape ».
- **Proposition** :
  - Tant que l'espace n'a aucune démo, la prochaine étape est « Créer une première démo ». Son bouton principal ouvre « Nouvelle démo ».
  - Nouvel ordre du tableau L26 : capturer, flouter, publier et partager, installer l'extension, personnaliser l'espace, inviter, diffuser.
  - L'état vide central prend un bouton principal « Créer ma première démo », qui ouvre « Nouvelle démo ». « Voir un exemple » devient secondaire.
- **Spec** : oui, deux retouches de specs existantes, que je fais moi-même : l'ordre du L26 §étapes et l'état vide EMPTY-01.

## P2 : gênants

### P2-1. Pages d'authentification : `lang="fr"` quand l'interface est en anglais

- **Écran** : inscription (et, par le même code, connexion et mot de passe oublié), en EN.
- **Constat** : les textes sont en anglais (« Create your account »), mais `<html lang>` reste `fr`. C'est le même défaut que celui corrigé dans le lecteur par LECT-01. Dans l'app connectée, `lang` est juste (`en`).
- **Proposition** : `lang` suit la langue de l'interface sur les pages hors connexion.
- **Spec** : non, c'est la règle LECT-01 §1.

### P2-2. Sur téléphone, rien ne dit que la capture se fait sur ordinateur

- **Écran** : assistant à 390 px, puis Démos.
- **Constat** :
  - On peut s'inscrire et finir l'assistant sur téléphone.
  - L'étape 5 y explique pourtant la capture par l'extension, impossible sur mobile.
  - Le membre ne l'apprend qu'en ouvrant l'éditeur (« L’éditeur s’utilise sur ordinateur »).
- **Proposition** : sous 1 024 px, les étapes 4 et 5 affichent en tête une ligne d'information : « La capture se fait sur un ordinateur : ouvrez TutoClick sur votre poste de travail pour créer votre première démo. » / “Capturing happens on a computer: open TutoClick on your work computer to create your first demo.” Les boutons restent les mêmes.
- **Spec** : oui, une ligne de texte dans ONB-02.

### P2-3. « Voir une démo d’exemple · Bientôt » est présenté comme un lien

- **Écran** : assistant, étape 5.
- **Constat** : le texte est souligné, couleur lien, alors qu'il ne mène nulle part.
- **Proposition** : appliquer la règle « Bientôt » d'A8 : texte simple avec le badge « Bientôt », pas de lien. On peut aussi le retirer tant que la démo d'exemple n'existe pas.
- **Spec** : non, la règle existe.

## P3 : finitions

### P3-1. Erreur de champ de l'assistant en noir

- **Écran** : assistant, étape 2, « Nom de l’espace » vide (`assistant-erreur-390.png`).
- **Constat** : « Ce champ est obligatoire. » est en couleur texte (#080808), pas en `--fd-color-danger` comme `.fd-error` partout ailleurs. Le reste est juste : `aria-invalid`, description liée, focus sur le champ.
- **Proposition** : utiliser la classe `.fd-error`. Message plus précis : « Donnez un nom à votre espace. » / “Give your workspace a name.”
- **Spec** : non.

### P3-2. Première publication en accès public par défaut (question au propriétaire)

- **Écran** : fenêtre « Publier en accès public ? » (`publier-en.png`).
- **Constat** :
  - La fenêtre est très bonne : première publication, points à compléter, zones floutées, deux cases de confirmation, lien vers le mot de passe.
  - Mais l'accès par défaut d'une première démo est « public ». Pour une Mission Locale, la première démo est souvent interne.
- **Proposition** : aucune modification sans décision du propriétaire. Si celui-ci préfère « Équipe seulement » par défaut, la fenêtre passera en « Publier pour l’équipe ? », avec un lien « Rendre publique ».
- **Spec** : seulement si le propriétaire tranche.

## Ce qui va bien (à garder)

- **Inscription** :
  - libellés explicites (« Adresse e-mail professionnelle ») ;
  - `autocomplete` justes (`name`, `email`, `new-password`) ;
  - Google en premier, et le lien « Se connecter » ;
  - la mise en page tient à 390 px.
- **Assistant** :
  - progression « Étape n sur 5 » et « Passer » toujours visible ;
  - prénom prérempli et aperçu à droite à 1 440 px.
- **« Nouvelle démo »** :
  - « Capturer avec l’extension » est recommandé ;
  - l'import affiche le nombre d'images et leurs noms, avec « Remplacer… » et la corbeille ;
  - « Générer avec l’IA » est désactivé avec « Ouvrir le réglage » ;
  - « Partir d’une démo vide » existe.
- **Partager avant publication** : « Publiez la démo pour activer le lien », avec « Publier » sur place.
- **Premier visiteur** : le lecteur public a été audité et corrigé aujourd'hui (LECT-01, recetté). Il ne reste que l'attestation en anglais (ATT-01).

## Limites

- **Extension réelle** : non installée dans ce banc, et son « Bientôt » dépend de l'adresse du store dans l'environnement (voir P1-1).
- **Courriel de confirmation et Google** : non testés, ils sont simulés par le faux serveur.
- **Assistant en EN** : vérifié par les titres et les clés, pas étape par étape à l'écran.
