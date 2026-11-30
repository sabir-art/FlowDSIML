# Recette réelle : orbe v4, lot 2 (assistant et voix off), 8db72d8

**Référence** : `docs/ux/propositions/orbe-v4-integration/spec.md` (§2, §4) et sa planche d'intégration.

**Banc** :
- `claude/dev-mvp` à 8db72d8 (commits a8bb64d à 8db72d8) ;
- app lancée comme en CI, faux backend, données fictives ;
- Chromium à 1440 × 900, en clair et en sombre.

**Tests** :
- e2e `orbe-assistant-voix` : **14/14**, en sombre, et 3 fois en clair. Le tout premier passage en clair a dépassé son délai, juste après le redémarrage des serveurs (démarrage à froid) ; il n'a pas été reproduit.
- e2e `voix-off` (non-régression) : **53/53**, en clair et en sombre.
- Ma sonde dans la voix off : état de l'orbe de la carte au clic sur Écouter.

## Verdict : VERT

| Point | Verdict | Mesure |
| --- | --- | --- |
| Assistant, état vide | **VERT** | Orbe de 96 px, centré au-dessus des suggestions, avec « Que voulez-vous améliorer dans cette démo ? » (600, 15 px). Il est décoratif (`aria-hidden`). |
| Assistant, dès le 1er message | **VERT** | 28 px dans l'en-tête, 10 px avant le titre ; le grand orbe disparaît. |
| Assistant, états | **VERT** | Réception, puis Réflexion, puis Parole, puis Arrêt, dans cet ordre. Erreur en cas d'échec, avec le message existant. L'orbe est démonté quand le panneau se ferme. |
| Voix off, carte « Voix en place » | **VERT** | Orbe de 36 px à la place de l'icône de la source ; le bouton Écouter rouge ne change pas. Au repos : Arrêt. |
| Voix off, écoute | **VERT** | Mesuré au clic sur Écouter : Arrêt, puis **Parole**, puis **Pause** au 2e clic. Un seul orbe. |
| Voix off, enregistrement | **VERT** | Orbe de 36 px juste après Arrêter, en Écoute, branché sur le niveau du micro (0,24 mesuré), puis Pause. L'orbe de la carte est masqué : un seul orbe visible. |
| Voix off, Réception et Réflexion | **VERT** (code) | Le code relie bien Réception à l'envoi, et Réflexion à une génération ou une transcription (`genPhase` et `capPhase`). Je ne les ai pas vus à l'écran : le banc n'a ni la génération ni la transcription activées. |
| Affichage sur fond clair | **VERT** | En clair, la préférence du compte s'applique tout de suite ; l'e2e la règle sur Nacre pour le prouver. Sans préférence, c'est Aura (vérifié dans le code). En sombre : l'orbe d'origine. |
| Non-régression de la voix off | **VERT** | 53/53, en clair et en sombre. |

Captures (clair et `-sombre`) :
- `8db72d8-orbe-assistant-vide.png` et `8db72d8-orbe-assistant-reflexion.png` ;
- `8db72d8-orbe-voix-en-place.png` et `8db72d8-orbe-voix-enregistrement.png`.

## Hors de ce lot

- **Choix de la préférence dans Profil › Préférences** : il arrive au lot 3, d'après la planche de la popup et du Profil.

Demandes concernées : orbe v4, lot 2 (assistant 96 px puis 28 px avec ses états, voix off 36 px dans la carte et pendant l'enregistrement avec ses états, préférence « Orbe sur fond clair » appliquée, un seul orbe visible).

## Retouche du bouton Sous-titres dans la pastille, 0c1c20e : VERT

- `.p-orb-pill .p-voice-cc-btn { border-radius: 999px }` : bouton rond de 28 px.
- Marge intérieure de 4 px à droite de la pastille, que l'orbe soit à droite ou à gauche (`.is-left`) : le bouton est concentrique à la gélule.
- Activé : disque teinté et icône rose. Désactivé : pas de fond et icône grise.
- Pastille toujours entière (de 1062 à 1176 px, bouton visible).
- e2e `orbe-lecteur` : 26/26, avec les nouveaux contrôles du bouton rond.

Capture (vrai lecteur, zoom ×3) : `0c1c20e-pastille-sous-titres-rond.png`.
