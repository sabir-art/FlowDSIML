# ATT-01 : attestation du Centre traduite (spec courte)

> **Statut (12/12) : question de langue close (D5 révisée).** L'attestation reste **toujours en français**. Les §1 (choix de langue) et les textes EN sont abandonnés. Restent à livrer, indépendants de la langue : la **date en forme longue** (« 17 novembre 2026 ») et l'**attestation sur plusieurs pages** (§2 bis), validée en principe par le chef le 10/12. Si le chef ne les retient pas, ATT-01 est clos.
>
> Lot à part, demandé par le chef le 10/12. Il remplace la dette « Attestation du Centre non traduite » (`docs/tech/dettes.md`, 10/12).

**Aujourd'hui** : l'attestation de suivi (`packages/exports/src/layout.ts`, `planCertificate`, appelée par `apps/player/src/certificate.ts`) est écrite en français en dur. Elle porte une date en chiffres (« 17/11/2026 ») et déclare `lang=fr-FR` (`CERTIFICATE_LANG`).

**Cible** : l'attestation existe en français et en anglais, avec les dates en forme longue et la langue déclarée qui suit son texte.

## 1. Quelle langue ?

**Constat corrigé** (relevé du dev du 10/12, en lecture seule) :
- **Aucune langue de centre** : `training_centers` n'a pas de colonne de langue. Son `draft` et son `published` ne contiennent que title, intro, hero, cta, help, brand, privacyUrl, indexable et paths. `workspaces` n'a pas de langue non plus.
- `open-center` et `issue_certificate` ne renvoient aucune langue.
- La page du Centre prend aujourd'hui `navigator.language`, la langue du navigateur.
- **La seule langue qui existe vraiment est celle de chaque démo** : `demos.settings.locale` (`fr` par défaut), publiée dans `manifest.locale`. Une formation peut toutefois mélanger des démos de langues différentes. Ma première version disait à tort qu'aucune démo n'avait de langue.
- `profiles.locale` (l'administrateur) n'est pas lisible par le lecteur, qui est anonyme. C'est en outre une donnée personnelle.

**Options** :

| | Option | Pour | Contre |
|---|---|---|---|
| a | **Réglage « Langue du centre »** (Français, English) dans Centre de formation › Identité, enregistré dans le brouillon et la version publiée (défaut : français), et renvoyé par `open-center` | Une seule langue, stable et choisie, pour **toute** la page du Centre et l'attestation. Clair pour l'apprenant comme pour le client. | Une migration (`center_draft_valid`) et un nouveau réglage visible |
| b | Déduire la langue de la formation depuis ses démos (la même pour toutes, sinon le français) | Aucun réglage | Ambigu si les langues sont mélangées. `issue_certificate` doit la renvoyer, donc une modification SQL tout de même. La page du Centre et l'attestation pourraient ne pas suivre la même règle. |
| c | Langue du navigateur (ma première proposition) | Aucune migration | Une même attestation change de langue selon le navigateur de l'apprenant : à éviter pour un document officiel. **Écartée**, avec le dev. |

**Recommandation UX : l'option a.** C'est la seule qui donne une attestation stable, et elle règle du même coup la langue de la page du Centre (aujourd'hui celle du navigateur). Elle remplace la langue du navigateur pour les textes, les dates et l'attestation du Centre.

**Décision du propriétaire : nécessaire**, car l'option a ajoute un réglage visible pour les clients et fixe la langue de la page publique du Centre. À présenter avec une question simple : « Votre centre de formation est-il en français ou en anglais ? Ce choix fixe la langue de la page et des attestations. »

**Si le propriétaire préfère ne pas ajouter de réglage**, l'option b est le repli. Il faut alors appliquer la même règle à la page du Centre, pour que la page et l'attestation ne divergent jamais.

**Écran (option a)** : dans Centre de formation › Identité, sous « Titre », un contrôle segmenté « Langue du centre » avec Français et English, et l'aide « Langue de la page publique et des attestations. ». Le changement entre dans le brouillon et ne vaut qu'à la publication, comme les autres champs.

| Clé | FR | EN |
|---|---|---|
| `center.locale` | Langue du centre | Centre language |
| `center.localeHelp` | Langue de la page publique et des attestations. | Language of the public page and certificates. |

## 2. Règles

- `planCertificate(c, m, lang)` reçoit la langue (`'fr'` | `'en'`). Les textes viennent d'une table FR/EN dans `packages/exports`, et non d'i18n de l'app, car le paquet est partagé.
- **Dates en forme longue**, au fuseau Europe/Paris, par `intlLocale(lang)` : « 17 novembre 2026 » / « 17 November 2026 ».
- **Pourcentage du quiz** : « 85 % » (avec une espace insécable) en français, « 85% » en anglais.
- **Langue déclarée du PDF** : `fr-FR` ou `en-GB`, selon la langue du texte (`CERTIFICATE_LANG` remplacé).
- **Nom du fichier** : inchangé, ou « attestation-… » / « certificate-… » selon la langue (au choix du dev, sans incidence UX).
- Les noms propres (espace, apprenant, formation, modules) ne sont jamais traduits.

## 2 bis. Attestation sur plusieurs pages (principe validé par le chef le 10/12)

Au-delà de ce que la page 1 peut contenir (environ 9 ou 10 modules à titres longs), l'attestation continue sur une page de plus. Il en faut autant que nécessaire, en pratique 2.
- **Page 1** : en-tête (logo, espace, « Centre de formation »), bandeau, titre, phrase, puis le tableau jusqu'au bas de la zone utile.
- **Pages suivantes** : le **rappel** « Attestation de suivi · {{learner}} (suite) » en 9 pt, en couleur secondaire, en haut, puis la **ligne d'en-tête du tableau répétée** (Module · Statut · Quiz), puis la suite du tableau. Le bandeau, le titre et la phrase ne sont pas répétés.
- **Dernière page seulement** : signature « Pour {{workspace}} », date de génération, numéro, mention légale et pied.
- **Coupure** : jamais une ligne de module coupée en deux. Au moins 2 lignes du tableau passent sur la dernière page avec le bloc de signature, pour qu'il ne reste pas seul.
- **Pagination** en bas de **chaque** page : « Page 1 / 2 » / « Page 1 of 2 ». Avec une seule page : « Page 1 / 1 » / « Page 1 of 1 », comme aujourd'hui.
- **PDF balisé** : un seul `h1` (page 1). L'en-tête de colonnes répété et le rappel des pages suivantes sont marqués comme **décor** (artefacts), donc jamais lus en double. Les cellules sont lues dans l'ordre (module, statut, quiz), sans interruption de la page 1 à la dernière.
  - **Dette à part (accord UX du 10/12)** : le moteur PDF balisé (`pdfTagged.ts`) n'a pas encore de structure de tableau (Table, TR, TH, TD). Toutes les cellules, dans tous les exports, sont lues comme des paragraphes. Le corriger touche tous les PDF : c'est un lot dédié, pas ATT-01.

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
| Pagination | Page {{n}} / {{total}} | Page {{n}} of {{total}} |
| Rappel en haut des pages suivantes | Attestation de suivi · {{learner}} (suite) | Certificate of completion · {{learner}} (continued) |

Le bouton qui télécharge l'attestation, dans le Centre, garde ses libellés actuels (i18n du lecteur, déjà en FR et EN).

## 4. Check-list de recette

Faux Supabase et données fictives (Acme, apprenant « Camille Durand », formation « Prise en main d’Acme CRM »). Horloge fixée au 17/11/2026, 14:32, fuseau Europe/Paris.

- [ ] (Option a) Centre réglé en **français**, quel que soit le navigateur : l'attestation est entièrement en français, avec « Formation validée le 17 novembre 2026. », « Document généré le 17 novembre 2026 » et la langue du PDF à `fr-FR`.
- [ ] Centre réglé en **anglais**, même avec un navigateur français : l'attestation est entièrement en anglais, avec « Course completed on 17 November 2026. », « Document generated on 17 November 2026 », la langue du PDF à `en-GB`, et aucun mot français restant.
- [ ] Changer la langue dans le brouillon ne change rien avant la publication.
- [ ] La page du Centre et son attestation sont **toujours** dans la même langue, quel que soit le navigateur.
- [ ] Quiz : « 85 % » en français, « 85% » en anglais. Sans note : « — ».
- [ ] Noms longs (formation de plus de 80 caractères, 12 modules) : retour à la ligne propre dans les deux langues, et l'anglais ne déborde pas plus que le français.
- [ ] **2 pages** (12 modules à titres longs) : le tableau continue sur la page 2 ; en haut de la page 2, le rappel « Attestation de suivi · Camille Durand (suite) » / « Certificate of completion · Camille Durand (continued) » et l'en-tête du tableau répété ; aucune ligne coupée ; signature, mention et pied seulement en bas de la page 2, avec au moins 2 lignes de tableau au-dessus ; « Page 1 / 2 » et « Page 2 / 2 » (« Page 1 of 2 », « Page 2 of 2 »).
- [ ] **Limite** : 9 modules courts sur 1 page (« Page 1 / 1 ») ; le module qui ne tient plus fait passer la fin sur la page 2, jamais une page 2 avec la signature seule.
- [ ] Lecteur d'écran sur l'attestation de 2 pages : un seul titre de niveau 1. Le rappel et l'en-tête répété ne sont pas lus. Les modules sont lus dans l'ordre, sans interruption entre les pages. La structure de tableau est hors lot (dette).
- [ ] Date de validation absente : la phrase s'arrête après « … ses modules. » ou « … all of its modules. ».
- [ ] PDF balisé : le h1, le paragraphe et le tableau sont lus dans la bonne langue par un lecteur d'écran (NVDA ou VoiceOver, par échantillon).
- [ ] Impression en noir et blanc : inchangée.
- [ ] Le test `certificate.test.ts` est mis à jour : la langue du PDF suit la langue choisie, et il n'y a plus de `fr-FR` fixe.
