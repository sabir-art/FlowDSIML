# Classes mortes laissées dans la liste du garde (8 décembre 2026)

**Réglé le 10 décembre 2026** : les 20 classes ont été relues une à une (mot entier dans le code, le HTML, les classes
calculées et les e2e de l'app, du lecteur, de l'extension et des packages). Aucune n'est posée. Leurs règles sont
retirées, avec l'accord de l'UX ; l'instantané des styles avant/après est identique. La liste `mortes` du garde est
vide. Le tableau ci-dessous reste comme historique.

Le garde relève une classe comme morte quand aucune source des applications ne la pose. Avant de retirer ses règles,
chaque classe a été cherchée dans tout le dépôt (code, tests, fonctions serveur, migrations, pages HTML), en toutes
lettres, même au milieu d'un mot, et par son début suivi d'une partie calculée. 167 classes n'apparaissent nulle part :
leurs règles sont retirées. Les 20 ci-dessous restent, avec la raison du doute.

Le texte riche enregistré en base ne porte pas de classes (`packages/core/src/richText.ts` échappe tout et ne réintroduit
que gras, italique, lien et retour à la ligne) : ce doute-là est écarté.

| Classe | Feuille | Raison du doute |
|---|---|---|
| `an-leads` | `styles/maquette-ajouts/analytics.css` | citée dans apps/web/src/pages/analytics/LeadsMkTable.tsx |
| `bar-label` | `pages/editor/shell-cadre.css` | citée dans apps/web/src/pages/editor/capture/AnimationMarks.tsx |
| `br-logo` | `pages/settings/brand/brand.css` | citée dans apps/web/src/pages/settings/brand/BrandSettings.tsx |
| `btn-ghost-danger` | `extension review/style.css` | feuille de l'extension (hors de ce lot) |
| `chev` | `extension popup/style.css` | citée dans apps/extension/lib/webcamMenu.ts, apps/extension/lib/webmJoin.ts, apps/player/src/Center.tsx ; attendue par un test : apps/web/e2e/center.e2e.cjs, apps/web/e2e/l48a-dossiers.e2e.cjs ; feuille de l'extension (hors de ce lot) |
| `console-head` | `pages/console/console-pages.css` | attendue par un test : apps/web/e2e/console.e2e.cjs |
| `dis` | `extension popup/style.css` | citée dans apps/extension/entrypoints/background.ts, apps/extension/entrypoints/html-review/index.html, apps/extension/entrypoints/html-review/main.ts ; attendue par un test : apps/web/e2e/video-webcam.e2e.cjs ; feuille de l'extension (hors de ce lot) |
| `hlp` | `extension popup/style.css` | feuille de l'extension (hors de ce lot) |
| `input-affix-r` | `styles/maquette-ajouts/editeur-panneaux-suite-2.css` | début « input » calculé dans apps/web/scripts/example-demo/crm.html |
| `l11-info` | `styles/maquette-ajouts/acces.css` | attendue par un test : apps/web/e2e/acces-mot-de-passe.e2e.cjs |
| `nt-always` | `pages/settings/settings-notifications.css` | attendue par un test : apps/web/e2e/parametres-notifications.e2e.cjs |
| `page-head` | `pages/center/center-reglages.css`, `pages/learners/couches.css`, `styles/app/pages-suite.css` | citée dans apps/web/src/components/AppPage.tsx, apps/web/src/pages/console/ConsolePage.tsx, apps/web/src/pages/editor/EditorPage.tsx |
| `pr-head` | `pages/present/presentateur.css` | citée dans apps/web/src/pages/editor/GdprDialog.tsx, apps/web/src/pages/editor/data/DatasetDialog.tsx |
| `rt-preview` | `pages/editor/divers-champs-variables.css` | citée dans apps/web/src/pages/share/ImportLinksDialog.tsx |
| `rte` | `styles/maquette-ajouts/editeur-panneaux.css` | citée dans apps/extension/entrypoints/background.ts, apps/extension/entrypoints/html-review/main.ts, apps/extension/entrypoints/htmlbar.content.ts |
| `rw--fields` | `extension popup/style.css` | feuille de l'extension (hors de ce lot) |
| `sh-perso-head` | `styles/maquette-ajouts/partage-suite.css` | attendue par un test : apps/web/e2e/partager.e2e.cjs |
| `sh-var` | `styles/maquette-ajouts/partage.css` | citée dans apps/web/src/pages/share/LinkVarFields.tsx, apps/web/src/pages/share/PersonalPageFields.tsx |
| `v--wide` | `extension popup/style.css` | feuille de l'extension (hors de ce lot) |
| `vo-voice` | `pages/editor/voice/voice-voix-off.css` | attendue par un test : apps/web/e2e/voix-sous-titres-ia.e2e.cjs |

Beaucoup de ces mentions sont des coïncidences (« rte » dans « exporte », « dis » dans « disabled »). Les lever demande une
relecture à la main, classe par classe. Les quatre classes de l'extension attendent le rangement de ses feuilles.
