# FlowDSIML : microcopie (français seulement depuis le 12/12)

> Livrable 5 de la phase 2, design. Le texte de l'interface fait partie du design : ce guide fixe le ton, les règles et le vocabulaire.
> **Décision D5 révisée (12/12, propriétaire)** : l'outil est **100 % français**. On n'écrit plus de texte anglais pour les nouveaux écrans, et les specs ne donnent plus que le français. Les colonnes EN ci-dessous et `en.json` restent comme archive, sans mise à jour (dette dans `docs/tech/dettes.md`). Les règles de §2.2 ne servent plus qu'à relire l'existant.
>
> **Les chaînes elles-mêmes sont dans** `docs/ux/i18n/fr.json` et `docs/ux/i18n/en.json`, structurés pour i18next et prêts à copier dans l'app (décision D5 : FR et EN, FR par défaut).
> Vérification de cohérence (mêmes clés, mêmes variables) : `python3 docs/ux/tools/i18n-check.py docs/ux/i18n/fr.json docs/ux/i18n/en.json`.

---

## 1. Voix et ton

**FlowDSIML parle comme un collègue expérimenté** : clair, direct, chaleureux sans familiarité. On aide les gens à montrer leur produit. On ne les impressionne pas avec le nôtre.

| On est… | …mais pas |
|---|---|
| Clair : un mot simple plutôt qu'un mot technique | Jargonneux (« instancier », « payload ») |
| Direct : l'action d'abord | Bavard, ou avec des formules de politesse en cascade |
| Chaleureux : on encourage à la première démo | Infantilisant (« Youpi ! », emojis partout) |
| Honnête : on dit ce qui se passe, y compris nos erreurs | Vague (« Une erreur est survenue » sans issue) |

Le ton s'adapte au moment :
- **Onboarding et états vides** : encourageant, orienté vers la première réussite. **Aucun emoji** dans l'interface (« Bienvenue, Camille »).
- **Travail dans l'éditeur** : neutre et concis, on ne dérange pas.
- **Erreurs et actions destructives** : calme et précis. Jamais d'humour.
- **Player (côté prospect)** : c'est la voix de **notre client**, pas la nôtre. Les textes par défaut restent sobres et neutres, la marque FlowDSIML s'efface (sauf le filigrane du plan Free).

## 2. Règles d'écriture

### 2.1 Français
- **Vouvoiement** partout. Écriture inclusive limitée au point médian pour les participes visibles par les prospects (« recontacté·e »). Ailleurs, on reformule de façon épicène (« les membres », « votre équipe »).
- **Boutons et actions** : verbe à l'**infinitif** et objet explicite. « Créer une démo », « Copier le lien », « Supprimer la démo ». Pas d'impératif sur les boutons (« Créez »), sauf dans les titres d'onboarding.
- **Titres** : phrase normale, majuscule au premier mot seulement (« Partager la démo », pas « Partager La Démo »).
- **Typographie française** (règle unifiée du 02/12) : espace fine insécable U+202F à l'intérieur des guillemets « … » et avant `; ! ?` ; espace insécable U+00A0 avant `:` et entre un nombre et son unité ou `%` (NUM-01). Exception : U+00A0 partout où U+202F s'affiche mal (milliers dans la police de l'app, polices d'e-mail, sous-titres VTT) ; points de suspension `…` (un seul caractère) ; apostrophe typographique `’` acceptée, `'` toléré dans le code.
- **Nombres** : séparateur de milliers = espace insécable U+00A0 (« 4 812 »), et non U+202F, presque invisible dans la police de l'app (retour L26-06 : « 3 127 doit rester lisible ») ; décimales avec une virgule (« 4,1 % ») ; à générer avec `Intl.NumberFormat('fr-FR')`, jamais à la main.
- **Dates** : « 17 nov. 2026 » (court), « 17 novembre 2026 à 14:32 » (long) ; relatives jusqu'à 7 jours (« il y a 2 h », « hier »), absolues au-delà. `Intl.DateTimeFormat` et `Intl.RelativeTimeFormat`.
  - **Heure (arbitrage du 01/01/2027) :** toujours « 14:32 » ou « 09:05 », avec deux chiffres pour les minutes, jamais « 10 h 00 ». Cela vaut aussi pour l'Historique de l'éditeur.
  - **Année (arbitrage du 01/01/2027) :** une date courte omet l'année si c'est l'année en cours (« 24 nov. »). Elle la donne sinon (« 24 nov. 2026 »). La même règle vaut partout : barre de la démo, Partager, listes, extension, dates d'expiration comprises. Seule exception : la Console garde toujours l'année, car ses dates servent de relevés et sont recopiées telles quelles.
