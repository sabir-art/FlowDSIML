# Visites guidées et parcours « Apprendre TutoClick » : scénarios

> **Source de vérité** : `docs/ux/aide/help-tours.json` (même contenu, au format du manifeste). Ce document en est la lecture humaine.
> **Production** (arbitrage du chef d'équipe) : démos statiques embarquées dans l'app (`apps/web/public/help/`), captures générées par le développeur avec Playwright sur l'app et des données fictives.
> **Spec** : `specs/l26-aide-modeles.md`, §3.3 (visites guidées) et §3.4 (parcours).


## 0. Règles d'enregistrement

- **Lecture** : le lecteur existant ouvre le manifeste embarqué, en modale, sans statistique.
- **Données fictives uniquement**, dans un espace de démonstration préparé avant l'enregistrement :
  - workspace « Acme » ;
  - démos « Créer un rapport en 2 minutes » et « Démo CRM » ;
  - membres « Camille Fictive » et « Alice Exemple » ;
  - domaines `.example` ;
  - aucun nom réel, e-mail réel, numéro ou identifiant de personne.
- **Fenêtre** : 1 440 × 900, thème clair, zoom du navigateur à 100 %.
- **Bulles** :
  - le texte ci-dessous, mot pour mot ;
  - 25 mots au plus ;
  - le verbe d'action en tête (« Cliquez », « Choisissez », « Saisissez ») ;
  - aucune durée annoncée.
- **Hotspot** : sur l'élément exact. Pour un bouton plus large que 44 px, l'anneau entoure tout le bouton (L21 §5).
- **Écran de fin de chaque visite** :
  - titre « C'est à vous » ;
  - texte « Retrouvez cette visite dans l'aide (touche F1). » ;
  - bouton « Fermer ».
- **Floutage** : la vérification des données reste active. Rien ne doit être flouté, puisque tout est fictif. Si un flou apparaît, la donnée de l'espace de démonstration est à corriger.
- **Accessibilité** : les règles du lecteur s'appliquent (titres, focus, annonces). Chaque bulle se comprend sans l'image.

## 1. Visites « Sur cette page »


### V-DEMOS · Page Démos · clé `page:demos`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | demos | titre « Démos » | **Vos démos** · Toutes les démos de l’espace sont ici, triées par dernière modification. |
| 2 | demos | bouton « Nouvelle démo » | Cliquez sur « Nouvelle démo » pour capturer, importer des images ou partir d’un modèle. |
| 3 | demos | recherche « Rechercher une démo » | Cherchez une démo par son titre ou une étiquette. |
| 4 | demos | onglets « Statut » | Affichez toutes les démos, les publiées ou les brouillons. |
| 5 | demos | bouton « Actions pour Créer un rapport en 2 minutes » | Le menu ⋯ permet de dupliquer, déplacer, présenter ou archiver une démo. |
| 6 | Fin | — | C’est à vous. |

### V-EDITEUR · Éditeur · clé `page:editor`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | editor | liste « Étapes » | **Les étapes** · Glissez une étape pour la déplacer. Les chapitres regroupent les étapes. |
| 2 | editor | bouton « Hotspots » | Avec l’outil Hotspots, placez le point que le visiteur devra cliquer. |
| 3 | editor | champ « Texte » | Saisissez le texte de la bulle. Une variable peut y afficher le prénom du visiteur. |
| 4 | editor | bouton « Masquer des zones » | L’outil Masquer des zones cache une zone sensible : flou, pixels ou aplat. |
| 5 | editor | bouton « Design » | L’outil Design règle le style, le cadre du navigateur et le mode de lecture. |
| 6 | editor | option « Aperçu » | Aperçu montre la démo comme un visiteur la verra. |
| 7 | editor | bouton « Publier » | Publiez pour rendre vos modifications visibles. Le brouillon reste modifiable. |
| 8 | Fin | — | C’est à vous. |

### V-PARTAGER · Partager · clé `page:share`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | share | rubrique « Lien » | **Le lien** · Copiez le lien de la démo, ou envoyez-le par e-mail. |
| 2 | share | rubrique « Accès » | Protégez la démo par mot de passe, par expiration ou par domaine e-mail. |
| 3 | share | rubrique « Liens personnalisés » | Créez un lien par destinataire, avec ses variables et sa page personnalisée. |
| 4 | share | rubrique « Page de la démo » | Dans Page de la démo, présentez la démo avec un titre et un bouton d’action. |
| 5 | Fin | — | C’est à vous. |

### V-DIFFUSION · Diffusion · clé `page:distribution`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | share/distribution | rubrique « SCORM » | **SCORM** · Générez un paquet SCORM pour votre plateforme de formation. |
| 2 | share/distribution | choix « Version SCORM » | Choisissez SCORM 1.2 ou 2004, selon votre plateforme. |
| 3 | share/distribution | rubrique « Intranet » | Intégrez la démo dans une page de l’intranet, en cadre ou en pop-up. |
| 4 | share/distribution | rubrique « Où elle est diffusée » | Retrouvez chaque diffusion et sa version. Régénérez celles qui sont anciennes. |
| 5 | Fin | — | C’est à vous. |

### V-ANALYTICS · Analytics · clé `page:analytics`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | analytics | zone « Indicateurs » | **Les chiffres clés** · Vues, visiteurs, complétion et leads sur la période choisie. |
| 2 | analytics | liste déroulante « Démo » | Filtrez par démo, par source et par période. |
| 3 | analytics | titre « Étape par étape » | Repérez l’étape où les visiteurs abandonnent. |
| 4 | analytics | rubrique « Sessions » | Chaque session indique la source, la durée et la progression du visiteur. |
| 5 | Fin | — | C’est à vous. |

### V-APPRENANTS · Apprenants · clé `page:learners`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | learners | tableau « Apprenants » | **Le suivi** · Les apprenants identifiés et leur progression par formation. |
| 2 | learners | bouton « Léa Exemple » | Ouvrez une fiche pour voir les formations suivies, les scores aux quiz et l’activité. |
| 3 | learners | bouton « Exporter CSV » | Exportez le suivi en CSV. |
| 4 | Fin | — | C’est à vous. |

### V-CENTRE · Centre de formation · clé `page:center`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | center | zone « Aperçu du centre » | **Le centre** · Une page qui rassemble les formations publiées de l’espace. |
| 2 | center | champ « Adresse du centre » | Choisissez l’adresse, le logo et les couleurs du centre. |
| 3 | center | groupe « Formations visibles » | Choisissez les formations affichées et leur ordre. |
| 4 | Fin | — | C’est à vous. |

### V-PARAMETRES · Paramètres · clé `page:settings`
| # | Écran | Cible | Bulle |
|---|---|---|---|
| 1 | settings/brand | lien « Thème et couleurs » | **Votre marque** · Logo, couleurs et style par défaut des démos. |
| 2 | settings/members | lien « Équipe » | Dans Équipe, invitez des membres par e-mail et choisissez leur rôle. |
| 3 | settings/general | champ « Lien du support » | Indiquez le lien du support affiché dans l’aide. |
| 4 | settings/privacy | lien « Confidentialité » | Réglez la mesure des visites et la conservation des données. |
| 5 | Fin | — | C’est à vous. |

## 2. Parcours « Apprendre TutoClick » (6 modules)

Le nombre d'étapes affiché dans l'aide est lu dans le manifeste (écran de fin non compté).


### M1 · Capturer une démo · clé `learn:capture` · 6 étapes
1. popup, bouton « Captures d'écran » : « Choisissez « Captures d’écran » : une image à chaque clic, pour un tutoriel étape par étape. »
2. popup, bouton « Démarrer la capture » : « Démarrez. Chaque clic dans la page devient une étape. »
3. demo-app, bouton « + Nouvelle opportunité » : « Faites le geste à montrer, comme d’habitude. »
4. demo-app, bouton « Terminer » : « Cliquez sur « Terminer » quand le geste est fini. »
5. review, zone « Images clés » : « Vérifiez les zones masquées avant l’envoi. Ajoutez-en si besoin. »
6. editor, liste « Étapes » : « Votre démo s’ouvre dans l’éditeur. »
7. Fin : « C’est à vous ».

### M2 · Modifier une étape · clé `learn:edit` · 6 étapes
1. editor, liste « Étapes » : « Choisissez une étape dans la liste. »
2. editor, zone « Canevas » (le hotspot posé) : « Déplacez le point pour qu’il tombe sur l’élément à cliquer. »
3. editor, champ « Texte » : « Réécrivez la bulle. Une phrase, le verbe en tête. »
4. editor, bouton « Variable » : « Insérez une variable pour saluer le visiteur par son prénom. »
5. editor, groupe « Position de la bulle » : « La bulle se place seule. Vous pouvez la fixer d’un côté. »
6. editor, bouton « Ajouter une étape » : « Ajoutez une image, une étape texte, une pop-up ou un formulaire. Le quiz a son bouton : « Ajouter un quiz ». »
7. Fin : « C’est à vous ».

### M3 · Masquer les données · clé `learn:blur` · 5 étapes
1. editor, bouton « Masquer des zones » : « Choisissez l’outil Masquer des zones dans la barre de droite. »
2. editor, zone « Canevas » : « Tracez un rectangle sur la donnée à masquer. »
3. editor, choix « Type de masque » : « Choisissez flou, pixels ou aplat. L’aplat ne laisse rien deviner. »
4. editor, option « Toutes les étapes » : « Appliquez le masque à toutes les étapes où la zone apparaît. »
5. editor, fenêtre « Publier « Démo CRM » » : « Avant de publier, relisez chaque étape et cochez la confirmation. »
6. Fin : « C’est à vous ».

### M4 · Publier et partager · clé `learn:share` · 5 étapes
1. editor, bouton « Publier » : « Publiez la démo. Les visiteurs voient la version publiée. »
2. editor, bouton « Partager » : « Ouvrez la fenêtre Partager. »
3. share, bouton « Copier le lien » : « Copiez le lien et envoyez-le. »
4. share, rubrique « Accès » : « Ajoutez un mot de passe si la démo est interne. »
5. share, rubrique « Liens personnalisés » : « Créez un lien par destinataire pour suivre ses visites. »
6. Fin : « C’est à vous ».

### M5 · Diffuser (intranet, SCORM) · clé `learn:distribute` · 7 étapes
1. editor, bouton « Plus d’actions » : « Ouvrez Diffuser depuis le menu ⋯ de l’éditeur. »
2. share/distribution, rubrique « SCORM » : « Choisissez « SCORM » pour un paquet destiné à votre plateforme de formation. »
3. share/distribution, choix « Version SCORM » : « Choisissez la version SCORM et le seuil de réussite. »
4. share/distribution, bouton « Générer le paquet » : « Générez, puis téléchargez le fichier .zip. »
5. share/distribution, rubrique « Intranet » : « Pour l’intranet, choisissez cadre ou pop-up. »
6. share/distribution, bouton « Copier le code » : « Copiez le code et collez-le dans la page de l’intranet. »
7. share/distribution, rubrique « Où elle est diffusée » : « Suivez chaque diffusion et régénérez les versions anciennes. »
8. Fin : « C’est à vous ».

### M6 · Lire les statistiques · clé `learn:analytics` · 4 étapes
1. analytics, zone « Indicateurs » : « Les chiffres clés de la période. »
2. analytics, titre « Étape par étape » : « Repérez l’étape où la barre baisse le plus : relisez sa consigne. »
3. analytics, rubrique « Sessions » : « Ouvrez une session pour voir le parcours d’un visiteur. »
4. analytics, rubrique « Leads » : « Les leads arrivent ici, et dans vos webhooks. »
5. Fin : « C’est à vous ».

> **Mise à jour du 26/12** : textes alignés sur l'interface actuelle (outils « Hotspots », « Flou ou masque » et « Design », fenêtre Partager à rubriques, onglet « SCORM », Paramètres > Équipe, « Lien du support », « Étape par étape »), apostrophes ’ et espaces insécables. Aucune variable `{{…}}` dans une bulle : le lecteur l'effacerait (un test le refuse). Les cibles (`target`) sont indicatives : le développeur les confirme sur l'app au moment des captures.

## 3. Articles de l'aide (§3.2)

Les articles sont livrés avec l'app, dans `apps/web/src/aide/*.md` (20 articles). Chaque article a un front matter avec `title`, `section` et `summary`, puis des sections `##`.

Les deux articles transverses sont `flouter-donnees.md` et `accessibilite-demos.md`.

Les textes sont relus par la Lead UX selon les mêmes règles que les bulles : phrases courtes, vocabulaire de l'app, aucune donnée réelle, aucune durée. Une relecture du 19/11 n'a relevé ni durée, ni adresse, ni hôte local, ni vocabulaire interdit.

## 4. Recette des visites refaites — 6dfb16ec (26/12)

- **Textes.** Les 13 manifestes de `apps/web/public/help/` reprennent mot pour mot les bulles de `help-tours.json` : aucun écart sur 61 étapes. `learn:capture` reste absente, faute de capture de l'extension.
- **Images.** Elles sont toutes sur l'interface actuelle, en 1440 × 900, avec des données fictives (Acme, `.example`). Les points tombent sur leurs cibles : Hotspots, Flou ou masque, Design, rubriques de Partager, onglet SCORM, Étape par étape, Équipe, Lien du support.
- **Diffuser.** La barre d'onglets est visible et cliquable avec un écran de 900 et de 720 px de haut (test `distribute`).
- **P3, à corriger à la prochaine capture.** Dans `learn:blur`, la zone floutée est posée sur un espace vide à côté de « Opportunités », alors que l'adresse « alice@acme.example », en haut à droite, reste en clair. La visite qui apprend à flouter montre donc une donnée visible. La zone doit être posée sur l'adresse (`setup.blurZone`), étapes 2 à 4. À l'étape 2, le cadre doit entourer l'adresse, pas tout le canevas.

**Validé sur 6dfb16ec :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 13 h 27 UTC.

> **Mise à jour du 26/12 (soir)** : vocabulaire « masquer » repris de l'app (a2a2b13ba). L'outil s'appelle « Masquer des zones », et les effets Flou · Pixels · Aplat. La visite `learn:blur` s'intitule « Masquer les données ». Sa clé et l'identifiant de l'article (`flouter-donnees`) ne changent pas, pour ne pas casser les liens.
