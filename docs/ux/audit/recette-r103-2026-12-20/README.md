# Recette r103 — fournisseur compatible OpenAI (Console › Modèles IA), 20/12

Commit `claude/dev-mvp` 3356ca31, avec la base, le serveur et safeFetch (0ac103ef, a8e433f5, 5040f3b8). Au moment de la recette, la CI était en cours.

**Verdict : OK**, avec 1 P3 et une vérification à ajouter.

Test console-compatible : 20 ok sur chacune des 4 combinaisons (clair, sombre, 1440, 390). Il couvre :
- la ligne en pointillés de 52 px ;
- la fenêtre de 440 px, sans défilement horizontal ;
- les aides ;
- l'adresse http refusée en mots, et « Clé refusée par le fournisseur » ;
- « Connexion réussie · 3 modèles trouvés » ;
- les puces ;
- la ligne « Connecté · Clé enregistrée · Remplacer la clé » ;
- aucune clé dans la page ni dans les réponses ;
- la lecture seule ;
- axe sans erreur.

![Fenêtre à 1440, 390 clair et 390 sombre](r103-fenetre.png)
![Carte Fournisseurs avec un fournisseur compatible](r103-fournisseurs-sombre.png)

Les données sont fictives : api.example.com, des clés « sk-fictive-… ». « Mistral » n'est qu'un nom saisi dans la Console, qui est réservée à l'équipe. Aucun nom de fournisseur ne va côté client.

## Les 5 choix du dev

1. **Plein écran sous 480 px, « Tester la connexion » au-dessus sur toute la largeur :** validé.
2. **Modèles proposés en puces pointillées « + modèle » :** validé.
3. **Seuls les modèles de la liste du fournisseur sont acceptés :** validé, avec une exception. Si le fournisseur ne sert pas `/models` (404 ou réponse illisible), la saisie à la main est acceptée. Le serveur vérifie alors chaque modèle par un appel minimal. L'aide devient : « Ce fournisseur ne donne pas sa liste : saisissez le nom exact du modèle. » Sans cette exception, un fournisseur compatible sans `/models` ne pourrait pas être ajouté du tout.
4. **« Remplacer la clé » :** validé. C'est la même fenêtre, avec le nom et l'adresse en lecture seule et une clé neuve obligatoire. Le bouton dit « Enregistrer ».
5. **Lecture seule sans lignes ni « Ajouter » :** validé.

## P3

- Le champ de saisie des modèles est vide, sans exemple. Ajouter `placeholder="Nom du modèle"`.

## À vérifier par un test

Les modèles d'un fournisseur compatible doivent apparaître dans les choix de « Modèle par fonction » et dans les règles d'Auto. La capture ne le montre pas, et le test ne le contrôle pas. Il faut ajouter le contrôle à console-compatible.
