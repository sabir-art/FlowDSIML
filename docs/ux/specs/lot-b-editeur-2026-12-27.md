# Lot B de l'éditeur : page entière, masquer une étape, corbeille de la démo

27/12/2026 · UX · demandé par le chef, dans l'ordre de développement qu'il a fixé : DEF-01, puis P2-3, puis AG3-6. Ce lot passe après les logos et le lot A.

Règles communes :
- les textes sont en français ;
- icônes Lucide seulement ;
- en clair et en sombre ;
- l'éditeur ne s'utilise que sur ordinateur, donc pas de version 390 px ;
- chaque action se fait aussi au clavier.

---

## DEF-01 — Masquer des zones sur toute la page d'une étape « Défilement »

**Le problème.** Avec l'animation « Défil. », le visiteur voit toute la page, pas seulement l'écran capturé. La fenêtre « Page entière » permet de la voir (spec bandeau-republier-recadrage §6), mais on ne peut rien y masquer.

**La décision.** La fenêtre « Page entière » devient le lieu où l'on masque ce qui est hors de l'écran capturé. On ne crée pas d'outil nouveau : on y reprend l'outil « Masquer des zones » de l'éditeur.

### 1. Ligne d'aide du panneau Étape

- Texte : « Toute la page sera visible pendant le défilement, pas seulement l’écran capturé : vérifiez-la et masquez ce qui doit l’être. »
- Lien-bouton : « Voir et masquer la page entière ». Il remplace « Voir la page entière ».

### 2. Fenêtre « Page entière »

- Titre : « Page entière ». Sous-titre : « Étape 3 · ce que le visiteur verra pendant le défilement ».
- **Barre au-dessus de l'image :**
  - « Ajouter une zone » : bouton secondaire, icône `square-dashed` ;
  - le nombre de zones : « 2 zones masquées » ;
  - à droite, le zoom (« Ajuster », 50 %, 100 %).
- **Tracer une zone :** on glisse sur l'image, comme sur le canevas. « Ajouter une zone » au clavier pose une zone de 240 × 80 px au centre de la partie visible. Les flèches la déplacent de 1 px, et de 10 px avec Maj. Ce sont des pixels de la page, pas de l'écran : le résultat ne dépend pas du zoom. Maj + Alt + flèches la redimensionnent de 10 px : droite et bas l’agrandissent, gauche et haut la réduisent. Le réglage au pixel près se fait dans « Forme et position » (décision du 27/12, avec le dev).
- **Réglages d'une zone :** un petit panneau à droite de l'image, le même que dans l'outil « Masquer des zones », sans « Appliquer à toutes les étapes ». Effet Flou · Pixels · Aplat, Intensité ou Couleur, Forme, puis « Supprimer la zone ». Les mêmes aides s'affichent, dont « Dans la forme, le texte est toujours caché… » et « Les coins hors de la forme ne sont pas masqués. ».
- **Repère de l'écran capturé :** un cadre en pointillé fin, avec l'étiquette « Écran capturé », montre où commence et finit la capture. Les zones de l'outil du canevas y sont visibles, en lecture seule : on les modifie sur le canevas.
- **Données détectées :** hors de ce lot (décision du 27/12). À la capture, l'extension masque déjà, sur l'image de la page entière, tout ce qu'elle y repère, sauf ce que l'auteur a décoché sur l'écran capturé. Elle n'enregistre pas ces repérages : il n'y a donc rien à entourer ni à compter.
- **Arrondi ou ellipse :** les coins restés hors de la forme sont hachurés, comme sur le canevas.
- **Lecture seule :** la fenêtre montre les zones, sans « Ajouter une zone » ni réglages. Le lien du panneau dit alors « Voir la page entière ».
- **Pied :** « Fermer ». Tout est enregistré au fur et à mesure, comme dans l'éditeur, avec Ctrl Z.
- **Rendu :** les zones sont incrustées dans l'image publiée de la page entière, avec le même rendu que les autres masques. L'aperçu de la fenêtre montre ce rendu exact.

### 3. Fenêtre Publier

- Sans zone hors écran : « 1 étape avec défilement : toute la page est visible · Voir ». C'est la ligne actuelle, qui ne bloque pas.
- Avec des zones : « 1 étape avec défilement : 2 zones masquées hors de l’écran · Voir ».

### 4. Recette attendue

- Des zones tracées à la souris et au clavier, en haut, au milieu et en bas d'une page de 4 000 px.
- Le rendu publié est identique à l'aperçu de la fenêtre, avec le contrôle par le vrai texte et une zone témoin, comme pour les masques v3.
- axe à 0, en clair et en sombre.

---

## P2-3 — Masquer une étape

**Le besoin.** Garder une étape dans la démo, par exemple pour une autre version, mais ne pas la montrer au visiteur, sans la supprimer.

### 1. Où et comment

