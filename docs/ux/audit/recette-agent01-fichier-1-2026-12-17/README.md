# Recette AGENT-01 §4.1 (c), livraison 1/3 : joindre un fichier, contrôles du navigateur, réglage d'espace (claude/dev-mvp fd29589d)

Référence : `specs/agent-01-fichier-joint.md`. Faux Supabase, fichiers fictifs, en clair et en sombre. La CI de fd29589d tournait encore au moment de la recette.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `assistant-fichiers.e2e` | 25 ok | 25 ok |
| `assistance-ia.e2e` (réglage d'espace) | 44 ok | 44 ok |
| `assistant-contexte.e2e` (non-régression du « + ») | 24 ok | 24 ok |
| Tests unitaires `attachFiles` | 10 ok | |

Capture `puces-pret-refus-depot.png` : dans l'ordre, puces prêtes, puces refusées et dépôt en clair, puis puces prêtes et refusées en sombre.

## Décision du dev : réglage dans Paramètres › Assistance IA, confirmée

La Console règle les fournisseurs pour tous les espaces. « Fichiers joints à l'Assistant » est un réglage que l'administrateur de chaque espace modifie : il a sa place avec les autres fonctions IA de l'espace. La spec est corrigée (§4.1).

## Verdict : OK, avec un P2 et un P3

Conforme à la spec :
- « + » › « Joindre un fichier » avec l'aide « Image, PDF ou texte, pour cette conversation ». Le sélecteur ne propose ni SVG ni HTML.
- Le type est lu sur les octets : un `.png` qui contient du HTML, ou un SVG, est refusé avec le texte « type ». Les refus suivants sont couverts : plus de 10 Mo, 4e fichier, PDF protégé, PDF de 31 pages. Les 9 textes du §5 sont dans `fr.json`, mot pour mot.
- La puce prête fait 32 px : icône du type, nom coupé au milieu (nom entier au survol) et taille. La croix est nommée « Retirer « … » », et Suppr retire la puce. Le focus revient au champ.
- Glisser un fichier affiche le cadre pointillé primaire avec « Déposez le fichier pour le joindre ». Une image collée est jointe.
- À 320 px, les puces passent à la ligne dans le panneau. Axe ne signale aucune violation, puces prêtes et refusées comprises.
- Réglage coupé : l'entrée est grisée, avec « Les fichiers joints sont désactivés pour cet espace. » (sous l'intitulé et en infobulle : c'est accepté), et un fichier déposé n'est pas joint, avec le même texte.
- Aucun fichier ni message ne part à l'agent : c'est attendu, l'envoi arrive à la livraison 2.

**P2, puce refusée** : la raison est écrite en rouge (`--fd-color-danger`) sur 4 lignes, dans une puce limitée à 240 px. Un long texte en rouge se lit mal, et deux refus occupent la moitié du composeur. Correction, reportée dans la spec (§4.2) :
- la raison passe en couleur de texte ; la bordure et l'icône restent en danger ;
- la puce refusée prend toute la largeur du champ, pour que la raison tienne sur 2 lignes.

**P3** : deux puces prêtes courtes (« notes-reunion.md 1 Ko », « capture.png 1 Ko ») s'affichent l'une sous l'autre alors qu'elles tiendraient sur une ligne. À vérifier : elles doivent se suivre sur la même ligne tant qu'il y a la place.

À recetter avec les livraisons 2 et 3 : l'envoi en bloc « données », le masquage avec « · n masquées », la carte de consigne signalée, « [adresse retirée] », le CSV de personnes, l'image floutée et ré-encodée, la durée de vie, et la puce dans la bulle du message envoyé.