- **Anglicismes** : on garde les termes du métier que nos utilisateurs emploient (lead, hotspot, embed, workspace, CTA). On traduit le reste (« intégrer » plutôt qu'« embedder » dans les libellés, « tableau de bord », « paramètres »).

### 2.2 Anglais (archive : plus de nouveaux textes depuis le 12/12)
- **Sentence case** partout (« Share demo », « Plans & billing » : l'esperluette est acceptée dans la navigation uniquement).
- **Contractions** (règle EN-01 du 10/12) : à employer dans les messages, aides, états, toasts et boutons (« couldn’t », « doesn’t », « isn’t »), avec l'apostrophe typographique ’. **Forme pleine** seulement pour insister sur l'irréversible (« This cannot be undone. »). Pas de « please », « sorry » ni « oops ».
- Orthographe **britannique** (colour, behaviour, analyse, organisation), règle du projet. Correction du 09/12 : le guide disait « américaine », alors que les textes de l'app sont en britannique.
- Nombres et dates via `Intl` (`en-US`) : « 4,812 », « Nov 17, 2026 ».
  - **Décision du chef du 09/12** : passage en `en-GB` (« 4,812 », « 17 Nov 2026 »), par cohérence avec l'anglais britannique. Ce sera un petit lot à part, **après ERR-01**. D'ici là, `en-US` reste en place.

### 2.3 Règles communes (valables pour le français)
- **Une idée par phrase.** Les phrases d'aide font au maximum 2 lignes.
- **Messages d'erreur** : ce qui s'est passé, puis quoi faire (« Saisissez une adresse email valide, par exemple nom@entreprise.example. »). Pas de « Erreur : », pas de code en premier plan, pas de reproche (« Vous avez saisi… »).
- **Confirmations destructives** : le titre reprend l'objet (« Supprimer “Nom” ? »), le corps dit ce qui sera perdu et ce qui est conservé, le bouton répète l'action (« Supprimer la démo »), jamais « OK » ni « Oui ».
- **Toasts** : participe passé ou constat court (« Lien copié », « Démo archivée »), avec une action d'annulation quand c'est possible.
- **Placeholders** : un exemple, pas une consigne (« nom@entreprise.example », « Ex. : Nouveau rapport »). La consigne va dans l'aide.
- **Limites de longueur** : bouton ≤ 24 caractères (FR) ; titre de bulle ≤ 60 ; texte de bulle conseillé ≤ 280. Le français est environ 20 % plus long que l'anglais : on conçoit à partir du FR.

## 3. Glossaire

| Concept | FR (interface) | EN (interface) | À éviter |
|---|---|---|---|
| Démo interactive | démo | demo | guideflow, tour, flow (dans l'UI) |
| Étape d'une démo | étape | step | slide, écran |
| Point cliquable pulsant | hotspot | hotspot | point chaud, beacon |
| Bulle d'explication | bulle | tooltip | infobulle (réservé aux infobulles de l'app) |
| Zone mise en évidence | zone | area | walkthrough |
| Carte sans cible | libre | free | spotlight |
| Pop-up de début ou de fin | pop-up · écran de fin | pop-up · end screen | modal |
| Bouton d'action principal | CTA (bouton principal) | CTA (primary button) | call-to-action en toutes lettres |
| Formulaire de capture | formulaire de lead | lead form | gate |
| Contact collecté | lead | lead | prospect (sauf en prose) |
| Visiteur de la démo | visiteur | visitor / viewer | utilisateur (ambigu avec nos utilisateurs) |
| Utilisateur de FlowDSIML | membre | member | user |
| Espace de travail | workspace | workspace | organisation, compte |
| Mettre en ligne | publier | publish | déployer, mettre en prod |
| Version en ligne | version publiée | published version | live |
| Intégration iframe | intégrer · code d'intégration | embed · embed code | embedder |
| Lien par prospect | lien personnalisé | custom link | lien tracké |
| Champ dynamique | variable | variable | token, merge tag (sauf pour parler de l'outil d'emailing) |
| Cacher une donnée sur une capture ou une vidéo (geste général) | masquer · zone masquée | mask · masked area | flouter, flouté (sauf pour l'effet Flou ou l'éditeur HTML) |
| Mode de capture « HTML » et type de démo « Démo HTML » (à partir de l'extension 0.4.26) | Page interactive | Interactive page | HTML, démo HTML (sauf format de fichier et réglage « Captures HTML ») |
| Effets d'une zone masquée | Flou · Pixels · Aplat | Blur · Pixelate · Solid | Masque (réservé au geste général) |
| Éditeur HTML : rendre un élément illisible / le retirer de la page | flouter / masquer | blur / hide | — (les deux mots restent distincts dans l'éditeur HTML) |
| Rôles (D8) | Propriétaire · Admin · Éditeur · Lecteur | Owner · Admin · Editor · Viewer | Manager, Guest |
| Fin de parcours atteinte | démo terminée · complétion | completed · completion | conversion (réservé au CTA ou au formulaire) |
| Quitter avant la fin | abandon | drop-off | churn |

## 4. Conventions techniques (i18n)

- **Bibliothèque** : i18next (`react-i18next`) recommandée. Un fichier par langue (`fr.json`, `en.json`), clés imbriquées par écran : `common`, `nav`, `auth`, `onboarding`, `extension`, `dashboard`, `editor`, `share`, `player`, `analytics`, `settings`, `billing`, `empty`, `errors`, `validation`, `toasts`, `a11y`.
- **Pluriels** : suffixes i18next `_one` et `_other` (« steps_one », « steps_other »), avec `t('dashboard.card.steps', { count })`. Le français traite 0 comme du singulier (« 0 vue »), ce que i18next gère via `Intl.PluralRules`.
- **Interpolation** : `{{name}}`. ⚠️ **Conflit avec les variables de démo** (`{{first_name}}`), qui ont la même syntaxe. Règle :
  1. Les fichiers i18n n'écrivent **jamais** une variable de démo en dur. Pour afficher un exemple, on la passe en paramètre : `t('share.urlParamsHelp', { example: '?first_name={{contact.firstname}}' })`, avec `interpolation: { escapeValue: false }` sur ce composant seulement, ou un composant `<Trans>`.
  2. Le **player** n'utilise pas i18next pour les textes de démo : il résout lui-même les variables de démo dans le contenu saisi par le créateur. Seuls les libellés système du player (`player.*`) passent par i18n.
- **Balises riches** : `<terms>…</terms>` ou `<privacy>…</privacy>` dans `auth.signup.terms`, à rendre avec `<Trans components={{ terms: <a/>, privacy: <a/> }}>`.
- **Langue du player** = langue de la démo, et non celle du navigateur ou de l'app. Les libellés système `player.*` existent dans les deux langues ; une démo dans une autre langue (V2) reçoit ses libellés système de sa traduction.
- **Ne pas concaténer** des fragments traduits (« Démo » + « publiée ») : une phrase = une clé.
- **Nouveaux textes** : ajouter la clé dans les **deux** fichiers dans le même commit, puis lancer `i18n-check.py` (à brancher en CI).

## 5. Textes clés, référence rapide

| Moment | FR | EN |
|---|---|---|
| Bouton principal du dashboard | Nouvelle démo | New demo |
| Publication | Publier · « Démo publiée · les visiteurs voient la nouvelle version » | Publish · "Demo published · viewers now see the new version" |
| Sauvegarde automatique | Enregistrement… → Enregistré | Saving… → Saved |
| Modifications en attente | Modifications non publiées | Unpublished changes |
| Lancement du player | Lancer la démo · « Environ 1 min · aucune inscription » | Start demo · "About 1 min · no sign-up" |
| Fin de démo par défaut | Réserver une démo · Recommencer la visite | Book a demo · Restart the tour |
| Filigrane | Fait avec FlowDSIML | Made with FlowDSIML |
| Consentement par défaut | J'accepte d'être recontacté·e par {{company}}. | I agree to be contacted by {{company}}. |
| Limite atteinte | Vous avez atteint la limite de 5 démos publiées | You've reached the limit of 5 published demos |

Les textes de démo par défaut (bulle d'exemple, écran de fin) servent de **modèles**. L'éditeur les présente comme des placeholders modifiables, et non comme du contenu publié tel quel.

## 6. Textes du popup et de l'orbe (validés par D19, 12/12)

Pas de nouveau texte : les deux options recommandées réutilisent des clés existantes. Détail dans `propositions/decisions-proprietaire-2026-12-09/`.

**Popup de l'extension, option A** (`apps/extension/lib/frStrings.ts` et `enStrings.ts`)

| Clé | FR | EN |
|---|---|---|
| `helpTab` | Aide (nouvel onglet) | Help (new tab) |
| `prefsTitle` | Réglages de capture | Capture settings |
| `more` | Plus d'options | More options |
| `versionLine` | Version {{v}} | Version {{v}} |

**Orbe, option A** : textes d'état déjà annoncés, dans `apps/web/src/locales`

| Clé | FR | EN |
|---|---|---|
| `agent.act.running.translate_texts` | Traduction des textes… | Translating the texts… |
| `agent.act.running.replace_capture` | Remplacement de la capture… | Replacing the capture… |
| `agent.act.running.generate_voice` | Génération de la voix off… | Generating the voice-over… |
| `agent.voice.progressLabel` | Génération de la voix off | Voice-over generation |
| `agent.voice.progress` | {{n}} sur {{total}} · environ {{d}} | {{n}} of {{total}} · about {{d}} |