- **Menu ⋯ de l'étape :** « Masquer l’étape » (icône `eye-off`, raccourci Ctrl Maj H, ⌘ Maj H sur Mac). Sur une étape masquée, l'entrée devient « Afficher l’étape » (icône `eye`, même raccourci).
- **Plusieurs étapes sélectionnées :** reporté. La liste des étapes n'a pas encore de sélection multiple ; ce sera un lot à part (masquer, supprimer, déplacer, dupliquer).
- **Toast :** « Étape 4 masquée. » ou « Étape 4 affichée. », avec « Annuler ». Ctrl Z marche aussi. Le raccourci agit quand le focus est sur la vignette, comme Ctrl D ou Suppr, et figure dans la fenêtre des raccourcis.
- **Il reste au moins une étape visible.** Sur la dernière étape visible, l'entrée est en `aria-disabled`, avec la raison en infobulle et dans `aria-describedby` : « Au moins une étape doit rester visible. »

### 2. Dans l'éditeur

- **Vignette :** opacité de 50 %, et badge « Masquée » avec l'icône `eye-off`, en haut à gauche de la vignette.
- **Nom accessible de la vignette :** « Étape 4, Écran 4, masquée ».
- **Numérotation :** les étapes gardent leur numéro dans l'éditeur, pour ne pas perdre ses repères. L'étape masquée reste « 4 ».
- **Canevas :** une étape masquée s'édite normalement. Sous l'en-tête de l'étape, une ligne grise avec l'icône `eye-off` dit : « Étape masquée : le visiteur ne la voit pas. · Afficher l’étape ».

### 3. Pour le visiteur

- Le lecteur saute l'étape. La progression ne la compte pas : « Étape 3 sur 7 » s'il y a 8 étapes dont 1 masquée.
- Un bouton, une branche ou un hotspot qui mène à une étape masquée mène à l'étape visible suivante.
- Un chapitre dont toutes les étapes sont masquées disparaît du sommaire.
- **Exports :** PDF, GIF, MP4, SCORM et hors ligne suivent le lecteur, sans les étapes masquées.
- **Analytics :** une étape masquée ne compte ni dans la complétion ni dans l'entonnoir. Ses anciennes statistiques restent dans la fiche de l'étape.
- **Aperçu de l'éditeur :** il montre ce que verra le visiteur, donc il saute l'étape lui aussi.

### 4. Publication

- Masquer ou afficher une étape modifie le brouillon : la démo passe en « Modifiée », et il faut republier.
- **Ligne de Publier,** qui ne bloque pas : « 1 étape masquée : le visiteur ne la verra pas · Voir ».
- **Bilan :** si une étape mène directement à une étape masquée (bouton, branche, hotspot), une ligne d'information s'ajoute : « Le bouton « Suivant » de l’étape 3 mène à une étape masquée : le visiteur ira à l’étape 5. »

### 4 bis. Cas particuliers (réponses au dev, 27/12)

Principe : une étape masquée ne part pas en ligne du tout (ni image, ni texte, ni voix). Elle n'est pas seulement sautée.

1. **Plus d'étape visible après :** un bouton qui mène à une étape masquée mène à la fin de la démo. Ligne d'information du bilan : « Le bouton « Suivant » de l’étape 7 mène à une étape masquée : le visiteur ira à la fin de la démo. »
2. **Démo Sandbox :** « Masquer l’étape » n'est pas proposé pour l'instant (ni menu ni raccourci), car les pages y sont reliées par des liens.
3. **Contrôles de Publier :** une étape masquée incomplète ne bloque pas, et ses données repérées ne sont pas comptées.
4. **Formulaire sur une étape masquée :** ligne d'information, qui ne bloque pas : « Le formulaire de l’étape 4 ne s’affichera pas : l’étape est masquée. · Voir »
5. **Condition liée à un choix fait sur une étape masquée :** elle n'est jamais vraie, le visiteur suit « Sinon ». Ligne d'information : « La condition de l’étape 6 dépend d’un choix de l’étape 4, masquée : le visiteur ira toujours vers « Sinon ». »
6. **Vignette de la démo :** la première étape visible, sauf vignette choisie à la main. Si la vignette choisie vient d'une étape masquée, le principe s'applique : on prend la première étape visible, avec la ligne « La vignette choisie vient de l’étape 4, masquée : la démo utilisera l’étape 1. »
7. **Aperçu ouvert depuis une étape masquée :** il s'ouvre sur l'étape visible suivante.
8. **Dupliquer une démo ou une étape, enregistrer un modèle :** l'étape reste masquée dans la copie.
9. **Lignes d'information du bilan :** seulement pour les liens choisis par l'auteur (bouton, choix, règle, lien, hotspot), pas pour la simple suite des étapes : la ligne « 1 étape masquée » suffit. Textes validés : « Le choix « X » de l’étape 3 mène à une étape masquée… », « Une règle de l’étape 3… », « Un lien de l’étape 3… », et « Une condition de l’étape 6 dépend d’un choix de l’étape 4, masquée : elle ne sera jamais vraie. » quand l'étape a d'autres conditions.
10. **Toutes les étapes masquées** (après suppression de la seule visible) : contrôle bloquant « Toutes les étapes sont masquées. Affichez-en au moins une pour publier. »
11. **Différences avec la version publiée :** « 1 étape masquée », pas « supprimée ».
12. **Étape masquée :** elle n'est plus proposée comme vignette de la démo, et sa pastille « données à vérifier » disparaît.

