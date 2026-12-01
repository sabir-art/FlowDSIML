# Orbe v4 : intégration dans le produit (spec courte pour le dev)

Planche : `planche-integration-orbe-v4.png`. **À montrer au client avant tout code.** Captures détaillées dans `captures/`.

La planche est faite sur les vrais écrans (`claude/dev-mvp` 083e5d9, faux backend, données fictives), en clair et en sombre. L'orbe y est réelle : ce sont des rendus de `docs/ux/orbe-v4/orbe-v4.html` (main 63c97b9d) obtenus avec son API de test (`__orbe.manual`, `setState`, `setLook`, `advance`).

Décisions du client, reprises telles quelles :
- fond sombre : l'orbe d'origine ;
- fond clair : Médaillon (B), Aura (C, par défaut) ou Nacre (D), au choix ;
- mouvement tel que livré, écrasement de 5 % compris.

Le §7 de `specs/l62-voix-off.md` (orbe v1 en canvas 2D, 3 cartes radio, couleurs du thème) est **remplacé** par ce document.

## 1. Composant unique `<Orbe>`

- **Base** : le code de `orbe-v4.html`, sorti en module : scène, matériaux, `step()`, états, affichages et mouvement réduit. L'interface de démonstration (grille d'états, boutons) n'est pas reprise.
- **Props** :
  - `state` : `stopped | connecting | listening | moving | receiving | thinking | searching | speaking | paused | error` ;
  - `look` : `B | C | D` ;
  - `dark` : booléen ;
  - `size` : diamètre du globe en px ;
  - `level()` : fonction qui rend un niveau de 0 à 1, branchée sur `voiceSrc` ou `userSrc` dans `step()`.
- **Canvas** : il fait 1,67 × `size` pour laisser le halo respirer, et il est centré sur le globe. Les clics ne comptent que sur le globe (`pointer-events` sur un disque de `size`). Le parent ne doit pas rogner le halo (`overflow: visible`).
- **three.js** :
  - il passe par npm (`three@0.160`) et il est empaqueté avec l'app. Pas de CDN dans le produit ;
  - import dynamique, chargé seulement quand un orbe s'affiche (dans le lecteur : seulement si `voice.player === 'orb'`) ;
  - budget : 200 Ko gzip au plus pour le morceau chargé à la demande, à mesurer au build.
- **Performances** :
  - **un seul canvas WebGL vivant à la fois** par page ;
  - pixel ratio plafonné à 2 ;
  - aucune boucle d'animation quand l'onglet est caché, ni quand l'orbe sort de l'écran (`IntersectionObserver`) ;
  - libération de la géométrie, des matériaux et du renderer au démontage (comme `pagehide` dans la v4).
- **Image fixe** : sous 28 px, et pour les vignettes des listes, on affiche une image fixe, sans canvas : PNG de 18 px en @2x, un par affichage (B, C, D), rendus depuis la v4.
- **Repli sans WebGL**, ou si three.js ne se charge pas : le globe CSS de la v4 (`.fallback`), fixe. Le bouton, le nom accessible, l'icône d'état et la pastille fonctionnent. Aucune erreur dans la console.
- **Mouvement réduit** : le comportement de la v4 (`prefers-reduced-motion`), sans rien ajouter.

## 2. Où il apparaît, et à quelle taille

| Place | Taille du globe | Position | Rôle |
| --- | --- | --- | --- |
| Lecteur publié, style « Orbe » (r028), à 600 px et plus | 72 px | Fixe, en bas à droite. Le bord du globe est à 24 px du bord droit, et le globe est centré sur la hauteur de `.p-controls`. | Bouton (lecture et pause) |
| Lecteur sous 600 px | 48 px | À 16 px du bord droit. Il est centré sur la ligne `.p-voice-cc`, qui prend `margin: 6px 76px 0 16px`. Sans sous-titres, il se place juste au-dessus de `.p-controls` (8 px). | Bouton |
| Assistant, état vide | 96 px | Centré au-dessus de `.ai-as-starters`, avec dessous « Que voulez-vous améliorer dans cette démo ? » (600, 15 px). | Décoratif |
| Assistant, dès le 1er message | 28 px | Dans `.ed-tool__head`, avant le titre (écart de 10 px). Le grand orbe disparaît. | Décoratif |
| Voix off, carte « Voix en place » | 36 px | À la place de `.vo-card__icon`. Le bouton Écouter (`.vo-play`) ne change pas. | Décoratif |
| Voix off, enregistrement | 36 px | Dans `.vo-aud--rec`, juste après le bouton Arrêter. La rangée de points est raccourcie d'autant. | Décoratif |
| Vignettes (listes, Profil) | 18 px | Image fixe | — |

