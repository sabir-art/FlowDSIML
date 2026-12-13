# Recette du 13/12 : lot 7, D20 — claude/dev-mvp bf2494f1..dc7c9af9

- Référence : spec 4187021a.
- Testé dans l'app locale, faux backend, données fictives.
- `d20-premiere-demo.e2e` : 16/16 en clair et en sombre. J'ai ajouté une capture à chaque contrôle.

**Verdict : OK.**

| Point | Résultat |
|---|---|
| Cas A (`domaine.png`) | Titre « Publier pour les adresses @ml-exemple.example ? », aucune case, explication, « Rendre publique » et « Autres réglages d’accès ». Le focus va sur « Publier pour @ml-exemple.example ». axe vert |
| Plusieurs domaines (`deux-domaines.png`) | « Publier pour vos domaines e-mail ? », liste « ml-exemple.example et ml-voisine.example » (Intl.ListFormat), bouton « Publier pour vos domaines » |
| Toast (`toast.png`) | « Démo publiée pour les adresses @ml-exemple.example. » La démo est publiée en un clic, et le journal n'enregistre aucune case |
| Cas B | Fenêtre publique actuelle, avec ses deux cases, et « Revenir à l’accès @… ». Au retour, l'accès n'a pas changé et le focus va sur « Rendre publique » |
| Liens publics désactivés | Une démo en domaine se publie normalement, sans la fenêtre « Liens publics désactivés ». « Rendre publique » mène à cette fenêtre, avec « Revenir à l’accès @… » (`rendre-publique-liens-off.png`). C'est mieux que la spec : on ne propose pas une publication publique impossible |
| Messagerie grand public (`grand-public-sombre.png`) | Aucun accès par domaine n'est posé. La fenêtre publique s'ouvre avec la ligne d'information en tête. axe vert |
| Deuxième démo | Aucun accès par domaine n'est posé |
| P3 du lot 6 | L'anneau autour de la raison est décalé de 4 px et ne touche plus le texte |

**Petite remarque (P3, sans bloquer).**
- Le domaine se coupe à son trait d'union : dans le titre (« @ml- / exemple.example ? ») et dans le toast.
- Proposition : mettre « @domaine » dans un `<span>` en `white-space: nowrap`, dans le titre, le bouton et le toast.
- Pour un domaine plus large que la fenêtre (rare, mais possible à 390 px), garder `overflow-wrap: anywhere` sur le titre en repli.

Le cas à 390 px (§5) sera recetté avec PUB-02 (lot 7 bis).
