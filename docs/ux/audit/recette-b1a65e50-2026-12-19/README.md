# Recette claude/dev-mvp d244bca4..b1a65e50 · 19/12

J'ai lancé en local, en clair et en sombre :
- `console-regle-auto`, `traduire`, `voix-off`, `voix-onde`, `console-modeles`, `dashboard` : 0 échec ;
- `reglages-rubriques` : **1 échec** (voir plus bas) ;
- en plus, un script à moi pour capturer la carte, le menu de l'éditeur, la console et le lecteur.

La CI était en cours pendant la recette.

| Point | Verdict | Ce que j'ai vu |
| --- | --- | --- |
| r095 · Contour de la carte | **OK, avec 1 P3** | Le contour de 2 px `focus` fait tout le tour, par-dessus la vignette, coins compris, en clair et en sombre (`r095-ens.png`). **P3** : au focus clavier, le titre garde aussi son propre cadre de focus, rectangulaire, dans la carte déjà entourée : on a deux anneaux. Il faut enlever celui du titre (`.demo-link:focus-visible { outline: none }`) quand la carte porte le contour. |
| r099 · Voix en place | **OK** | Le fond remplit tout le cadre bordé, sans marge, dans les deux formes, complète et réduite (`voix-ens.png`). |
| r100 · Micro en pilule | **OK** | La pilule a le bouton concentrique, au repos comme pendant l'enregistrement. |
| r101 · Rubrique ouverte | **OK, vérifié sur le code et les mesures du test** | `--fd-color-section-open` (clair `#F1F4F8`, sombre `#0F1216`) est appliqué aux rubriques ouvertes, et le test mesure leur gabarit. Je n'en ai pas fait de capture moi-même. |
| r102 · Thème de la console | **OK** | « Thème sombre » est à droite de la barre du haut, avant l'aide (`r102-top.png`). La console n'a pas de barre latérale : la barre du haut est la bonne place. C'est un écart accepté par rapport à ma spec, qui parlait de la « dernière entrée du menu ». |
| r104 · Encart des règles | **OK** | « Une règle d’Auto vise un modèle qui n’est pas proposé. » La règle et le repli sont nommés, avec « Remplacer par… », « Remplacer » et « Voir la règle ». À 390 px, l'encart passe sur plusieurs lignes sans déborder (`r104-encart.png`, `r104-encart-390-sombre.png`). |
| r105 · Traduction cachée | **OK, avec 1 P1 de test** | « Traduire la démo… » n'est plus dans le menu de l'éditeur. Le lecteur n'a plus de bouton de langue (r118, `r118-lecteur.png`). La console ne cite plus la traduction. Les décisions du dev sont validées : cacher « Traduire » dans Paramètres › Assistance IA, et déclarer le PDF `lang="fr"` côté serveur. |
| voix-onde, presenter-l66 | **OK** | Les e2e passent. |

## P1 de test : `reglages-rubriques` échoue

`NOT OK - icônes languages et proportions, 16 px`. Le test attend encore l'icône `languages`, alors que r105 la remplace par `tags` (rubrique « Étiquettes »). L'interface est juste ; c'est le test qui n'a pas suivi. **La CI lance ce test (ci.yml, l. 587) : elle sera rouge** tant que son attente n'est pas mise à jour. Je l'ai signalé au dev.

## Restent à livrer dans ce lot de retours

- r096 : réponse sans bulle, et ligne Mode ;
- r098 : ordre de l'onglet IA ;
- r103 : fournisseur compatible.
