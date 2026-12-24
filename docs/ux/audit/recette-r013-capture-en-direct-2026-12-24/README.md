# Recette UX — tête c7d8b3f0 (r013 écrans 1 à 4, R2-01, bouton occupé, aides)

Date : 24/12/2026. Branche testée : `claude/dev-mvp`, tête `c7d8b3f0`.
Banc : faux Supabase, extension simulée (`capture-direct.e2e.cjs`), données fictives (Acme, Démo CRM).
Spec : `docs/ux/specs/capture-en-direct.md`. Maquette : `docs/ux/propositions/capture-en-direct/`.

## Verdict

**Le fond est OK : 0 P1, 0 P2.** L’intégration est bloquée tant que la CI est rouge, sur un seul contrôle (voir CI ci-dessous).

## Ce qui a été vérifié

| Point | Commit | Résultat |
| --- | --- | --- |
| r013, écrans 1 à 4 | af82d096 | `capture-direct` : 47 ok à 1440 et 23 ok à 390, en clair et en sombre, 0 ko. Conforme à la maquette. |
| R2-01, filtre de source | 8144cfd1, 812a1de5 | À 390 px, le filtre défile avec le fondu, sans recouvrement. 0 débordement de page. |
| Bouton occupé | c69d1af8 | La largeur de « Enregistrer » ne change plus. Comportement vérifié par les tests du dev. |
| Aides et saisie animée | 64012081 | Les trois textes sont conformes. Le champ à variables a « + Variable » et ses pastilles, et le canevas montre l’exemple. |

r013, comparé à la spec :
- **Mes démos :** carte en tête, contour en pointillé, mosaïque, pastille « En direct », « 7 étapes · visible seulement dans ce navigateur », « Voir la capture ».
- **Éditeur :** étapes provisoires à leur place, renumérotées, badge `cloud-off` « Non envoyée », ligne « Les prochaines arriveront ici ». L’inspecteur est remplacé par la phrase prévue.
- **Vue `#/capture` :** bandeau « Rien n’est encore envoyé ». En mode envoi, les étapes passent à « ✓ Envoyée ». En HTML, l’icône `file-code` et « Aperçu de la page après l’envoi. » s’affichent.
- **Bandeaux :** pause, vérification, envoi n sur total avec sa barre, envoi arrêté (Attention), limite atteinte (Erreur). Textes conformes, en clair et en sombre.

Captures :
- `captures/demos-editeur-1440.png`
- `captures/vues-390.png`
- `captures/bandeaux-1440.png`

## Choix du dev, validés

- Le nom accessible d’une étape contient son titre (WCAG 2.5.3). La spec est corrigée (f18be805).
- À la limite, la phrase nomme le plan suivant : Pro depuis Free, Business depuis Pro.
- À 390 px, la vue de la capture n’a pas « Revenir à la capture » dans la barre, comme sur la maquette.
- Sous 1 024 px, l’éditeur montre le bandeau puis la liste des seules étapes provisoires, en lecture. La vue mobile n’a pas de liste, seulement un menu déroulant : ce choix est cohérent.
- Une capture lancée depuis le popup vers une démo existante n’apparaît que par la pastille de sa carte. C’est conforme au §1 de la spec.

## CI de c7d8b3f0 : rouge, à corriger avant l’intégration

« Lint · types · tests · build » échoue sur `check-radius` : deux rayons sont écrits en dur dans `components/capture/live.css`.
- `.lc-bar { border-radius: 3px }` → `var(--fd-radius-round)` : c’est une barre de progression, ses bouts sont ronds.
- `.lc-mos > span { border-radius: 4px }` → `var(--fd-radius-tag)` : ce sont de petites tuiles de la mosaïque.

Les parties « Accessibilité et e2e » et « E2E extension » tournaient encore au moment de cette recette.

## Limites du banc

`capture-animations` s’arrête à la partie lecteur, car le lecteur ne tournait pas sur le port 5174 du banc. Ce n’est pas un défaut : la partie éditeur, qui concerne la saisie animée, donne 20 ok.

## Tête bf39a9f7 : validée

La CI 51610579614 est entièrement verte : 13 contrôles réussis, 1 ignoré (l’instantané des styles).
- **Contenu :** les deux rayons corrigés avec les jetons ; l’annonce masquée du bouton occupé, posée hors de la rangée ; la barre d’envoi animée par transformation ; le nom accessible de `.kpi-band`.
- **Banc :** `capture-direct` donne 47 ok à 1440 px, en clair et en sombre. La barre d’envoi a le même rendu.
- **Verdict : OK, sans réserve.** On peut intégrer r013 (écrans 1 à 4), R2-01, le bouton occupé, les aides, la saisie animée et `.kpi-band`.

Le commit suivant, 81c991b8, fait afficher l’état vide « Aucune capture en cours » à la vue de capture ouverte après un envoi fini. C’est conforme au §3 de la spec. Il est validé sous réserve que sa CI soit verte. **Mise à jour :** sa CI 51615137609 est verte (13 contrôles réussis, 1 ignoré), donc 81c991b8 est validé et toute la plage b40d80ee..81c991b8 peut être intégrée.
