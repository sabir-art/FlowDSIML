# Recette des dates en-GB : check-list

Spec : `../../specs/dates-en-gb.md`. Lot à part, livré **après ERR-01**. Faux Supabase et données fictives.

## Préparation

- Interface en anglais : Profil › Language › English, ou `locale: 'en-GB'` dans le contexte Playwright, plus le réglage de langue du profil.
- Fixer l'horloge sur un instant connu (par exemple `2026-11-17T14:32:00`, fuseau Europe/Paris), pour comparer le texte exact.
- Une démo **en anglais** pour le lecteur et les exports, et une démo **en français** pour la contre-épreuve.

## Code

- [ ] `intlLocale()` existe dans `packages/core` : il renvoie `en-GB` pour `en*` et `fr-FR` sinon.
- [ ] `grep` ne trouve plus aucun `Intl.DateTimeFormat(i18n.language`, `toLocale*String(i18n.language` ni `DateTimeFormat(lang` sans passer par `intlLocale`.
- [ ] `'en-US'` ne reste que dans `AccessPanel.tsx` › `parisOffset()` (calcul, jamais affiché).

## Écrans (interface en anglais, 1 440 px ; 390 px pour les écrans marqués *)

| Écran | Attendu |
|---|---|
| Démos, liste* | « 17 Nov 2026 » |
| Analytics, Leads, Sessions | « 17 Nov 2026 », heures en 24 h |
| Équipe (invitations, expiration) | « 17 Nov 2026 », heure « 14:32 » dans Inviter |
| Médiathèque* | « 17 Nov 2026 », tailles « 1.2 MB » |
| Paramètres › Utilisation, Assistance IA (renouvellement) | « 1 Dec 2026 » |
| Paramètres › Notifications, Mes données | « 17 Nov 2026, 14:32 » |
| Intégrations › détail du webhook (journal) | « 17 Nov 2026, 14:32 » |
| Éditeur › Historique des versions | « 17 Nov 2026, 14:32 » |
| Partager › Accès, champ de date (DateField)* | format britannique (« 17 Nov 2026 »), et plus de date française |
| Fenêtres IA (quota, Rédiger, Audio) | « 1 Dec 2026 » |
| Vue de la démo (en-tête) | « 17 Nov 2026 » |
| Lecteur : porte d'accès, centre, page publique* | « 17 Nov 2026 » |
| Attestation de suivi du Centre (PDF depuis le lecteur) | **inchangée** : texte entièrement en français, date en chiffres (« 17/11/2026 »), et le PDF déclare `lang=fr-FR`, même avec un navigateur anglais (décision du chef du 10/12). Les exports de démo n'ont pas de date. |
| Extension : relecture HTML et vidéo | « 17 Nov 2026 » |
| Variables de date dans le contenu d'une démo en anglais | britannique (suit la langue de la démo) |

## Contre-épreuves

- [ ] Interface en **français** : rien ne change (« 17 nov. 2026 », « 17 nov. 2026, 14:32 »).
- [ ] Attestation ouverte depuis un navigateur en anglais : `lang` du PDF = `fr-FR` (lecteur d'écran en voix française).
- [ ] Dates relatives (« 2 hours ago », « yesterday ») : inchangées.
- [ ] Nombres : « 4,812 », « 4.1% », inchangés.
- [ ] En sombre et à 390 px : la date en 24 h ne déborde pas (colonnes de date d'Analytics et de l'historique).
