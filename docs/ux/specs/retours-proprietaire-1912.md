# Retours du propriétaire du 19/12 : r094 à r104

Source : les captures du propriétaire, décrites par le chef (elles ne vont pas dans le dépôt). Le suivi est dans la page de conformité, lignes r094 à r104.
Planche : `propositions/retours-proprietaire-1912/planche.png` (clair à gauche, sombre à droite). Code relu : `claude/dev-mvp` à 132ae83e.

Ordre conseillé pour le dev : r095, r096, r099, r100, r098, r101, r102 (corrections de style courtes), puis r094 et r097 (bugs), puis r104, puis r103 (le plus gros).

## r094 · Notifications sous les « ⋯ » des cartes (bug, dev)

**Attendu.** Le panneau des notifications est rendu en portail, au niveau des popovers (`--fd-z-popover`). Rien de la page ne passe par-dessus : ni les « ⋯ », ni les badges, ni les cases des cartes.

Recette :
- panneau ouvert au-dessus de la grille des démos ;
- aucun « ⋯ » visible à travers, ni sur la ligne « Notifications des 30 derniers jours », ni sur « Préférences » ;
- à 1440 et 390 px, en clair et en sombre.

## r095 · Carte de démo sélectionnée : contour complet

**Cause.** L'état est dessiné par `box-shadow: inset 0 0 0 2px var(--fd-color-focus)` sur `.demo-card` (`pages/demos/liste.css`, `.demo-card:focus-within`). La vignette, enfant opaque, recouvre cette ombre intérieure en haut et sur les côtés. Il ne reste que la gauche et le bas.

**Correction.** Le contour passe sur un pseudo-élément, au-dessus de la vignette :

```css
.demo-card { position: relative; }
.demo-card:focus-within::after,
.demo-card[aria-selected='true']::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 2px solid var(--fd-color-focus);   /* clair #A3195B, sombre #CF86A9 */
  border-radius: inherit;                    /* var(--fd-radius-surface) = 16 px */
  pointer-events: none;
  z-index: 1;
}
```

- **Épaisseur** 2 px, **jeton** `--fd-color-focus`, **rayon** celui de la carte (`--fd-radius-surface`). Le contour est régulier sur les quatre côtés et suit les coins.
- On retire l'ancienne ombre intérieure. Le survol garde `border-color: var(--fd-color-border-field)`.
- La même règle s'applique à la ligne de démo en vue liste, s'il y a le même défaut.

## r096 · Assistant : tout le bloc sur un seul fond

**Règle.** Tout le panneau de l'Assistant a le même fond, `--fd-color-assistant-bg` :
- l'en-tête « Assistant » ;
- la ligne « Démo : … / La conversation est effacée à la fermeture. » ;
- la conversation ;
- la ligne « Mode : … » ;
- la zone du composeur.

Les valeurs : en sombre, `#090A0F` (r086) ; en clair, `#FFFFFF`.

- Aucune bande intérieure n'a un autre fond. La ligne « Mode : … » perd son fond `surface-sunken` : elle devient du texte atténué sur le fond du panneau.
- Les zones se séparent par des filets de 1 px `--fd-color-border`, jamais par un changement de fond.
- Les cartes d'action gardent seulement leur bordure, sans fond propre : elles héritent du panneau. Les bulles de la personne gardent `primary-soft`.
- La réponse de l'assistant (`.ai-ag-reply`) n'a plus de bulle : ni fond `surface-sunken`, ni filet. Le texte est posé sur le panneau, aligné à gauche. Le cartouche « Généré par IA · … » reste en dessous (décision du 19/12, question du dev).
- Le mode agrandi suit la même règle, y compris sa barre du haut.

