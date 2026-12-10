# ATT-01 : attestation du Centre traduite (spec courte)

> Lot à part, demandé par le chef le 10/12. Il remplace la dette « Attestation du Centre non traduite » (`docs/tech/dettes.md`, 10/12).

**Aujourd'hui** : l'attestation de suivi (`packages/exports/src/layout.ts`, `planCertificate`, appelée par `apps/player/src/certificate.ts`) est écrite en français en dur. Elle porte une date en chiffres (« 17/11/2026 ») et déclare `lang=fr-FR` (`CERTIFICATE_LANG`).

**Cible** : l'attestation existe en français et en anglais, avec les dates en forme longue et la langue déclarée qui suit son texte.

## 1. Quelle langue ?

**Constat** (dev-mvp, 146 migrations relues) : aucune langue n'existe en base pour le centre, l'espace, la formation ni la démo. La seule colonne de langue est `profiles.locale` (`fr` ou `en`), qui est la langue de l'interface d'un membre. C'est le constat de `dettes.md`, du 02/12.

**Règle de repli, sans migration (recommandée pour ce lot)** : l'attestation prend **la langue dans laquelle l'apprenant voit le Centre**, c'est-à-dire celle que la page du Centre utilise déjà pour ses propres textes (`apps/player/src/Center.tsx` : `navigator.language`, `en*` → anglais, sinon français).
- C'est cohérent : l'apprenant télécharge un document dans la langue de la page qu'il lit.
- Il n'y a ni migration ni nouveau réglage, et c'est le même calcul qu'aujourd'hui pour les textes du Centre et ses dates.
- Limite : deux apprenants d'un même centre peuvent obtenir deux langues différentes. Pour une attestation non certifiante, c'est acceptable.

**Cible plus tard (hors lot)** : une colonne `training_centers.locale` (`fr`, `en`), réglée dans Centre de formation › Identité (« Langue du centre »). Elle fixerait la langue de la page **et** de l'attestation pour tous les apprenants. C'est une migration, et un nouveau réglage visible.

**Décision du propriétaire** : **pas nécessaire pour ce lot** (repli sans nouveau réglage, aucun changement de produit visible, en dehors de l'anglais pour les navigateurs anglais). Elle **le serait** pour la colonne « Langue du centre » : un nouveau réglage visible pour les clients.

À confirmer par le dev : l'attestation est générée dans le lecteur, côté navigateur, depuis `CenterNext.tsx` ou `Center.tsx`. La langue y est donc disponible sans appel serveur.

## 2. Règles

- `planCertificate(c, m, lang)` reçoit la langue (`'fr'` | `'en'`). Les textes viennent d'une table FR/EN dans `packages/exports`, et non d'i18n de l'app, car le paquet est partagé.
- **Dates en forme longue**, au fuseau Europe/Paris, par `intlLocale(lang)` : « 17 novembre 2026 » / « 17 November 2026 ».
- **Pourcentage du quiz** : « 85 % » (avec une espace insécable) en français, « 85% » en anglais.
- **Langue déclarée du PDF** : `fr-FR` ou `en-GB`, selon la langue du texte (`CERTIFICATE_LANG` remplacé).
- **Nom du fichier** : inchangé, ou « attestation-… » / « certificate-… » selon la langue (au choix du dev, sans incidence UX).
- Les noms propres (espace, apprenant, formation, modules) ne sont jamais traduits.

## 3. Textes

| Élément | FR | EN |
|---|---|---|
| Bandeau | ATTESTATION DE SUIVI · NON CERTIFIANTE | CERTIFICATE OF COMPLETION · NON-ACCREDITED |
| Sous-titre de l'en-tête | Centre de formation | Training centre |
| Titre (h1) | Attestation de suivi | Certificate of completion |
| Phrase | {{workspace}} atteste que **{{learner}}** a suivi en ligne la formation **« {{path}} »** et validé l’ensemble de ses modules. | {{workspace}} certifies that **{{learner}}** completed the online course **“{{path}}”** and passed all of its modules. |
| Suite, si la date est connue | Formation validée le **{{date}}**. | Course completed on **{{date}}**. |
| Colonnes | Module · Statut · Quiz | Module · Status · Quiz |
| Statut | Validé | Passed |
| Quiz sans note | — | — |
| Signature | Pour {{workspace}} | On behalf of {{workspace}} |
| Génération | Document généré le {{date}} | Document generated on {{date}} |
| Numéro | Attestation n° {{id}} | Certificate no. {{id}} |
| Mention légale | Attestation de suivi, non certifiante. Elle indique que les modules ont été suivis et validés en ligne ; elle ne vaut ni diplôme, ni certification, ni habilitation. | Certificate of completion, non-accredited. It shows that the modules were completed and passed online. It is not a diploma, a certification or a qualification. |
| Pied | {{workspace}} · centre de formation | {{workspace}} · training centre |
| Pagination | Page 1 / 1 | Page 1 of 1 |

Le bouton qui télécharge l'attestation, dans le Centre, garde ses libellés actuels (i18n du lecteur, déjà en FR et EN).

## 4. Check-list de recette

Faux Supabase et données fictives (Acme, apprenant « Camille Durand », formation « Prise en main d’Acme CRM »). Horloge fixée au 17/11/2026, 14:32, fuseau Europe/Paris.

- [ ] Navigateur en **français** : l'attestation est entièrement en français, avec « Formation validée le 17 novembre 2026. », « Document généré le 17 novembre 2026 » et la langue du PDF à `fr-FR`.
- [ ] Navigateur en **anglais** (`en-US` comme `en-GB`) : l'attestation est entièrement en anglais, avec « Course completed on 17 November 2026. », « Document generated on 17 November 2026 », la langue du PDF à `en-GB`, et aucun mot français restant.
- [ ] Navigateur dans une **autre langue** (par exemple `de-DE`) : l'attestation est en français, ce qui correspond au repli de la page du Centre.
- [ ] La langue de l'attestation est **toujours** celle de la page du Centre affichée juste avant (pas de page en anglais suivie d'une attestation en français).
- [ ] Quiz : « 85 % » en français, « 85% » en anglais. Sans note : « — ».
- [ ] Noms longs (formation de plus de 80 caractères, 12 modules) : retour à la ligne propre dans les deux langues, et l'anglais ne déborde pas plus que le français.
- [ ] Date de validation absente : la phrase s'arrête après « … ses modules. » ou « … all of its modules. ».
- [ ] PDF balisé : le h1, le paragraphe et le tableau sont lus dans la bonne langue par un lecteur d'écran (NVDA ou VoiceOver, par échantillon).
- [ ] Impression en noir et blanc : inchangée.
- [ ] Le test `certificate.test.ts` est mis à jour : la langue du PDF suit la langue choisie, et il n'y a plus de `fr-FR` fixe.
