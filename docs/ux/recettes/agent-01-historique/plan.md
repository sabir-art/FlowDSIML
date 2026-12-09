# Plan de recette · Historique de la démo (AGENT-01, A3d)

Référence : `docs/ux/specs/agent-01-historique.md` et la maquette `docs/ux/maquettes/refonte/agent-01-historique/`. Données fictives seulement (Acme, example.com). Aucun compte de test en production.

## Captures demandées au dev

Toutes à 1 440 px, en clair et en sombre, dans `docs/tech/recettes/agent-01-historique/`.

| Fichier | État |
| --- | --- |
| `historique-menu` | Menu « … » ouvert : entrée « Historique » active, sans « Bientôt » |
| `historique-liste` | Panneau avec 2 jours, 3 demandes, dont une repliée |
| `historique-voir` | Une ligne ouverte : avant / après avec une **variable en pastille**, lien « Aller à l’étape » |
| `historique-confirme` | Ligne d'une action C : « Confirmé : « … » » |
| `historique-etape-supprimee` | Ligne dont l'étape n'existe plus : « Étape supprimée depuis », sans lien |
| `historique-vide` | Démo sans action de l'assistant |
| `historique-erreur` | Chargement en échec, avec « Réessayer » |
| `historique-lecteur` | Même liste vue par un Lecteur |
| `historique-plus` | Plus de 50 actions : « Afficher plus » |

## Points vérifiés à l'écran

1. Le panneau fait 320 px, avec l'en-tête des panneaux d'outil. Le canevas reste visible.
2. Ordre : du plus récent au plus ancien, groupé par jour puis par demande. L'heure s'écrit « 10 h 42 ».
3. La personne : « Vous » pour soi, le nom pour les autres, « Ancien membre » si le compte n'existe plus.
4. Libellés et cibles identiques à ceux de la carte d'actions (A3a, A3b).
5. **Aucun texte de conversation** nulle part : ni la demande, ni la réponse.
6. Aucune syntaxe `{{…}}`, aucun identifiant technique, aucune clé i18n visible.
7. Le mot de passe d'une action « Mot de passe enregistré » n'apparaît pas, même dans « Voir ».
8. Pas de bouton d'annulation dans l'Historique.
9. Le sombre est lisible : pastilles, texte barré de l'avant, tuile de la demande.

## Points vérifiés par l'e2e (demandés au dev)

- « Aller à l’étape » sélectionne l'étape sans fermer le panneau ni changer l'URL.
- Échap ferme le panneau et rend le focus à « … ».
- Chevron et « Voir » portent `aria-expanded`, et « Voir » porte `aria-controls`.
- Une action faite pendant que le panneau est ouvert s'ajoute en tête, sans déplacer le focus, et l'annonce « Historique mis à jour. » est lue une fois.
- Un Lecteur voit l'Historique. Un compte hors de l'espace ne voit rien (politique `demo_agent_log_select`).
- axe : aucune violation, en clair et en sombre.

## Verdict

Validé quand les 9 points à l'écran sont conformes sur les captures et que l'e2e couvre la liste ci-dessus. Les écarts sont listés au chef sous la forme habituelle.
