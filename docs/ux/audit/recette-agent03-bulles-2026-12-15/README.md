# Recette AGENT-03 §7 : la corbeille des bulles (15/12) — OK

Spec `docs/ux/specs/agent-03-retablir-suppressions.md` §7 (23a5b82c). Code sur claude/dev-mvp : serveur jusqu'à 52002377, client de c59c7fcd à 72497dc7. Faux Supabase, données fictives.

## Résultats

| e2e | clair | sombre |
|---|---|---|
| agent-03-bulles | 11 ok | 11 ok |
| agent-03 | 27 ok | 27 ok |

Ces résultats ont été obtenus avec la boucle « Déplier » corrigée (P3 ci-dessous). Sans ce correctif, les deux e2e s'arrêtent localement sur un timeout de 30 s.

## Les 4 points du §7

1. **Fenêtre `delete_hotspots`** : « Supprimer 2 bulles ? », la liste « Étape 3 · Bulle 2 · Bulle B », puis « Vous pourrez les rétablir pendant 30 jours, depuis l’Historique. ». La note de la carte est « Rétablissable pendant 30 jours, depuis l’Historique. » (§3). **OK** (`1-fenetre-*`).
2. **Ligne d'Historique** : « Bulles supprimées · Étape 3 · Rétablissable jusqu’au 14 janvier 2027 · Confirmé : « Supprimer 2 bulles » ». Le nom accessible est « Rétablir : Bulles supprimées, Étape 3 », et axe ne relève rien. Une fois rétablie, la ligne affiche « Rétablies par vous le 15 décembre 2026 », ou « Rétablie » au singulier, sans bouton. **OK** (`2-*`).
3. **Toast** : « 2 bulles rétablies. » avec « Aller à l’étape 3 », et les bulles reviennent à leur place. Pour une bulle dont le lien mène à une étape supprimée, le toast dit « 1 bulle rétablie. », puis « Une bulle reliée à une étape supprimée revient sans lien. », puis « Aller à l’étape 1 ». **OK** (`3-*` ; sur la capture le toast est pris pendant son apparition, mais le texte est vérifié par l'e2e).
4. **Refus** : si l'étape a été supprimée, « Rétablir » est désactivé (aria-disabled) et la raison « L’étape a été supprimée : rétablissez-la d’abord. » lui est liée. Si les bulles sont déjà revenues, la ligne affiche « Déjà en place. » en atténué, sans bouton. **OK** (`4-*`).

## Ligne écrite après « Réessayer »

La voix off est gardée, mais son retrait échoue d'abord : la carte affiche « Non enregistré · nouvel essai automatique » et aucune ligne n'apparaît dans l'Historique. Quand le retrait s'enregistre, la carte passe à « Enregistré » et la ligne rétablissable est écrite (`5-*`). Dans agent-03, l'Historique affiche alors 3 « Rétablir » (voix de l'étape 1, voix de l'étape 2, quiz), puis il n'en reste qu'un après les rétablissements. **OK**.

## Points

- **P1** : aucun.
- **P2** : aucun.
- **P3 (tests, pas l'appli)** : dans agent-03 et agent-03-bulles, `openHistory` déplie les groupes avec `for (const btn of await panel.getByRole('button', { name: /^Déplier/ }).all()) await btn.click();`. Les locators renvoyés par `.all()` sont indexés (nth). Chaque clic renomme le bouton en « Replier », donc les index se décalent. Dès qu'il y a plus de 2 groupes à déplier, le dernier clic attend un bouton qui n'existe plus : timeout de 30 s. C'est le cas quand les lignes préparées, espacées de 14 min, tombent dans des sessions différentes, comme ici vers minuit (« Hier » : 23 h 28, 23 h 42, 23 h 57). Le test peut donc échouer selon l'heure, y compris en CI de nuit. Correctif vérifié : `for (let i = 0; i < 10; i++) { const d = panel.getByRole('button', { name: /^Déplier/ }); if (!(await d.count())) break; await d.first().click(); }`.
