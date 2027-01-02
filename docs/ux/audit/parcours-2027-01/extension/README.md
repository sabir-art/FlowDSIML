# Parcours 2 : créer une démo avec l'extension (captures, janvier 2027)

Extension 0.4.35, thème clair, taille réelle, densité 1. Images prises par le banc
`apps/extension/e2e/banc/parcours-captures.cjs`, sur un site fictif servi par le banc (« ExempleCRM », noms et adresses
inventés en `.example`) et un faux serveur. Le popup est montré à sa largeur réelle (360 px).

Pour chaque image : ce qui vient de se passer, puis ce que la personne doit faire ensuite.

## Connexion et choix du mode

| Image | Ce qui vient de se passer | Ce qu'il faut faire ensuite |
|---|---|---|
| `01-popup-non-connecte.png` | L'extension vient d'être installée. La personne ouvre le popup pour la première fois : elle n'est pas connectée. | Cliquer « Se connecter avec TutoClick » (la connexion se fait dans l'app), ou « Utiliser une autre adresse e‑mail ». |
| `02-popup-connexion-par-e-mail.png` | Elle a choisi « Utiliser une autre adresse e‑mail » et rempli ses identifiants. | Cliquer « Se connecter ». |
| `03-popup-connecte-accueil.png` | Elle est connectée. Le popup montre l'espace, la page qui sera capturée, la destination et les modes. | Choisir un mode, ici « Captures d'écran ». |
| `04-popup-mode-captures-d-ecran.png` | Elle a choisi « Captures d'écran » : la vue du mode explique ce qui va se passer. | Lancer la capture. |

## Capture d'écran

| Image | Ce qui vient de se passer | Ce qu'il faut faire ensuite |
|---|---|---|
| `05-capture-barre-au-depart.png` | La capture a démarré : la barre apparaît en bas de la page, avec le compteur à 0. | Faire le geste à montrer : cliquer dans la page. |
| `06-capture-etape-1-carte.png` | Premier clic (« Nouveau client ») : une carte confirme l'étape 1, avec sa vignette. | Continuer à cliquer, ou « Annuler » l'étape depuis la carte. |
| `07-capture-etape-2-carte.png` | Deuxième clic (« Filtrer ») : étape 2. | Continuer. |
| `08-capture-etape-3-carte.png` | Troisième clic (« Exporter ») : étape 3. | Cliquer « Terminer » dans la barre. |

## Vérification et envoi

| Image | Ce qui vient de se passer | Ce qu'il faut faire ensuite |
|---|---|---|
| `09-verification-a-l-ouverture.png` | « Terminer » a ouvert l'écran « Vérifier avant l'envoi » : rien n'a encore quitté le navigateur. Les adresses e‑mail repérées sont déjà masquées. | Regarder chaque capture ; décocher ce qui n'est pas une donnée réelle ; masquer ce qui resterait visible. |
| `10-verification-masque-ajoute-a-la-main.png` | Elle a glissé sur la capture : une « Zone masquée » s'ajoute à la liste, sélectionnée. | Vérifier les autres captures, puis cliquer « Masquer et envoyer 3 captures ». |
| `11-envoi-en-cours.png` | L'envoi est en cours : le bouton dit où il en est, les autres actions sont inactives. | Attendre. |
| `12-popup-demo-envoyee.png` | L'envoi est fini. L'onglet de vérification est passé à l'éditeur de l'app ; le popup, rouvert, dit « Démo envoyée » avec un lien. | Continuer dans l'éditeur (« Ouvrir dans TutoClick »), ou capturer autre chose. |

## Le même chemin en « Page interactive » (écrans qui diffèrent)

| Image | Ce qui vient de se passer | Ce qu'il faut faire ensuite |
|---|---|---|
| `13-popup-mode-page-interactive.png` | Elle a choisi « Page interactive » : la vue du mode. | Lancer la capture. |
| `14-page-interactive-barre-page-copiee.png` | La page a été copiée à l'ouverture : la barre le dit. | Cliquer pour passer à l'écran suivant ; chaque nouvel écran est copié. |
| `15-page-interactive-verification.png` | Après « Terminer » : « Vérifier avant l'envoi » d'une page interactive. Le bilan compte les pages, les scripts et les données personnelles remplacées. | Vérifier le titre et le type, ouvrir les listes au besoin, puis « Envoyer ». |
| `16-page-interactive-envoi-en-cours.png` | L'envoi est en cours : « Envoi 1 sur 2… ». | Attendre. |
| `17-page-interactive-popup-demo-envoyee.png` | L'envoi est fini ; le popup dit « Démo envoyée ». | Continuer dans l'éditeur. |

## Ce que ces images ne montrent pas

- **La page de l'app qui présente l'extension après l'installation**, et **la connexion faite dans l'app** par
  « Se connecter avec TutoClick » : ce sont des écrans de l'app. Le banc de l'extension tourne avec une fausse app
  (une page vide), il ne peut pas les montrer.
- **Le premier écran de l'éditeur** après l'envoi : même raison. L'extension ouvre bien l'éditeur de la démo dans
  l'onglet de vérification.
- Le thème sombre : ces écrans n'y changent que de couleurs ; ils y sont tous dans
  `docs/ux/audit/extension-2026-12-31/img/` (version 0.4.34).

## Pour les refaire

Extension construite pour les tests et faux Supabase lancé (voir `apps/extension/e2e/capture.e2e.cjs`), puis
`node e2e/banc/parcours-captures.cjs DOSSIER`.
