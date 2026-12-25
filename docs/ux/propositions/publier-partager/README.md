# Publier et partager — spec (PB-01, SH-01, SH-02), 25/12/2026

- **Maquette :** `planche.html` et `planche.png`, à 1440 et 390 px, en clair et en sombre. Règle D13 : le dev la copie.
- **Données :** fictives (Acme, Démo CRM, demos.exemple).

## PB-01 — Fenêtre « Publier »

- **Titre :** « Publier « Démo CRM » », icône Lucide `shield-check` dans une pastille `--psoft`.
- **En haut, seulement s’il y a quelque chose à faire :** la boîte d’attention « À compléter · n point(s) », puis l’avis de copie fixe d’un Sandbox (vivant-repli §9). Les deux gardent leurs textes et leurs liens.
- **La décision :** « Qui pourra voir la démo ? », avec deux choix en cartes radio :
  - « Toute personne avec le lien » (par défaut), sous-texte « Sans connexion. Idéal pour un client ou un partenaire. » ;
  - « Avec un mot de passe », sous-texte « Vous le donnez à qui vous voulez. ». Ce choix ouvre le champ du mot de passe sous la carte.
  - Un espace restreint à un domaine garde son choix actuel, comme troisième carte.
- **Le bilan, replié :** une ligne en `text-muted`, « Vérifications : 1 zone floutée · aucune détection oubliée », avec « Voir le détail », qui déplie les lignes actuelles (zones, détections, commentaires internes jamais publiés).
  - S’il reste une détection non floutée, la ligne passe en attention et se déplie d’elle-même.
- **La confirmation (décision du chef, 25/12) :** une seule case, qui garde les deux engagements d’aujourd’hui : « J’ai relu chaque étape, textes compris : les données visibles sont fictives ou floutées. » En base, rien ne change : la case vaut les deux confirmations enregistrées.
- **Le bouton :** « Publier », désactivé tant que la case n’est pas cochée. La raison apparaît en info-bulle : « Cochez la confirmation pour publier. »
- **À 390 px :** la fenêtre devient une feuille du bas. Les boutons « Publier » et « Annuler » font toute la largeur, « Publier » en haut. Le lien « Voir le détail » passe sous la ligne du bilan.
- **Après « Publier » :** la fenêtre « Partager » s’ouvre sur l’état « publiée » (SH-01).

## SH-01 — Fenêtre « Partager »

- **Avant la première publication :** un seul état au centre.
  - Icône Lucide `globe-lock` ; titre « Votre démo n’est pas encore en ligne » ; phrase « Publiez-la pour obtenir son lien de partage. » ; bouton principal « Publier », qui ouvre PB-01.
  - Les onglets de gauche (Intégrer, Liens personnalisés, Page de la démo, Accès) restent visibles, grisés et non cliquables, avec en info-bulle « Publiez la démo pour régler le partage. ».
  - À 390 px, il n’y a pas d’onglets : l’état seul.
- **Après publication :**
  - en tête, la boîte de réussite « Démo publiée ! », avec le texte actuel ;
  - puis le lien, et « Copier le lien » en bouton principal, avec les boutons e-mail et QR en icônes ;
  - puis le reste, comme aujourd’hui.
  - La boîte de réussite ne s’affiche qu’à la première ouverture après une publication.

## SH-02 — Lien lisible et adresse personnalisée

- **Lien affiché :** le domaine, puis le début et la fin de l’identifiant, raccourci au milieu (« demos.exemple/d/0b5c1f…0001 »). L’adresse complète va dans l’info-bulle, dans le nom accessible et à la copie.
- **Adresse personnalisée :** un seul champ, « Nom dans l’adresse », qui contient seulement le nom (« onboarding-crm »).
  - Dessous, en `text-muted`, l’aperçu complet suivi de la phrase actuelle : « demos.exemple/acme/onboarding-crm-a1b2c3 · Un suffixe de 6 caractères garde l’adresse unique. »
  - Le bouton « Enregistrer l’adresse » ne change pas.

## Critères de recette

- **1440 et 390 px, clair et sombre :** aucun débordement, et les contrastes sont d’au moins 4,5:1.
- **PB-01 :**
  - le bouton « Publier » est visible sans défiler à 390 × 844 quand il n’y a rien à compléter ;
  - la fenêtre a une seule case, avec le texte du chef.
- **SH-01 :**
  - avant publication, aucun lien, champ ni paramètre n’est montré ;
  - après publication, « Copier le lien » est le premier bouton atteint au clavier.
- **SH-02 :** le lien est raccourci à l’affichage mais copié en entier.
