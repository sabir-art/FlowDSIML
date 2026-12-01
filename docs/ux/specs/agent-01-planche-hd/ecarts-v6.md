# AGENT-01 : planche HD, alignée sur la v6 de Fable

**Source** : v6 de Fable (`docs/ux/orbe-v6/`, branche du chef, commit 6fa75129). **Maquette qui fait foi** : `agent-01-hd.html`, la v6 corrigée sur les 7 points ci-dessous, sans autre changement. Toutes les données sont fictives (démo « Boutique en ligne », prénom « Camille »). La seule requête externe est three.js, comme dans la v6.

**Planches** : `planche-agent-01-clair.png` (Aura, clair) et `planche-agent-01-sombre.png`. 39 états par thème, capturés dans la maquette corrigée à DSF 2 en jouant les situations de la v6 (0 erreur de page) : 36 panneaux, puis les 3 fenêtres de confirmation C. Les captures clés en taille réelle sont dans `captures/` (confirmations, aide, menu Modèle et effort, non enregistré).

## 1. Corrections apportées à la v6

| # | Dans la v6 | Dans la planche HD | Règle |
| --- | --- | --- | --- |
| 1 | Mention « Généré par IA (Auto · Claude Sonnet · Équilibré), à vérifier » | « Généré par IA · Auto · Équilibré » | Aucun nom de fournisseur ; on affiche le réglage choisi, jamais le modèle qu'Auto a retenu (§5) |
| 2 | Menu Modèle : « Claude Sonnet », « Claude Opus », « Claude Haiku » | « Auto », puis les noms donnés dans la Console (« Modèle standard », « Modèle avancé », « Modèle léger ») | **En attente de la décision du client** (01/12) : noms d'usage, comme dans la planche, ou noms des modèles. La planche montre la proposition UX ; elle sera reprise si le client garde les noms des modèles (§4.3) |
| 3 | Étapes d'aide au tutoiement (« Clique sur… », « Ouvre… »), libellés inventés (« Protéger par mot de passe », « Exporter, puis CSV ») | Vouvoiement ; libellés réels de `fr.json` : **Partager** › **Accès** › **Avec un mot de passe** › **Enregistrer** › **Publier** ; **Analytics** › **Période** › **Exporter en CSV** | §3.2 |
| 4 | Action sensible confirmée dans la carte (« Confirmation nécessaire », bouton rouge et Refuser) | Fenêtre **MODAL-01 par-dessus l'écran courant**, sans le changer : titre qui nomme l'action, quoi et combien, ligne « Réversible : … », boutons « Annuler » (focus par défaut) et l'action nommée en rouge. La carte affiche « En attente de votre confirmation ». Une fenêtre à la fois ; les suivantes attendent. | §1.1 classe C, §5 Confirmation C. La fenêtre est nécessaire au mot de passe, que la personne tape elle-même (§1.4). |
| 5 | Voix off générée sur 5 étapes sans confirmation en mode « Appliquer et me laisser annuler » | Fenêtre « Générer la voix off de 5 étapes ? », avec le coût (10 crédits) et la réversibilité, **dans tous les modes**. Tant qu'elle n'est pas confirmée, la carte n'offre ni « Appliquer » ni « Tout appliquer ». | §1.2 : générer de l'audio consomme des crédits, donc C |
| 7 | Suggestion de départ « Ajouter un quiz à la fin » | « Proposer un titre de chapitre » : les trois suggestions restent celles de l'app, à la demande du client (01/12) | §1.0 |
| 6 | Espaces ordinaires avant « : » et entre un nombre et son unité | Espaces insécables à l'affichage | NUM-01 |

## 2. Repris de la v6 dans la spec

- Les **25 réactions** (déclencheur, durée, appel à l'orbe) de `CHANGEMENTS-v6.md` sont la référence de mouvement du panneau.
- Le **journal en `aria-live="off"`** et la région d'annonce séparée (début, fin) : déjà dans la spec (§5, 61fbd25).
- La note « Je n'ai rien modifié ni ouvert. » sous les réponses d'aide et de refus.
- « Lancer le plan » et « **Modifier la demande** » sous un plan (§5 mis à jour).
- La ligne d'état d'enregistrement sur la carte : « Enregistrement… », « ✓ Enregistré », « Non enregistré · nouvel essai automatique » : même texte que l'indicateur de l'éditeur (SAVE-01).
- Le toast « Annuler » de 8 s après Appliquer ; la carte garde son propre « Annuler ».
- Affichages de l'orbe : Givre retiré ; C Aura par défaut.

## 3. Changé dans la spec au vu de la v6

- **Plan** : plus de pastille « M » ou « C » sur les lignes. C'est notre vocabulaire, pas celui de la personne. Une ligne qui demandera une confirmation porte l'icône `shield` et la mention « Confirmation ».
- **Noms des modèles** : proposition UX de noms d'usage, **en attente de la décision du client** (§4.3).

## 4. Restent à faire, hors de la planche

- **SSE** : le flux, la phase Recherche et les cartes d'agent demandent des événements serveur. La liste des événements est dans le §5 ; le format revient au dev.
- **Mobile 390 px** (vidéos 8 et 14 de la v6) : la planche ne le reprend pas. Les corrections 1 à 6 s'y appliquent à l'identique.
- **Vidéo 12** (aide mot de passe) : le client a reçu la version qui tutoie. La planche fait foi ; une vidéo corrigée peut être tournée depuis `agent-01-hd.html` (situation 12).
- Comme pour la v6 : rien n'a été testé sur GPU, Firefox, Safari, vrai mobile ou lecteur d'écran réel.

Demandes concernées : planche HD AGENT-01 sur la v6 de Fable ; mention sans fournisseur ; vouvoiement des étapes d'aide ; confirmations C en MODAL-01.