**Mesure du 19/12** (claude/dev-mvp, panneau ouvert dans l'éditeur) : en-tête, ligne de contexte, conversation et composeur sont déjà tous en rgb(9, 10, 15) en sombre et en blanc en clair. Seule la ligne « Mode » a encore un fond gris. Si le propriétaire voit encore un écart après ce correctif, il faut sa version (adresse et date) pour le reproduire.

## r097 · Voix off : barre grise au lieu de l'onde (bug, dev)

**État attendu.**
- Pendant le calcul de l'onde : 32 barres de hauteurs variées, en `--fd-color-text-subtle`, avec une pulsation douce (désactivée si `prefers-reduced-motion`).
- Une fois le calcul fait : l'onde réelle, avec la partie déjà lue en `--fd-color-primary`.
- Si l'onde ne peut pas être calculée : 32 barres basses et égales. La lecture marche toujours.
- **Jamais** une barre grise pleine.

Recette : audio de synthèse fraîchement généré, puis rechargé ; en clair et en sombre.

## r098 · Voix off : « Synthèse » devient une section

La Synthèse sort de son cadre bordé et devient une section du panneau, au même niveau que « Texte lu » et « Transcription » :
- un filet de 1 px `--fd-color-border` au-dessus, puis 14 px de marge ;
- le titre en 13 px, graisse 600, `--fd-color-text`, 10 px au-dessus du contenu.

**Ordre de l'onglet IA** (réglé avec le dev le 19/12) :
1. **Voix en place**, s'il y en a une, en tête dans les trois onglets (IA, Micro, Fichier) : c'est l'état actuel, on le voit d'abord ;
2. **Source** (IA, Micro, Fichier) ;
3. **Synthèse** : Voix, puis Aperçu (L62 §1.4) ;
4. **Texte lu**, puis juste dessous le bouton « Générer · environ 6 s » (il lit ce texte), puis la note « La voix en place n’est pas touchée… » ;
5. **Transcription** ;
6. **Lecteur**.

- Pas de champ « Vitesse » dans ce lot : la planche le montrait, mais l'onglet ne l'a pas aujourd'hui.
- La carte complète « Voix en place » est bordée, sur `surface-sunken`, avec les coins arrondis, comme la ligne réduite (r099). La bande pleine largeur de r092 est abandonnée.

## r099 · « Voix en place » : le fond remplit le cadre

Le fond et le contour sont sur le **même élément** (`.vo-mini` et `.vo-card`), sans fond posé sur un enfant intérieur :

```css
.vo-mini, .vo-card {
  border: 1px solid var(--fd-color-border);
  border-radius: var(--fd-radius-surface);
  background: var(--fd-color-surface-sunken);   /* clair #F6F8FA, sombre #0F1216 */
}
```

Aucun enfant de ces blocs n'a de fond propre. Le bouton de lecture, l'onde et la durée se posent sur ce fond. On vérifie à 390 px qu'aucune marge n'apparaît entre le contour et le fond. La demande date de r092.

## r100 · Enregistrement au micro : une pilule

Le bloc d'enregistrement (micro rond, pointillés, durée) devient une pilule :
- `border-radius: 999px` ;
- hauteur 56 px ;
- `padding: 8px 16px 8px 8px` : le micro rond de 40 px est concentrique, avec 8 px tout autour ;
- le bord en pointillés `--fd-color-border-field` et le fond `--fd-color-surface-sunken` restent.

Le même gabarit sert pendant l'enregistrement : bouton d'arrêt rond de 40 px, onde, durée et pause.

## r101 · Réglages de la démo : rubrique ouverte marquée

Une rubrique ouverte (en-tête et contenu) prend un fond plus marqué :
- nouveau jeton `--fd-color-section-open` : clair `#F1F4F8`, sombre `#0F1216` ;
- en sombre, c'est plus foncé que le panneau (`#15191F`) ; en clair, c'est plus gris que le panneau blanc ;
- les filets entre rubriques restent ;
- les champs posés dans la rubrique gardent leur fond `surface`, pour ressortir ;
- une rubrique fermée garde le fond du panneau. Le survol d'un en-tête fermé reste `surface-hover`.

## r102 · Console : interrupteur « Thème sombre »

La console reçoit le même interrupteur que l'app : le composant `NavThemeSwitch` (`components/QuickTheme`), libellé « Thème sombre ». Il prend la **dernière entrée** du menu de la console, sous un filet, comme dans la barre latérale de l'app (BAS-01 §2).
- Le choix est le même que dans l'app : même clé enregistrée, et le changement fait dans l'une se voit dans l'autre.
- Le mode « Système » de Paramètres reste respecté : l'interrupteur force Clair ou Sombre, comme dans l'app.

## r103 · Modèles IA : fournisseur « compatible OpenAI »

**Dans la carte Fournisseurs**, sous la liste, une ligne en pointillés de 52 px : « + Ajouter un fournisseur compatible », avec « API compatible OpenAI » à droite. Elle ouvre une fenêtre MODAL-01 de 440 px.

**La fenêtre.**
- Titre : « Ajouter un fournisseur compatible ».
- Sous-titre : « Toute API qui suit le format OpenAI (chat/completions). »
- Champs :
  1. **Nom affiché** (obligatoire, 40 caractères au plus). Il ne sert que dans la console.
  2. **Adresse de l'API** (obligatoire). Exemple dans le champ : `https://api.example.com/v1`. Aide : « En https. Les adresses internes sont refusées. » Le serveur refuse ce qui n'est pas en https, les IP privées, `localhost` et les noms internes.
  3. **Clé d'API** (obligatoire), dans le champ mot de passe commun. Aide : « Gardée côté serveur. Elle ne sera plus affichée. » Elle n'est jamais renvoyée au navigateur. Ensuite, la ligne du fournisseur montre seulement « Clé enregistrée » et « Remplacer la clé ».
  4. **Modèles** : des puces, avec « Charger la liste » (appel de `/models` côté serveur) ou une saisie manuelle (Entrée ajoute une puce). Il faut au moins un modèle.
- Pied :
  - à gauche, « Tester la connexion ». Il fait un appel minimal côté serveur, puis affiche « Connexion réussie · 12 modèles trouvés », ou l'erreur en mots (« Clé refusée par le fournisseur », « Adresse injoignable ») ;
  - à droite, « Annuler » et « Ajouter ». « Ajouter » reste désactivé tant qu'un champ obligatoire manque.
- Une fois ajoutés, les modèles du fournisseur apparaissent dans les choix des fonctions et des règles d'Auto, comme les autres.
- Côté client, on ne montre que le nom du modèle (règle produit).
- Aucun code n'est propre à un fournisseur. La console ne donne pas de liste de fournisseurs pré-remplie.

## r104 · Alerte « règle d'Auto vers un modèle retiré »

L'alerte (encart attention, `triangle-alert`) dit ce qui se passe et propose de résoudre sur place :
- titre : « Une règle d’Auto vise un modèle qui n’est pas proposé. » (« pas » et non « plus » : le modèle peut n'avoir jamais été proposé ; décision du 19/12) ;
- corps : « La règle « Rapide » vise {modèle}, qui n’est pas dans les modèles proposés. En attendant, Auto utilise {modèle de repli}. » Le repli réel est toujours nommé ;
- actions, dans l'encart : un menu « Remplacer par… », qui liste les modèles proposés, puis le bouton « Remplacer », qui l'applique tout de suite avec un toast « Règle « Rapide » mise à jour » ; et un bouton « Voir la règle », qui fait défiler jusqu'à la ligne et la met en évidence 2 s ;
- avec plusieurs règles orphelines : « 2 règles d’Auto visent un modèle qui n’est pas proposé », et une ligne avec menu par règle ;
- l'alerte disparaît dès qu'aucune règle n'est orpheline.

## Recette prévue

Chaque point est vu à 1440 et 390 px, en clair et en sombre, sur des données fictives. Pour r103, on n'utilise que de fausses clés, avec le faux Supabase et une adresse `api.example.com`.

## r105 · D23 : une seule langue, le français. Inventaire des entrées de traduction et de langue

Décision du propriétaire (D23, main 0b82428d) : pas de traduction, l'interface et les démos sont en français. `translate_demo` est abandonné. On **cache** les entrées dans l'interface et on **garde le code**, comme pour les textes anglais (D22). Inventaire fait sur `claude/dev-mvp` à 132ae83e (fichiers, clés de `fr.json`, outils de l'agent).

| # | Endroit | Entrée | Décision | Pourquoi |
| --- | --- | --- | --- | --- |
| 1 | Éditeur, menu ⋯ de l'en-tête (`EditorPage.tsx`, `ai.translate.menu`) | « Traduire la démo… », qui ouvre `TranslateDialog` | **Cacher** | C'est la porte d'entrée de la traduction. |
| 2 | Assistant, commandes `/` (`SlashCommands.tsx`) | `/traduire` | **Cacher** | Même fonction. La liste des commandes ne doit pas la proposer. |
| 3 | Agent, outils exposés au modèle (`agent-tools.json`) | `translate_texts`, `translate_demo` | **Cacher** (ne plus les déclarer au modèle) | Sans l'outil, l'agent ne peut pas traduire. S'il est sollicité, il refuse poliment : « La traduction n’est pas proposée : TutoClick fonctionne en français. » |
| 4 | Agent, `set_player_settings` (`agent.act.field.language`) | Champ « Langue du lecteur » | **Cacher** (retiré des champs que l'outil accepte) | Le lecteur est en français. |
| 5 | Réglages de la démo, rubrique « Langue et étiquettes » (`SettingsTab.tsx`) | Menu « Langue de la démo » | **Cacher**. La rubrique devient « Étiquettes », avec l'icône `tags` à la place de `languages`. | Une démo est toujours en français. Une ancienne démo réglée en anglais garde sa valeur enregistrée, mais on ne la montre ni ne la modifie plus. |
| 6 | Voix off, onglet IA (`VoiceGenerate.tsx`, `editor.voice.language`) | Menu « Langue » de la synthèse | **Cacher**. La synthèse est en français. | Plus de choix de langue. |
| 7 | Voix off, choix de la voix (`ai.voice.picker.langChip`) | Puce « Langue : … » des voix | **Cacher**. On ne liste que les voix françaises. | Sans choix de langue, la puce n'apporte rien. |
| 8 | Partager › Diffuser › Intranet (`DistributeIntranet.tsx`) | « Langue de l’interface » (et l'option « Langue de la démo ») | **Cacher** | Le bouton pop-up est en français. |
| 9 | Exporter (`ExportOptions.tsx`, `export.lang`) | « Langue du document » (Français / Anglais) | **Cacher**. Le PDF est déclaré `lang="fr"`. | L'aide « titre et langue du document renseignés » reste juste : c'est l'accessibilité du PDF. |
| 10 | Paramètres › Espace (`WorkspaceSettings.tsx`, `workspace.defaultLang`) | « Langue des nouvelles démos » (Bientôt) | **Cacher**, avec son titre « Langue et région » si le bloc devient vide | La fonction ne viendra pas. |
| 11 | Paramètres › Assistance IA (`ai.settings.sub`) | « …textes, traductions et suggestions… » | **Garder, texte corrigé** : « Propositions de textes et suggestions dans l’éditeur. Rien n’est appliqué sans votre validation. » | Le réglage reste ; seul le mot « traductions » est faux. |
| 12 | Console › Modèles IA (`console.ai.fn…translate`, `consoleAi.ts`) | Ligne de fonction « Traduction » et mention « traduction » dans la description d'un fournisseur | **Cacher** la ligne de fonction, et retirer le mot de la description | Il n'y a plus de traduction à router. Les réglages déjà enregistrés pour cette fonction restent en base. |
| 13 | Analytics › Segments (`analytics.adv.seg.f_lang`) | Critère « Langue » du visiteur | **Garder** | C'est la langue du navigateur du visiteur, une donnée d'audience, et pas une traduction. |
| 14 | Voix off, sous-titres IA (`ai.captions.language`) | « Langue détectée : … » | **Garder** | C'est une information sur l'audio importé : elle signale un audio qui ne serait pas en français. |
| 15 | Profil (`profile.uiLanguage`) et connexion (`auth.changeLanguage`) | « Langue de l’interface », « Changer de langue » | **Déjà cachés** (D22) | Aucune entrée visible ; à vérifier en recette. |
| 16 | Lecteur (`apps/player/src/Player.tsx`, bouton `p-lang`, icône `globe`) | Bouton de la barre du lecteur qui bascule entre français et anglais | **Cacher** (corrigé le 19/12, constat r118 : je l'avais d'abord manqué) | C'est la seule entrée de langue vue par **tous les visiteurs**. Le lecteur reste en français. |
| 17 | Extension (`apps/extension`) | Aucun réglage de langue | **Rien à faire** | Aucune entrée trouvée. |

Règles :
- **Cacher, c'est ne pas rendre.** Pas d'entrée grisée « Bientôt », pas de lien mort. Les clés de `fr.json` et le code restent.
- **Historique et cartes de l'agent.** Les libellés `translate_texts` déjà présents dans un historique restent lisibles (« 12 textes traduits en anglais ») : on ne réécrit pas le passé.
- **Copies traduites déjà créées.** Elles restent des démos normales. On ne touche ni à leur contenu, ni à leur nom.

Recette : à 1440 et 390 px, en clair et en sombre, aucune des entrées 1 à 10, 12 et 16 n'est visible. Le texte de l'entrée 11 est corrigé. Les entrées 13 et 14 sont toujours là. Demander « traduis la démo en anglais » à l'agent donne le refus poli de l'entrée 3. Ordre : après r104 et avant r103.
