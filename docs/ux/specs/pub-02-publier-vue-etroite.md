# PUB-02 : publier depuis la vue étroite (moins de 1 024 px)

13/12/2026 · UX · le dev a relevé ce défaut, le chef me l'a transmis. Il existait avant D20, mais il empêche de tester D20 §5 à 390 px.

## Le défaut

Sous 1 024 px, aucun chemin de l'interface n'ouvre la fenêtre de publication :
- la vue étroite de l'éditeur (`EditorNarrow`) ne propose que « Voir la démo » et « Partager » ;
- le « Publier » de Partager clique par script sur `.ed-publish`, qui n'existe que dans l'éditeur large. Le bouton ne fait donc rien : c'est un bouton mort ;
- « Diffuser » ne propose rien pour un brouillon.

## La règle

**Un bouton « Publier » ouvre la fenêtre de publication, ou il n'est pas affiché.** Jamais de bouton qui ne fait rien.

## 1. Vue étroite de l'éditeur : « Publier » parmi les actions

La rangée d'actions sous l'avis « L’éditeur s’utilise sur ordinateur » dépend de l'état de la démo, pour une personne qui a le droit de publier :

| État de la démo | Action principale | Autres actions |
|---|---|---|
| Brouillon | **Publier** | Voir la démo, Partager |
| Publiée, avec des modifications non publiées | Voir la démo | **Publier les modifications** (`share.publishChanges`), Partager |
| Publiée, à jour | Voir la démo | Partager |

- **Lecteur, ou toute personne sans le droit de publier** : pas de bouton Publier. Elle garde Voir la démo et Partager, comme aujourd'hui.
- **Une seule action principale.** Pour un brouillon, c'est Publier : depuis un téléphone, c'est ce qui reste à faire. Voir la démo passe en secondaire.
- **À 390 px** : les boutons sont empilés sur toute la largeur, l'action principale en premier, avec des cibles de 44 px.
- **Le bouton monte le même composant que l'éditeur large** (`PublishButton`, dans un `<span class="ed-publish">`). On garde donc les mêmes contrôles :
  - D20 : publication par domaine, avec la fenêtre « Publier pour les adresses @… ? » ;
  - PLAN-01 : limite de démos publiées atteinte ;
  - les points « À compléter ».
- **À 390 px, la fenêtre de publication s'affiche en plein écran** (MODAL-01, gabarit étroit) : boutons du pied sur toute la largeur, action principale au-dessus.
- **Après la publication** :
  - le message de réussite habituel s'affiche ;
  - la rangée d'actions se met à jour (Publier disparaît, Voir la démo redevient l'action principale) ;
  - le focus va sur « Voir la démo ».

## 2. Partager : plus de bouton mort

- **Un seul point d'entrée pour publier** : `requestPublish()`, fourni par la page qui accueille Partager (éditeur large, vue étroite). Partager, Diffuser et l'agent l'appellent. Ils ne cherchent plus `.ed-publish` dans la page avec `querySelector`.
  - Cela concerne aussi `AgentPanel.tsx` l. 444 et `EditorPage.tsx` l. 302.
- **Si la page ne peut pas publier sur place** (la page `/demos/:id/share` ouverte seule) : « Publier » devient un **lien** vers `/demos/:id/edit?publier=1`.
  - Cette adresse ouvre l'éditeur, large ou étroit selon l'écran, avec la fenêtre de publication déjà ouverte. Elle suit le modèle de `?distribute=1`.
  - Le paramètre est retiré de l'adresse une fois la fenêtre ouverte : la recharger ne la rouvre pas.
- **Sans le droit de publier** : pas de bouton. Le texte existant reste, par exemple « Publiez la démo pour activer le lien. », sans bouton.

## 3. Diffuser, pour un brouillon

- **En tête de la fenêtre**, un encart d'information :
  - texte existant : « Publiez la démo pour la diffuser. » (`share.publishFirst`, retouché : « Publiez la démo d’abord » devient « Publiez la démo pour la diffuser. ») ;
  - bouton **« Publier »**, qui appelle `requestPublish()` ;
  - les options de diffusion restent visibles mais inactives, avec la même raison.
- Si la personne n'a pas le droit de publier : l'encart sans bouton.

## 4. Textes

Aucun texte nouveau, sauf la retouche de `share.publishFirst`. On reprend les libellés de l'éditeur large : « Publier » et « Publier les modifications ».

## 5. Recette

1. **Vue étroite, à 390 et 768 px, en clair et en sombre.**
   - Brouillon : Publier est l'action principale. Il ouvre la fenêtre en plein écran.
   - **D20 §5 devient testable** : domaine e-mail, adresse grand public, « Rendre publique ».
   - Après la publication : la rangée se met à jour et le focus va sur « Voir la démo ».
2. **Publiée avec des modifications** : « Publier les modifications » en secondaire. **Publiée à jour** : pas de Publier.
3. **Lecteur** : jamais de Publier, ni dans la vue étroite, ni dans Partager, ni dans Diffuser.
4. **Partager › Publier** : il ouvre la fenêtre à 1 440 px (éditeur large) comme à 390 px (vue étroite). Depuis `/demos/:id/share`, c'est un lien vers `?publier=1`, la fenêtre s'ouvre, et le paramètre disparaît de l'adresse.
5. **Diffuser, brouillon** : encart avec « Publier ». Après la publication, les options deviennent actives.
6. **PLAN-01** : limite de démos publiées atteinte à 390 px, avec l'alerte en tête et le bouton désactivé avec la raison.
7. **e2e** : aucun bouton « Publier » visible sans effet. Le test clique sur chacun et vérifie qu'une fenêtre s'ouvre.
8. axe vert sur la vue étroite et la fenêtre en plein écran.