**Un seul orbe visible par écran.** L'assistant et la voix off sont deux panneaux exclusifs. Dans la voix off, l'orbe de la carte se masque pendant l'enregistrement.

## 3. Réglage Médaillon, Aura ou Nacre

- **Pour les visiteurs, dans la démo** : Voix off › Pour toute la démo.
  - La liste « Lecteur audio » existante gagne une 3e option, « Orbe ». Les options deviennent Bulle, Barre du lecteur et Orbe.
  - Si Orbe est choisi, une ligne **« Sur fond clair »** (icône Lucide `sun`) s'ajoute juste dessous. C'est la même liste `fd-sel` : Médaillon, Aura (« par défaut » en petit sous le nom) et Nacre, chacun avec sa vignette de 18 px.
  - Cette ligne disparaît avec Bulle ou Barre.
  - Manifeste :
    - `voiceSettingsSchema.player: z.enum(['bubble','bar','orb'])` ;
    - `orbLook: z.enum(['medallion','aura','pearl']).default('aura').catch('aura')`.
  - Dans le lecteur : l'orbe d'origine si le lecteur est en sombre, sinon l'affichage `orbLook`.
- **Pour moi, dans l'app** : Paramètres › Profil › Préférences, juste sous « Apparence ».
  - Ligne **« Orbe sur fond clair »**, avec l'aide « Assistant et voix off, quand l'interface est claire. ».
  - Même contrôle segmenté que le thème (`segmented theme-switch stg-seg`, `role="radiogroup"`) : Médaillon, Aura, Nacre, avec les vignettes à la place des icônes. Aura est sélectionné par défaut.
  - La valeur est enregistrée avec les préférences du profil (`orbLook`, même valeurs). Elle s'applique tout de suite, sans « Enregistrer », comme le thème.
  - En thème sombre, la ligne reste visible, mais l'orbe affichée est celle d'origine.

## 4. États branchés sur le produit

Un état ne s'allume que sur un vrai événement. Les transitions sont celles de la v4.

