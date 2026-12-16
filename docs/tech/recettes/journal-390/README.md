# Journal des téléchargements à 390 px : date d'un bloc

Dette du 16/12 (recette UX L27 c, P3, rapport 754c509c). Sur une carte étroite, « 13 déc. · 05 h 14 » pouvait se
couper avant l'heure quand le nom était long (clé d'accès).

- La 2ᵉ rangée de la carte (`.jt-sub`) est une ligne flexible : le nom (`.jt-sub__who`) se tronque avec « … »,
  la date et l'heure (`.jt-sub__date`) ne passent jamais à la ligne.
- Les lecteurs d'écran lisent toujours « nom · date ».
- Vérifié par `e2e/journal-telechargements.e2e.cjs` (§ 9) : clé d'accès au nom long, chaque date sur la ligne du
  nom et dans la carte ; 21 vérifications en clair et en sombre.

- Recette UX 4f77ab14 (P3) : la taille d'un fichier du serveur (« 2,4 Mo ») est alignée à droite sous la pastille
  de format ; vérifié par le même e2e (écart nul entre les bords droits).

Captures : `journal-390.png` (clair), `journal-390-sombre.png` (sombre).
