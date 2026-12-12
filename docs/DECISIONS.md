# Décisions projet FlowDSIML

Arbitrages du chef d'équipe, après le feu vert du client (« lancez-vous, développez tout de A à Z »).
Quand le client n'a pas tranché, la valeur ci-dessous est un **choix par défaut** : elle reste révisable.

| # | Sujet | Décision |
|---|---|---|
| D1 | Stack | **GitHub + Supabase uniquement** (projet `<project-ref>`, eu-west-1). Front en SPA Vite, hébergée sur GitHub Pages ; Supabase pour la DB, Auth, Storage et les Edge Functions. |
| D2 | Nom du produit | **TutoClick** (définitif, logo fourni par le client : docs/ux/brand-tutoclic/). Les identifiants techniques (paquets @flowdsiml/*, dépôt, variables --fd-*) restent inchangés. |
| D3 | Cible | **Révisé le 17/11 (client)** : priorité à la **FORMATION à un outil**, c'est-à-dire des tutoriels interactifs pour former les équipes à leurs outils. L'outil est **générique et porté par la DSI des Missions Locales**. Son **premier cas d'usage** est le **projet Convergence** (passage au SI partagé de France Travail, accompagnement au changement), mais il doit servir à **n'importe quelle formation ou démo**, sans aucune référence Convergence en dur dans l'interface. Ordre : F1 parcours guidés → F2 quiz → F3 suivi des apprenants → F4 centre de formation → F5 exports (PDF, vidéo, hors ligne) → F6 diffusion → F7 capture vidéo et mobile. Les usages marketing et sales restent couverts. |
| D4 | Capture MVP | **Screenshots + métadonnées** (extension Chrome MV3). Le modèle de données reste prêt pour la capture HTML en V2. |
| D5 | Langues | **Révisé le 12/12 (client)** : l'outil est **100 % français**. On cache le choix de langue, tout s'affiche en français, et on n'écrit plus l'anglais pour les nouveaux écrans. Les textes anglais existants restent dans le code, inutilisés ; plus tard, on les supprimera ou on les mettra de côté pour pouvoir les reprendre (voir `docs/tech/dettes.md`). L'attestation (ATT-01) est toujours en français. Avant : interface FR + EN, FR par défaut. |
| D6 | Paiement | Plans et limites **modélisés en base**. L'intégration Stripe est repoussée (hors stack actuelle). |
| D7 | Emails | SMTP intégré de Supabase en dev. Un SMTP perso sera nécessaire avant la bêta. |
| D8 | Rôles | Workspace : `owner`, `admin`, `editor`, `viewer`. |
| D9 | Domaine | GitHub Pages par défaut. Un domaine perso est requis avant la bêta, pour isoler le player. |
| D10 | Charte | Charte officielle **DSI des Missions Locales** (docs/ux/brand-dsi/), style « dashboard moderne » validé par le client. |
| D12 | Données sensibles (1er cas : Convergence) | Les captures d'outils métier (ex. SI partagé) peuvent contenir des **données personnelles de jeunes accompagnés** : floutage renforcé (détection automatique des champs nom, NIR, email, téléphone, adresse, date de naissance), partage **restreint par défaut** (domaine email / invitation), pas de lien public par défaut, mention RGPD. L'app ne reprend **jamais** le logo ni la marque France Travail. |
| D11 | Périmètre | Parité avec le tableau de tarifs Guideflow : voir docs/product/matrice-fonctionnalites.md (vagues A, B, C). |
| D13 | Conformité aux maquettes | **Règle client (17/11)** : les **premières maquettes** de la Lead UX (docs/ux/maquettes/*.html, environ 255 écrans et états), re-habillées en charte DSI + logo TutoClick dans docs/ux/maquettes/reference/, sont la **référence à l'identique** (la « refonte » n'était qu'une peau et ne devait pas changer la structure) : structure, disposition, composants, ordre, libellés, états. La charte n'est qu'une couche de style. Rien n'est ajouté ni retiré sans validation. **Aucun déploiement** d'un écran sans comparaison côte à côte maquette / app (docs/ux/conformite/) validée par écrit par la Lead UX. |
| D14 | Assistant agent (AGENT-01), 08/12 | Planche **validée** pour la construction. Les actions sensibles (supprimer, publier, mot de passe, voix off) se confirment dans une fenêtre, et la personne tape elle-même le mot de passe. Mouvement de l'orbe : **0,66 s** gardé. Le menu « Modèle et effort » affiche les **vrais noms** des modèles. |
| D15 | Extension 0.3.3, vue du mode, 08/12 | **Validée** : un clic sur un mode ouvre ses réglages, déjà remplis, puis un bouton « Démarrer ». L'enregistrement ne démarre plus dès le clic sur le mode. Extension non publiée pour l'instant : le développement continue. |
| D16 | Capture HTML, 08/12 | **Priorité au fonctionnement** : on retire le blocage des scripts dans la capture HTML (suppression des scripts, choix script par script, blocages ajoutés pour la sécurité). La page capturée doit s'enregistrer et se rejouer normalement. On reverra plus tard, au cas par cas, s'il faut bloquer certains scripts. Seule l'isolation est gardée : la page tourne dans un cadre à origine séparée, ce qui ne bloque aucun script mais l'empêche d'agir sur le compte TutoClick de la personne qui regarde. |
| D17 | Rangement CSS, 08/12 | Toute l'équipe est en pause pendant que Fable range **tout** le CSS d'un coup (toutes les feuilles de plus de 600 lignes). Elle pose ensuite un garde en CI pour que ça reste rangé. Le travail reprend ensuite. |
| D18 | Rangement du code et des styles, 08/12 | Le but est que l'on aille **droit au bon endroit** : **un fichier = un sujet** (une fonctionnalité, une famille), jamais plusieurs chantiers mélangés. La **taille n'est pas une règle** : un fichier peut grandir s'il ne traite qu'un sujet et qu'il est découpé en **sections commentées** qui disent ce que fait chaque partie. 600 lignes est seulement un signal pour vérifier qu'un fichier ne mélange pas plusieurs sujets. |

## Organisation Git
- Branche d'intégration : `claude/dazzling-lamport-bu517g`, gérée par le chef d'équipe.
- Chaque membre travaille sur sa propre branche, créée à partir de la branche d'intégration, et le chef d'équipe fusionne.
- Le code applicatif appartient au développeur. Le design system (`packages/ui/src/tokens*`, `docs/ux/`) appartient à la Lead UX.