| Place | État | Déclencheur |
| --- | --- | --- |
| Lecteur | Arrêt | Voix pas encore lancée (attente du premier clic, son coupé) ou terminée (`ended`) |
| | Connexion | `waiting` ou `loadstart` sans `canplay` **au-delà de 300 ms** (sinon on reste dans l'état précédent) |
| | Parole | `playing`. Le niveau vient d'un `AnalyserNode` sur l'élément audio (RMS), branché sur `voiceSrc` |
| | Pause | `pause` déclenchée par le visiteur (clic, K). Pastille avec l'icône Lucide `pause` |
| | Mouvement | Le visiteur glisse l'orbe. La position est gardée pour la session. Si la zone cliquable de l'étape passe sous l'orbe, l'orbe glisse seul en bas à gauche. |
| | Erreur | `error` sur l'audio. Infobulle « Voix indisponible pour cette étape. » ; les sous-titres restent |
| Assistant | Arrêt | Au repos |
| | Réception | Message envoyé : accusé pendant 400 ms, puis Réflexion |
| | Réflexion | Tant que la réponse est attendue (« Réponse en cours… ») |
| | Recherche | Le serveur lit les étapes de la démo. Si l'API ne le signale pas, on reste en Réflexion |
| | Parole | La réponse s'affiche, puis 1,2 s, puis Arrêt |
| | Erreur | Échec (limite, 503, coupure), avec le message existant |
| Voix off | Arrêt | Voix en place, au repos |
| | Écoute | Enregistrement au micro. Le niveau vient du flux du micro, branché sur `userSrc` |
| | Pause | Enregistrement ou écoute en pause |
| | Réception | Après « Arrêter l'enregistrement », pendant l'envoi du fichier |
| | Réflexion | Génération de la voix (onglet Générée) ou « Transcrire la voix » |
| | Parole | Écoute avec le bouton Écouter (niveau de l'audio) |
| | Erreur | Micro refusé, génération échouée, fichier illisible |

États non utilisés :
- dans le lecteur : Écoute, Réception, Réflexion et Recherche ;
- dans l'assistant : Connexion, Écoute, Pause et Mouvement ;
- dans la voix off : Connexion, Recherche et Mouvement.

## 5. Interactions et accessibilité (lecteur)

- **Bouton** : l'orbe est un `role="button"` qui prend le focus, avec un `aria-pressed`. Son nom suit l'état :
  - « Écouter la voix off » ;
  - « La voix off parle — mettre en pause » ;
  - « Voix off en pause — reprendre la lecture » ;
  - « Voix indisponible pour cette étape », avec `aria-disabled`.
- **Clavier** : Entrée et Espace lancent la lecture ou la mettent en pause. K et M restent ceux du lecteur. Le focus visible est celui du lecteur (2 px).
- **Pastille au survol ou au focus** : elle s'ouvre à gauche de l'orbe, avec un écart de 8 px et 36 px de haut. Elle reprend la ligne audio existante, sans son bouton de lecture ni son onde : le temps « 0:01 / 0:02 », puis Sous-titres (C).
- **Icône d'état** : une pastille de 26 px en bas à droite du globe, avec une icône Lucide (Pause en pause). L'état n'est jamais porté que par la couleur.
- **Assistant et voix off** : l'orbe est `aria-hidden`. Les états sont déjà annoncés par les textes existants (`role="status"` « Réponse en cours… », groupe « Enregistrement en cours »).
- **Contraste** : il ne s'applique pas au globe, qui est décoratif et doublé d'un nom et d'une icône. La pastille suit les règles du lecteur.
- **Clignotement** : 0 flash mesuré sur la v4 (`flicker-v4.js`). À rejouer sur le composant intégré.

## 6. Textes

| Clé (proposée) | FR | EN |
| --- | --- | --- |
| `editor.voice.playerOrb` | Orbe | Orb |
| `editor.voice.orbLight` | Sur fond clair | On light backgrounds |
| `orb.look.medallion` | Médaillon | Medallion |
| `orb.look.aura` | Aura | Aura |
| `orb.look.pearl` | Nacre | Pearl |
| `orb.look.default` | par défaut | default |
| `settings.profile.orbLook` | Orbe sur fond clair | Orb on light backgrounds |
| `settings.profile.orbLookHelp` | Assistant et voix off, quand l'interface est claire. | Assistant and voice-over, when the interface is light. |
| `ai.assistant.emptyTitle` | Que voulez-vous améliorer dans cette démo ? | What would you like to improve in this demo? |
| `player.orb.play` | Écouter la voix off | Play the voice-over |
| `player.orb.pause` | La voix off parle — mettre en pause | Voice-over playing — pause |
| `player.orb.resume` | Voix off en pause — reprendre la lecture | Voice-over paused — resume |
| `player.orb.error` | Voix indisponible pour cette étape. | Voice-over unavailable for this step. |

## 7. e2e proposés

1. Le réglage `player: 'orb'` et `orbLook` est enregistré. Le lecteur affiche l'orbe avec le bon affichage en clair, et l'orbe d'origine en sombre.
2. Le nom accessible de l'orbe change entre lecture et pause. Au clavier : focus, Entrée, K et M.
3. Avec WebGL coupé (ou three.js bloqué), le globe CSS s'affiche, le bouton marche, et la console reste sans erreur.
4. En mouvement réduit, la v4 expose ses drapeaux : `probe()` rend un déplacement nul et un écrasement nul.
5. Un seul canvas WebGL par page. Aucune boucle quand l'onglet est caché.
6. À 390 px, l'orbe ne chevauche ni la barre ni les sous-titres.
7. Profil : « Orbe sur fond clair » est enregistré et s'applique à l'assistant (état vide) sans recharger la page.
8. Voix off : pendant l'enregistrement, l'orbe est en Écoute (attribut `data-state` sur le composant), puis en Réception après Arrêter.
