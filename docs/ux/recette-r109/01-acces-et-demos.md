# Zone 1 — Accès, Mes démos et pages de premier niveau (24/12)

Version : `claude/dev-mvp` fd3be2bb, sur le banc avec le faux Supabase.

11 écrans × 4 affichages. Résultat : aucune erreur JS, aucun débordement horizontal à 390 px. L'affichage prend 1,1 à 2 s, ce qui est normal sur le banc.

Écrans :
- connexion, inscription, mot de passe oublié ;
- accueil (Bienvenue) ;
- Mes démos, avec et sans démo ;
- nouvelle démo, Sandbox ;
- Médiathèque, Analytics, Extension.

## Ce qui marche bien

- **Connexion et inscription :**
  - Google en premier, puis l'e-mail ; « Mot de passe oublié ? » est à sa place.
  - L'œil pour afficher le mot de passe est là, et `autocomplete` est juste.
  - Les erreurs sont en mots, sous chaque champ.
- **Nouvelle démo :** les 4 types sont clairs, chacun avec une phrase. Le pied dit ce qui vient ensuite (« Ensuite : la source… »).
- **Accueil :** 5 étapes, « Passer » toujours visible, une seule question par écran.
- **Thème sombre :** lisible partout, aucun contraste cassé repéré à l'œil.

## Constats

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| R109-Z1-01 | **P2** | Mes démos et Sandbox vides | L'état vide n'a pas d'action principale. Mes démos ne propose que « Voir un exemple » (secondaire). Sandbox n'a aucun bouton. Le seul bouton de création est en haut à droite, loin du message. | L'état vide porte l'action principale, centrée sous le texte : « Nouvelle démo » (primaire) puis « Voir un exemple » (secondaire) ; « Nouveau Sandbox » pour Sandbox. C'est la même action que le bouton de l'en-tête, qui reste en place. |
| R109-Z1-02 | **P2** | Mes démos à 390 px | Les 4 tuiles de chiffres (Vues, Visiteurs, Complétion, Leads) remplissent tout le premier écran, en chiffres de 32 px. La première démo commence sous la ligne de flottaison. Sur téléphone, on vient pour retrouver une démo, pas pour les chiffres. | Sous 768 px, les chiffres tiennent sur **une bande de 64 px** : 4 valeurs côte à côte (valeur en 18 px, libellé court en 12 px), sans les variations. Un toucher ouvre Analytics. Les variations restent à 1440 px. |
| R109-Z1-03 | **P2** | Extension, sans lien d'installation | Pour la **propriétaire** de l'espace, la page dit « Votre administrateur vous donnera le lien d’installation » : c'est une impasse, et elle est elle-même l'administratrice. Ce texte s'affiche quand `VITE_EXTENSION_URL` est vide (cas du banc). **À vérifier en production.** | Le texte dépend du rôle. **Membre :** texte actuel. **Propriétaire ou administrateur :** « Le lien d’installation n’est pas encore disponible pour votre espace. Écrivez-nous pour le recevoir. », avec le lien du support s'il existe (même règle que r113). Si la production a bien un lien, seul le cas du banc est concerné et le constat passe en P3. |
| R109-Z1-04 | P3 | Inscription, erreur de mot de passe | Après « Créer mon compte », on lit une phrase rouge (« Utilisez au moins 8 caractères. Ajoutez… »), puis la liste des 5 règles juste dessous : la même chose deux fois. | Garder seulement la liste des règles, cochées au fil de la saisie et visibles dès que le champ prend le focus. Retirer la phrase rouge. Le champ reste en erreur (`aria-invalid`), et la liste est liée au champ par `aria-describedby`. |
| R109-Z1-05 | P3 | Connexion | Le champ e-mail n'a pas d'exemple, alors que l'inscription a « nom@entreprise.example ». | Même exemple sur la connexion. |
| R109-Z1-06 | P3 | Prise en main et Mes démos vide | Le guide dit « Importez vos écrans ou partez d’un modèle ». L'état vide, juste à côté, dit « Ouvrez votre logiciel métier et lancez une capture ». Ce sont deux messages pour la même étape. | Une seule phrase des deux côtés : « Capturez votre logiciel avec l’extension, ou importez des écrans. » |
| R109-Z1-07 | P3 | Analytics à 390 px | Les onglets défilent, mais rien ne le montre : « Lea… » est coupé net. | Un fondu de 24 px au bord droit tant qu'il reste des onglets cachés. L'onglet actif est ramené dans la vue. |
| R109-Z1-08 | P3 | Analytics, Vues par jour | La courbe n'a aucune valeur sur l'axe vertical. Sans survol, on ne peut pas lire un chiffre. À 390 px, le survol n'existe pas. | Deux repères : 0 et la valeur maximale arrondie, en 12 px `text-subtle`, avec un filet de grille sur le maximum. Au toucher, la valeur du jour. |
| R109-Z1-09 | P3 | Analytics, tuile Leads | À 390 px, la tuile dit « +1 vs 6 ». On ne comprend pas ce qu'est « 6 ». | « +1 vs 30 j préc. » à 390 px, comme les autres tuiles. Le détail reste au survol. |
| R109-Z1-10 | P3 | Médiathèque vide | Deux invitations à importer l'une sous l'autre : la carte « Importer votre premier fichier » et l'illustration « La médiathèque est vide ». | Garder la carte d'import seule. Mettre la phrase « Images, logos et polices importés ici servent dans toutes les démos de l’espace. » dans la carte, sous les formats. Retirer l'illustration. |

![Mes démos, 1440 et 390, clair et sombre](captures/z1-demos.png)
![Mes démos vide](captures/z1-demos-vide.png)
![Sandbox vide](captures/z1-sandbox.png)
![Extension sans lien](captures/z1-extension.png)
![Inscription, erreur de mot de passe](captures/z1-inscription-erreur.png)

## Choix UX faits seul

- **Z1-02 :** sur téléphone, les chiffres se réduisent à une bande de 64 px, **au-dessus** des démos (spec A2, décision du 24/12). Les tuiles complètes restent à 1440 px.
- **Z1-03 :** le texte de l'Extension dépend du rôle. Le chef doit vérifier si la production a un lien d'installation.
- **Z1-04 :** la règle du mot de passe est gardée (choix de sécurité) ; seul son affichage change.
