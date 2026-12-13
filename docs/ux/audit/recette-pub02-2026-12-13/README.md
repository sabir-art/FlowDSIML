# Recette du 13/12 : lot 7 bis, PUB-02 — claude/dev-mvp dc7c9af9..169ee1ab

- Référence : spec 8665a118.
- Testé dans l'app locale, faux backend, données fictives.
- `pub-02.e2e` 31/31 et `d20` 18/18, en clair et en sombre : 98 contrôles réussis (`e2e.txt`). J'ai ajouté une capture à chaque contrôle.

**Verdict : OK.**

| Point | Résultat |
|---|---|
| Vue étroite, brouillon (`etroite-390-brouillon.png`) | Publier en action principale et en premier, puis Voir la démo et Partager. Empilés à 390 px, cibles de 44 px. axe vert |
| Après la publication | Message affiché, Publier disparaît, le focus va sur « Voir la démo » (390 et 768 px) |
| Publiée avec des modifications / à jour | « Publier les modifications » en secondaire / pas de Publier |
| Lecteur | Pas de Publier, ni dans la vue étroite, ni dans Partager |
| Fenêtre de publication | Plein écran à 390 px, action principale au-dessus d'Annuler. axe vert |
| Point d'entrée unique | Partager › Publier ouvre la fenêtre à 1 440 et à 390 px. Depuis Statistiques, c'est un lien vers `?publier=1` : la fenêtre s'ouvre et le paramètre quitte l'adresse |
| Diffuser, brouillon | Encart « Publiez la démo pour la diffuser. » avec Publier, canaux inactifs avec la raison. Après la publication, l'encart part et les canaux s'activent |
| PLAN-01 à 390 px | Limite atteinte : alerte en tête, bouton désactivé avec la raison |
| Pas de bouton mort | Chaque « Publier » visible a été essayé (éditeur large, vue étroite, Partager large et étroit, Diffuser, Statistiques) : chacun ouvre la fenêtre |
| D20 §5 à 390 px (`d20-390.png`) | Fenêtre par domaine en plein écran, « @ml-exemple.example » d'un seul tenant dans le titre et le bouton. axe vert |
| Toast (`toast-domaine.png`) | « @ml-exemple.example. » passe à la ligne d'un seul bloc |

**Petites remarques (P3, sans bloquer)**
1. **Bouton « Publier pour  @ml-exemple.example »** : il y a deux espaces avant « @ » (`d20-390.png`). Le `<span>` du domaine ajoute un espace ou une marge, en plus de l'espace du texte. Il n'en faut qu'une.
2. **Vue étroite à 768 px** (`etroite-768-sombre.png`) : Publier et Voir la démo sont sur la première ligne, Partager seul sur la seconde. Mieux : les trois sur une ligne s'ils tiennent (`flex-wrap` avec un `gap` plus serré), sinon empilés comme à 390 px.
3. **Non vérifié par moi** :
   - Leads et Visiteurs : l'e2e ne couvre que Statistiques. C'est le même bandeau, donc probablement conforme.
   - Le correctif « fermer la fenêtre ouverte depuis Diffuser ne ferme plus Diffuser » : il n'a pas de contrôle e2e dédié, c'est à confirmer à la main.
