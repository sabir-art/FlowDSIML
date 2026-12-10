# Dates et nombres en anglais : en-GB (petit lot à livrer après ERR-01)

> Décision du chef du 09/12 : l'anglais de l'app est britannique, donc les dates aussi. Voir `microcopy.md` §2.2.
> **À livrer après ERR-01, pas dedans.**

## Résultat attendu (interface en anglais)

| Cas | Aujourd'hui (en-US, selon l'écran) | Cible (en-GB) |
|---|---|---|
| Date courte | Nov 17, 2026 | 17 Nov 2026 |
| Date et heure | Nov 17, 2026, 02:32 PM | 17 Nov 2026, 14:32 (long : 17 November 2026 at 14:32) |
| Heure seule | 2:32 PM | 14:32 |
| Date relative | 2 hours ago, yesterday | inchangé (même texte en en-GB) |
| Nombres | 4,812 · 4.1% | inchangé |

Le français ne change pas (`fr-FR`).

## Règle de code

- **Une seule fonction** : `intlLocale(lang)`. Elle renvoie `'en-GB'` pour toute langue qui commence par `en`, et `'fr-FR'` sinon. Elle est placée dans `packages/core` pour servir à l'app, au lecteur et à l'extension.
- Aucun appel à `Intl.*` ni à `toLocale*String()` ne reçoit `i18n.language` brut. Aujourd'hui, `'en'` donne le format américain.
- `lib/format.ts` (`formatDate`, `formatDateTime`, date relative) le fait déjà en local : il passe par `intlLocale`.

## Inventaire (claude/dev-mvp à 9c374d1b)

**Déjà en en-GB, rien à faire sauf passer par `intlLocale`** :
- `apps/web/src/lib/format.ts` (presque toutes les dates des listes) ;
- `pages/editor/PublishDiffBox.tsx` et `pages/present/PresentReport.tsx` ;
- `pages/share/AccessPanel.tsx`, pour l'affichage ;
- lecteur : `apps/player/src/Gate.tsx` et `Center.tsx`.

**À passer en en-GB** (ils reçoivent `i18n.language`, donc `en` en format américain) :

