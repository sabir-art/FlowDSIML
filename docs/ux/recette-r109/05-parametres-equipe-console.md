# Zone 5 — Paramètres, Équipe et Console (24/12)

Version : `claude/dev-mvp` fd3be2bb, sur le banc avec le faux Supabase. La Console est vue avec le rôle `admin` de la plateforme.

18 écrans × 4 affichages :
- accueil des Paramètres ;
- Espace : Général, Équipe, Utilisation, Sécurité, Confidentialité, Téléchargements ;
- Marque : Thème et couleurs ;
- Contenu : Variables, Glossaire, Étiquettes, Assistance IA ;
- Connexions : Intégrations, Clés d'accès ;
- Mon compte : Profil, Notifications ;
- Console : Vue d'ensemble, Modèles IA.

Résultat : aucune erreur JS, aucun débordement, chaque écran s'affiche en moins de 3 s.

## Ce qui marche bien

- **Navigation :** les Paramètres sont rangés par groupes (Espace, Marque, Contenu, Connexions, Mon compte). À 390 px, l'accueil devient une liste de lignes, et chaque page a un « ‹ » de retour.
- **Sécurité :** chaque choix de capture HTML dit ce qu'il fait, avec un rappel sur le droit de copier un logiciel.
- **Utilisation :** chaque limite a sa barre et sa phrase (« Les brouillons ne comptent pas », « Les apprenants ne comptent pas »).
- **Clés d'accès :** l'adresse de l'API et un exemple prêt à copier, en lecture seule.
- **Console :** la Vue d'ensemble se lit d'un coup d'œil. Modèles IA a été recetté avec r103.

## Constats

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| R109-Z5-01 | **P2** | États vides d'Équipe, Clés d'accès, Téléchargements (et Étiquettes, Glossaire) | Les illustrations imitent de vraies lignes, avec des noms et des valeurs plausibles : <ul><li>Équipe : « Camille Durand · Éditeur · Invité », « Sami Leroy · Lecteur · Invité » ;</li><li>Clés d'accès : « CRM de l’équipe · tc_••••3f2a · créée le 12 nov. » ;</li><li>Téléchargements : « Onboarding CRM · Camille Durand · SCORM ».</li></ul> En sombre et à 390 px, on les prend pour de vraies données : des invitations en attente, des clés existantes. On essaie de cliquer dessus. | Les illustrations d'état vide ne portent **aucun texte lisible** : barres grises à la place des noms, des clés et des dates. Elles gardent les icônes et la forme des lignes. Elles restent `aria-hidden`. Même règle pour toutes les illustrations d'état vide de l'app (Mes démos, Apprenants, Sections, Médiathèque). |
| R109-Z5-02 | P3 | Général, Profil, comparés à Sécurité et Thème | Dans Général et Profil, « Annuler » et « Enregistrer » sont actifs sans aucun changement. Dans Sécurité et Thème et couleurs, ils restent désactivés tant que rien ne change. | Une seule règle, celle de Sécurité : les deux boutons ne s'activent qu'au premier changement. Quitter la page avec des changements non enregistrés demande confirmation, comme aujourd'hui. |
| R109-Z5-03 | P3 | Console à 390 px | Les onglets sont coupés net (« Nouveau… »). | C'est la même correction que R109-Z1-07. |

![Paramètres 1440 (1)](captures/z5-parametres-1440-a.png)
![Paramètres 1440 (2)](captures/z5-parametres-1440-b.png)
![Paramètres 1440 (3) et Console](captures/z5-parametres-1440-c.png)
![Paramètres 390 sombre (1)](captures/z5-parametres-390-a.png)
![Paramètres 390 sombre (3) et Console](captures/z5-parametres-390-c.png)
![Clés d'accès : illustration qui ressemble à de vraies clés](captures/z5-cles-illustration.png)

## Choix UX faits seul

- **Z5-01 :** le constat est en P2 et non en P3. Une fausse clé ou une fausse invitation, prise pour vraie, fait perdre du temps et peut inquiéter sur la sécurité.
- **Non vérifié ici :** l'envoi réel des e-mails (invitations, liens de connexion). Il demande un vrai fournisseur d'e-mail, que le banc ne simule pas. C'est à mettre sur la page de vérifications à la main.
