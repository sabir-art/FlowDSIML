# Orbe, état « Mouvement », option A : spec de livraison

> **Validée le 12/12 (décision D19)** : option A retenue. À livrer par le dev (popup : lot 3, orbe : lot 4), puis recette UX. Français seulement (D5 révisée).

Maquette : `livraison-orbe-a.png` (assistant, voix off et mouvement réduit, en clair et en sombre). Planche de décision : `orbe-mouvement-options.png`. Proposition d'origine : `../orbe-v4-integration/mouvement/proposition.md`.

## 0. Point de départ

La partie lecteur est **déjà dans le code** depuis le 30/11 (85334154 et 8347fa61, `cueMoving` dans `apps/player/src/PlayerOrb.tsx`). Elle déclenche Mouvement :

- au changement d'écran (étape suivante ou précédente, page du Sandbox), seulement après 150 ms sans voix ;
- quand le visiteur glisse l'orbe ;
- quand l'orbe s'écarte d'une zone cliquable.

Aujourd'hui, l'app correspond donc à **l'option B**. L'option A y ajoute deux moments, côté auteur.

## 1. Nouveaux déclencheurs

| Où | Événement | Suite d'états |
| --- | --- | --- |
| Assistant | Une action modifie la démo : le texte `agent.act.running.*` s'affiche (« Traduction des textes… », « Remplacement de la capture… », « Génération de la voix off… ») | Réflexion → **Mouvement** tant que l'action tourne → Réflexion si une réponse est attendue (orbe v4 §4), puis Parole (la réponse) ou Arrêt |
| Voix off | « Générer toute la démo », au passage d'une étape à la suivante | Réflexion pendant qu'une voix se génère → **Mouvement** 0,6 s → Réflexion (voix suivante) → … → Arrêt à la fin |

Ces moments sont écartés : l'assistant qui lit les étapes (c'est Recherche), et l'auteur qui change d'étape lui-même, panneau ouvert (l'orbe bougerait sans arrêt).

Arbitrage du 13/12 (option A du chef) : à la fin de l'action, l'orbe ne garde pas Mouvement en attendant la réponse du modèle. Il repasse en Réflexion, ce qui est vrai : l'app attend la réponse. Mesuré par le dev : Mouvement de 830 à 930 ms pour une action de 900 ms, puis Réflexion, puis Arrêt.

## 2. Règles de durée (les mêmes que dans le lecteur)

- Mouvement dure **0,6 s au moins, 4 s au plus** par événement. Au-delà de 4 s (une action longue), l'orbe repasse en Réflexion jusqu'à la fin de l'action.
- Il n'y a jamais de Mouvement de quelques millisecondes. Une action finie en moins de 150 ms n'en déclenche pas.
- **La Parole passe avant** : si la réponse s'affiche, l'orbe passe aussitôt en Parole.
- Le branchement passe par le même point d'entrée que le lecteur (`cueMoving`, ou son équivalent dans le composant `<Orbe>` de l'app). Pas de deuxième chemin.
- La pastille d'icône `arrow-right-left` n'apparaît que dans le lecteur. Dans l'assistant et la voix off, l'orbe n'a pas de pastille, comme aujourd'hui.

## 3. Clavier et lecteurs d'écran

- Dans l'assistant et la voix off, l'orbe reste **`aria-hidden`** et ne prend pas le focus (spec orbe v4, §5). Rien ne change au clavier.
- L'état est déjà annoncé par les textes existants, dans leur `role="status"` : `agent.act.running.*` pour l'assistant, `agent.voice.progress` (« 3 sur 8 · environ 1 min ») pour la voix off. Aucune annonce n'est ajoutée pour Mouvement, pour ne pas doubler la lecture.
- Le focus de l'auteur ne bouge pas pendant Mouvement : l'orbe n'est jamais déplacée vers un élément ni par-dessus.

## 4. Mouvement réduit

- Avec `prefers-reduced-motion: reduce`, l'orbe **ne se déplace pas et ne s'incline pas**. Seul son éclairage change, comme dans le lecteur (drapeaux de la v4 : déplacement nul, écrasement nul).
- Le seuil de 150 ms devient 250 ms, comme dans le lecteur.
- Le texte d'état, déjà visible, dit ce qui se passe.

## 5. Textes

**Aucun nouveau texte.** Les textes utilisés existent déjà dans `apps/web/src/locales`. Ils sont repris dans `microcopy.md` §6.

| Clé | FR | EN |
| --- | --- | --- |
| `agent.act.running.translate_texts` | Traduction des textes… | Translating the texts… |
| `agent.act.running.replace_capture` | Remplacement de la capture… | Replacing the capture… |
| `agent.act.running.generate_voice` | Génération de la voix off… | Generating the voice-over… |
| `agent.voice.progressLabel` | Génération de la voix off | Voice-over generation |
| `agent.voice.progress` | {{n}} sur {{total}} · environ {{d}} | {{n}} of {{total}} · about {{d}} |

## 6. Si le propriétaire choisit B (lecteur seulement)

**Rien à livrer** : c'est le comportement actuel. Il suffit de mettre à jour le §4 de `../orbe-v4-integration/spec.md`. Pour l'assistant et la voix off, la ligne « États non utilisés » garde « Mouvement ». Les deux déclencheurs du §1 pourront être ajoutés plus tard, sans reprise.

Si le choix est C (pas de Mouvement), il faut au contraire retirer les appels à `cueMoving` du changement d'écran. Le glissement et l'écart de la zone cliquable pourront garder Mouvement, puisque c'est une réponse directe à un geste : à confirmer avec le propriétaire.

## 7. e2e proposés (option A)

1. Assistant : pendant une action de plus de 150 ms, l'orbe a `data-state="moving"`. Ensuite, il passe en `thinking` (réponse attendue), `speaking` ou `stopped`, et finit en `stopped`. Une action plus courte que 150 ms ne passe jamais par `moving`.
2. Voix off, « Générer toute la démo » sur 3 étapes : la suite des états est `thinking → moving → thinking → moving → thinking → stopped`. Chaque `moving` dure 0,6 s au moins.
3. Mouvement réduit : le moteur de l'orbe expose un déplacement nul et un écrasement nul pendant `moving`.
4. L'orbe reste `aria-hidden` et hors de l'ordre de tabulation dans les deux panneaux.
