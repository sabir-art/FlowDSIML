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

## Suites — 74a633f2, e1988134 et 9ed511fd (20/12)

Verdict : **OK**. La CI de 9ed511fd était en cours au moment de la recette.

Tests rejoués :
- `console-compatible` : 32 ok en clair 1440 et en sombre 390.
- `centre-guide` : 60 ok en clair et en sombre. Seul le contrôle de l'adresse complète (`title`) échoue, et c'est le banc : il attend le domaine de `VITE_PLAYER_URL`, que la CI fournit et pas mon poste. L'adresse courte, la ligne propre, les « … » et la ligne des modifications passent.

Ce qui est conforme :
- **Sans `/models` :** mon texte s'affiche en information. La saisie à la main est acceptée (10 au plus), et chaque modèle est vérifié par une demande d'un jeton. Un nom refusé donne « Le fournisseur refuse le modèle « x » : nom de modèle inconnu ».
- **Champ des modèles :** le placeholder « Nom du modèle » est là.
- **Modèle par fonction :** un modèle compatible est proposé pour la rédaction et la cohérence (« mistral-large · Actif »).
- **Liste de l'assistant et règles d'Auto :** l'entrée est grisée, avec « Mistral · pas encore utilisable par l'assistant ni par Auto » (motif r114).
- **Choix du dev :** en fin de liste, sans poignée ni étiquette. Validé, puisqu'on ne peut ni la classer ni la proposer.
- **Adresse du Centre à 390 px :** « /c/mission-locale-exemple » sur sa propre ligne, puis « 1 modification non publiée » en entier.

![Modèle par fonction et liste de l'assistant](r103-p3-fonctions.png)
![En-tête du Centre à 390 px](centre-adresse-390.png)

### Texte validé — vérification facturée (20/12)

Il va dans l'aide du champ Modèles, seulement quand le fournisseur ne donne pas sa liste :
> « Ce fournisseur ne donne pas sa liste : saisissez le nom exact du modèle. À l’ajout, chaque modèle est vérifié par une très courte demande (1 jeton), facturée sur cette clé. »

On écrit « cette clé » et non « votre clé », parce que c'est la clé saisie juste au-dessus. Dans l'article d'aide HTML, mettre « Ajouter cette page » en gras plutôt qu'entre guillemets est validé, comme pour les autres noms de boutons.
