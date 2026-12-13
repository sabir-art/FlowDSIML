# Recette du 13/12 : claude/dev-mvp 8acc63bf

- Testé dans l'app locale, faux backend, données fictives.
- Port 5173 : `VITE_EXTENSION_ID` fictif. Port 5175 : `VITE_AGENT=1`.
- e2e, en clair et en sombre, tous au vert :

| Suite | Contrôles réussis |
|---|---|
| agent-injection | 32 |
| carte-extension | 16 |
| menu-compte | 42 |
| theme | 25 |
| assistant-modele | 26 |

## 1. Liens Markdown, §1 bis (f1e9b5af, ff302aa0, 1c21481e, 67dd1623, 87372a37) : OK

- La fenêtre « Ajouter ce lien au texte ? » suit la maquette 1f380e52 (`agent-lien-texte*.png`) :
  - « Texte du lien : « Se connecter », dans Étape 1 · Corps de la bulle » ;
  - « Trouvée dans : … » ;
  - adresse avec le domaine en gras ;
  - focus sur Annuler.
- Une fenêtre s'ouvre par adresse. Annuler annule tout l'appel : la carte affiche « Annulée par vous », barrée, avec « Aucun texte n’a été modifié. ».
- Carte faite : « Lien ajouté au texte · domaine ». Le détail donne « « Se connecter » → adresse » pour chaque lien, puis « Confirmée par vous ».

## 2. BAS-01 et VER-01 (c3c5ef93, c0756db2) : OK

- **Thème sombre** :
  - dans la barre, c'est un interrupteur (`role="switch"`, `aria-checked` juste) en dernière entrée des utilitaires ;
  - dans l'éditeur, c'est un bouton icône à gauche d'Annuler, séparé par un trait.
- **Carte du compte** : un seul bouton, un seul arrêt de tabulation. Anneau de focus et fond quand le menu est ouvert, sur toute la carte (`compte-*.png`).
- **Version** : la ligne en bas du menu, après un filet, se copie. En local, elle affiche « Version de développement ».
- Petite remarque, sans bloquer : le nom accessible est « Menu du compte : Alice Propriétaire ». La spec demandait une virgule : « …Alice, Propriétaire ». Il suffit d'ajouter une virgule cachée visuellement (`sr-only`).
- « English » est encore dans le menu : c'est prévu, il part avec le lot 2 (D5).

## 3. EXT-CARD-01, version d'origine (dbc90096..385b37d4) : OK

- La carte, la barre réduite et le tiroir à 390 px sont conformes à la spec d'origine, en clair et en sombre (`carte-extension*.png`).
- La variante compacte (f46cba0b) viendra dans un correctif séparé.
- Petite remarque, sans bloquer : sur Démos, l'en-tête montre aussi un bouton « Installer l’extension » (onboarding, présent quand l'adresse du Store est configurée). Avec la carte et l'entrée Extension, l'invitation apparaît trois fois. À reprendre avec le correctif compact : masquer le bouton de l'en-tête tant que la carte s'affiche.

## 4. Infobulle « Assistance IA » (8acc63bf) : OK