### 5. Recette attendue

- Masquer et afficher par le menu, par le raccourci et pour plusieurs étapes. La dernière étape visible ne peut pas être masquée.
- Dans le lecteur publié, l'étape est sautée, avec « Étape n sur m » juste, la branche redirigée et le chapitre disparu.
- Les exports n'ont pas l'étape masquée.
- axe à 0, en clair et en sombre.

---

## AG3-6 — Corbeille de la démo : rétablir une étape supprimée à la main

**Le problème.** L'Historique permet de rétablir ce que l'assistant a supprimé, pendant 30 jours (AGENT-03). Une étape supprimée à la main, elle, ne se rétablit que pendant la session, par Ctrl Z. Pourtant, le serveur la garde 30 jours (`restore_step`).

**La décision.** On ne crée pas d'écran « Corbeille » à part. Les suppressions faites à la main entrent dans l'**Historique**, avec les mêmes règles que celles de l'assistant (AGENT-03 §1). Un accès direct « Étapes supprimées » les retrouve vite.

### 1. Durée de conservation

- **30 jours** après la suppression, comme pour les suppressions de l'assistant et `restore_step`. Ensuite, la suppression est définitive.
- **Sous la ligne d'historique :** « Rétablissable jusqu’au 26 janvier 2027 ». Une fois le délai passé : « Supprimée définitivement », en atténué, sans bouton.

### 2. Lien avec la publication

Une étape à la corbeille **reste en ligne jusqu'à la prochaine publication**. La version publiée est une copie à part, et ni la corbeille ni la purge à 30 jours n'y touchent.

- **Pas de fenêtre de confirmation** (décision du chef, 27/12) : la suppression reste immédiate, avec « Annuler » pendant 6 s et Ctrl Z.
  - démo jamais publiée : « Étape 4 supprimée. » · « Annuler » ;
  - démo publiée : « Étape 4 supprimée. Encore en ligne jusqu’à la prochaine publication. » · « Annuler » ;
  - une suppression annulée tout de suite (« Annuler » ou Ctrl Z) ne laisse pas de ligne dans l'Historique.
- **Ligne d'historique, tant que la démo n'a pas été republiée :** « Encore en ligne jusqu’à la prochaine publication », à côté de la date limite.
- **Fenêtre Publier :** elle compte déjà les changements. Elle affiche « 2 étapes supprimées : elles ne seront plus en ligne », avec « Voir », qui ouvre l'Historique filtré.
- **Rétablir avant la republication :** l'étape revient dans le brouillon, à sa place, et elle n'a jamais quitté la version en ligne. Publier ne la compte alors plus comme supprimée.
- **Rétablir après la republication :** elle revient dans le brouillon. Publier la compte en « 1 étape ajoutée ».
- **Purge à 30 jours sans republication :** la version en ligne garde sa copie de l'étape jusqu'à la prochaine publication. La ligne d'historique dit alors « Supprimée définitivement · encore en ligne jusqu’à la prochaine publication ».

### 3. Accès direct

- **Bas de la liste d'étapes,** seulement s'il y a au moins une étape rétablissable : un lien discret « Étapes supprimées (2) », avec l'icône `trash-2`. Il ouvre l'Historique filtré sur « Suppressions ».
- **Historique :** il gagne un filtre « Suppressions », à côté des filtres existants. Il regroupe les suppressions faites à la main et celles de l'assistant.
- **Ligne d'une suppression faite à la main :** « Étape supprimée · Écran 4 », puis « par Alice, le 27 déc. à 10:12 », avec la vignette en petit, puis « Rétablir ». Les textes, droits, cas impossibles et toasts sont ceux d'AGENT-03 §1 (« 1 étape rétablie. », « Aller à l’étape 4 »).
- **Suppression de plusieurs étapes d'un coup :** pas dans ce lot, faute de sélection multiple (SEL-M, décision du chef). La base prévoit le groupe ; l'écran viendra avec la sélection multiple : une seule ligne « 3 étapes supprimées », avec « Rétablir les 3 » et « Voir ».
- **Suppressions d'avant ce lot :** celles de moins de 30 jours apparaissent aussi dans l'Historique (décision du chef).

### 4. Hors de ce lot

Les quiz, les questions et les voix off supprimés à la main suivront la même règle dans un second temps. Ce lot ne traite que les étapes, comme demandé.

### 5. Recette attendue

- Supprimer à la main 1 étape, puis rétablir depuis l'Historique et depuis « Étapes supprimées ». Les étapes reviennent à leur place.
- Démo publiée : les étapes restent dans le lecteur jusqu'à la republication. Publier les compte, puis le lecteur ne les montre plus.
- Rétablir avant puis après la republication : Publier compte juste dans les deux cas.
- Délai passé : « Supprimée définitivement », sans bouton.
- Suppression annulée tout de suite : aucune ligne dans l'Historique. Suppression d'avant ce lot, de moins de 30 jours : présente.
- Lecteur de la démo : il voit l'Historique, sans « Rétablir ».
- axe à 0, en clair et en sombre.