| Écran | Fichier |
|---|---|
| Intégrations › détail du webhook (journal des envois) | `pages/settings/integrations/WebhookDetail.tsx` |
| Paramètres › Utilisation (dates de renouvellement) | `pages/settings/UsagePage.tsx` |
| Paramètres › Assistance IA (renouvellement du quota) | `pages/settings/AiSettings.tsx` |
| Paramètres › Notifications | `pages/settings/NotificationSettings.tsx` (sans locale : celle du navigateur) |
| Paramètres › Mes données | `pages/settings/MyDataCard.tsx` |
| Équipe › Inviter (heure d'expiration) | `pages/settings/team/InviteDialog.tsx` |
| Éditeur › Historique des versions | `pages/editor/history/HistoryPanel.tsx` |
| Vue de la démo (en-tête) | `pages/demo/DemoViewShell.tsx` |
| Fenêtres IA : quota, Rédiger, Audio, Graphique | `assistant/AiQuotaDialog.tsx`, `AiWrite.tsx`, `AiAudio.tsx`, `AiChart.tsx` |
| Médiathèque (dates et tailles) | `components/media/MediaLibrary.tsx` |
| Export (tailles et durées) | `pages/export/ExportDialog.tsx`, `ExportOptions.tsx` |
| Éditeur, champs chiffrés : recadrage, animation, style HTML, graphique, format, sécurité HTML | `capture/Crop.tsx`, `AnimationMarks.tsx`, `AnimationFields.tsx`, `html/StyleFields.tsx`, `html/ChartFields.tsx`, `format/FormatSection.tsx`, `html/HtmlSecurity.tsx` (nombres seulement : rien de visible ne change, mais tout passe par le même chemin) |
| Lecteur › page publique | `apps/player/src/PublicPage.tsx` (`document.documentElement.lang`) |
| Extension › relecture HTML et vidéo | `apps/extension/entrypoints/html-review/main.ts`, `video-review/main.ts` |
| Notes de l'agent | `assistant/agentNotes.ts` |

**Deux écarts à corriger en même temps** :
- `packages/ui/src/datefield.tsx` (`DateField`) : la locale vaut `fr-FR` par défaut, et aucun appel ne la passe. En anglais, le champ de date (par exemple l'expiration dans Partager › Accès) affiche donc une date française. Il faut lui passer `intlLocale(i18n.language)`.
- `packages/exports/src/layout.ts` : la seule date en `fr-FR` est celle de l'**attestation de suivi** du Centre, entièrement en français et datée en chiffres. Décision du chef du 10/12 : elle passe par `intlLocale('fr')`, sans changement visible, et le PDF déclare `lang=fr-FR`. Avant, il déclarait `en-GB` avec un navigateur anglais, alors que le texte est en français. Sa traduction est hors lot, en dette (textes proposés en annexe).

**À ne pas toucher** :
- `AccessPanel.tsx`, `parisOffset()` : `'en-US'` sert à un calcul de fuseau, jamais affiché.
- `packages/core/src/variables.ts` : les variables de date dans le contenu d'une démo suivent la langue **de la démo**. Elles passent par `intlLocale(langueDeLaDémo)`, ce qui revient à du britannique pour une démo en anglais.

## Recette

Interface en anglais (profil réglé sur English), à 1 440 px :
- [ ] Listes (Démos, Analytics, Leads, Équipe, Médiathèque) : « 17 Nov 2026 ».
- [ ] Historique, journal du webhook, Mes données : date et heure en 24 h (« 17 Nov 2026, 14:32 » ou « 17 November 2026 at 14:32 », selon le format court ou long).
- [ ] Champ de date de Partager › Accès : format britannique.
- [ ] Lecteur et page publique d'une démo en anglais : « 17 Nov 2026 ».
- [ ] Interface en français : rien ne change.
- [ ] e2e : `grep` montre qu'aucun `Intl.DateTimeFormat(i18n.language` ni `toLocale*String(i18n.language` ne reste.


## Annexe : textes anglais de l'attestation (proposition pour un lot futur)

Hors lot. Ces textes servent à préparer la traduction notée en dette. La langue de l'attestation devrait suivre la langue du centre de formation, et non celle du navigateur.

| FR (actuel) | EN (proposé) |
|---|---|
| ATTESTATION DE SUIVI · NON CERTIFIANTE | CERTIFICATE OF COMPLETION · NON-ACCREDITED |
| Centre de formation | Training centre |
| Attestation de suivi | Certificate of completion |
| {{workspace}} atteste que **{{name}}** a suivi en ligne la formation **« {{path}} »** et validé l’ensemble de ses modules. | {{workspace}} certifies that **{{name}}** completed the online course **“{{path}}”** and passed all of its modules. |
| Formation validée le {{date}} | Course completed on {{date}} |
| Module · Statut · Quiz | Module · Status · Quiz |
| Validé | Passed |
| Pour {{workspace}} | On behalf of {{workspace}} |
| Document généré le {{date}} | Document generated on {{date}} |
| Attestation n° {{id}} | Certificate no. {{id}} |
| Attestation de suivi, non certifiante. Elle indique que les modules ont été suivis et validés en ligne ; elle ne vaut ni diplôme, ni certification, ni habilitation. | Certificate of completion, non-accredited. It shows that the modules were completed and passed online. It is not a diploma, a certification or a qualification. |
| {{workspace}} · centre de formation | {{workspace}} · training centre |
| Page 1 / 1 | Page 1 of 1 |

Date en anglais : « 17/11/2026 » en en-GB (même forme qu'en français), ou « 17 November 2026 » si l'on préfère la forme longue, plus lisible pour un document officiel. Recommandation : la forme longue dans les deux langues.
