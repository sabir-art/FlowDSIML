# Audit clavier · app réelle · 09/12/2026

Branche dev `claude/dev-mvp` à cbf1b090, faux Supabase, données fictives. Les 108 écrans de `a11y.e2e.cjs`, à 1 440 px, en clair et en sombre (216 passages).

Méthode :
- 70 Tab par écran, en mesurant l'indicateur de focus : écart de style entre l'état focalisé et l'état non focalisé, contraste de l'indicateur, élément visible ou recouvert, sortie de la fenêtre modale ;
- puis Échap : fermeture et retour du focus ;
- puis les raccourcis de l'éditeur et de la liste des Démos.

Les résultats bruts ont été vérifiés un à un sur les captures. Le tableau ne garde que ce qui se voit.

Planche : `audit-clavier-2026-12-09.png` (les numéros renvoient au tableau).

## Écarts, par impact puis par taille

| # | Écart | Règle | Où | Fichier probable |
|---|---|---|---|---|
| 1 | **Case cochée et interrupteur activé : focus invisible.** L'anneau prune intérieur de 2 px se pose sur un fond prune : rien ne change, sauf un léger assombrissement de l'interrupteur. | §11.4, WCAG 2.4.7 | Environ 15 écrans : Sécurité, Notifications, Assistance IA, Glossaire, Centre de formation, Page publique, Export PDF, Quiz, Diffuser, nouvelle alerte, accès au dossier | `styles/maquette.css` (`.switch input:focus-visible + span`), `pages/settings/settings-options.css:88`, styles des cases |
| 2 | **Le focus passe sous un panneau qui le cache.** Avec le tiroir d'aide ouvert, 17 arrêts de Tab de la page Démos tombent sous le tiroir. Avec Suggestions ouvert, tout l'inspecteur reste dans l'ordre de Tab, caché derrière le panneau. | WCAG 2.4.11 (focus non masqué) | Démos · aide ; Éditeur · Suggestions | `help/HelpDrawer.tsx` (réserver la place ou décaler le contenu) ; `assistant/SuggestionsPanel.tsx` (inspecteur caché = `inert`) |
| 3 | **Pas de lien d'évitement hors de la coque.** L'éditeur a plus de 10 contrôles avant le contenu. Le Quiz n'a pas non plus de `#main`. | WCAG 2.4.1, §11 (coque) | Éditeur, Analytics, Leads et Visiteurs d'une démo, Présentateur, Quiz | `pages/editor/EditorPage.tsx`, en-tête des vues d'une démo (`pages/demo/`), `pages/present/`, `pages/editor/quiz/QuizEditorPage.tsx` |
| 4 | **Focus perdu (il tombe sur la page) après une action ou une fermeture.** Il devrait revenir à l'élément d'origine. | MODAL-01, WCAG 2.4.3 | Générer avec l'IA : après « Proposer les étapes », puis après Échap ; Traduire : après « Préparer la traduction », et Échap rend « Étape » au lieu de « Plus d'options » ; Flouter des zones : Échap ; barre Rechercher (Ctrl F) : Échap ; Diffuser ouvert par l'adresse : Échap (focus attendu sur le titre de la page) | `assistant/GenerateDialog.tsx`, `assistant/TranslateDialog.tsx`, `pages/editor/panels/BlurPanel.tsx`, `pages/editor/FindBar.tsx`, page Diffuser |
| 5 | **Le premier Tab part du milieu de la page.** Il part du bloc Sources : le lien d'évitement et la navigation sont sautés. Sur Analytics d'une démo, le 2ᵉ Tab tombe ensuite sur la page. Le focus est sans doute resté sur un élément de chargement retiré. | WCAG 2.4.3 | Analytics, Analytics d'une démo | `lib/routeFocus.tsx`, squelette de chargement d'Analytics |
| 6 | **Élément sélectionné : aucun changement au focus.** L'anneau est effacé par l'état sélectionné, ou bien il est identique à la sélection. | §11.4 | Onglets de statut « Toutes · 24 » et bascule Grille / Liste des Démos ; étape sélectionnée de la liste des étapes | `styles/app/pages.css:22-58` (`.segmented`), barre de statut de `pages/demos/DemosPage.tsx`, `pages/editor/shell-etapes.css` (`.step:focus-visible`) |
| 7 | **Boutons remplis roses : focus peu visible.** Le fond s'assombrit et un trait de 1 px couleur de surface apparaît. En sombre, le contraste avec l'état normal est inférieur à 3:1. | §11.4, WCAG 2.4.13 (indicatif) | Publier (éditeur, sombre), Présentateur « Suivante », Télécommande « Se connecter » | `styles/maquette.css` (`.btn-primary:focus-visible`), `pages/present/presentateur.css`, page Télécommande |
| 8 | **Anneau du hotspot sur le canevas à 2,85:1.** C'est presque conforme. | §11.4 | Éditeur (hotspot) | `pages/editor/canvas-scene.css` |

## Conforme

- **Échap** ferme toutes les fenêtres modales, et le focus revient à l’élément d’origine dans 20 cas sur 29 (les 9 autres sont au n° 4). Sur un bouton qui affiche une info-bulle, le premier Échap ferme l'info-bulle et le second ferme la fenêtre : c'est voulu (WCAG 1.4.13).
- **Pièges** : aucune sortie du focus hors d'une fenêtre modale sur les 216 passages. La boucle de Tab revient bien au début.
- **Raccourcis** : « ? », F1, Alt C, Z et Ctrl K ouvrent leur cible, et Échap rend le focus à l'élément d'origine (sauf Ctrl F, au n° 4). « ? » tapé dans un champ n'ouvre rien.
- **Lien d’évitement** sur tous les écrans de la coque : c'est le premier Tab, il est visible et il mène à `#main`.
- **Ordre** : aucun `tabindex` positif.

## Règle proposée pour les n°s 1, 6 et 7 (§11.4)

La règle « trait prune intérieur, rien à l'extérieur » ne marche pas sur un contrôle déjà prune ou rose : case cochée, interrupteur activé, élément sélectionné, bouton principal. Pour ces contrôles : **anneau extérieur de 2 px à la couleur `--fd-color-focus`, décalé de 2 px**, en clair comme en sombre. Les autres contrôles gardent la règle actuelle.
