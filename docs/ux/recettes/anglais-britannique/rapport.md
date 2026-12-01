# Recette : anglais britannique dans en.json (1d828cc) et test d'orthographe (8d933c7) : VERT

**Banc** : `claude/dev-mvp` à 8d933c7. App locale, faux backend, profil fictif réglé en anglais (`locale: en`). Chromium à 1440 px.

| Point | Verdict | Mesure |
| --- | --- | --- |
| Valeurs d'en.json | **VERT** | 40 lignes changées dans le diff. **Aucune clé renommée, aucune variable touchée** : comparaison automatique des clés et des `{{…}}` ligne à ligne, 0 écart. `{{color}}` reste un nom de variable. Les 32 clés de ma liste sont couvertes. |
| Écrans en anglais | **VERT** | Sur 6 écrans, aucune forme américaine relevée dans le texte affiché. Exemples : « Training centre », « Centre type », « Demo catalogue », « Main colour », « Help centre » (centre de formation) ; « Theme and colours » (marque) ; « Personalised links » (partage). Distribuer, onboarding et éditeur sont aussi sans forme américaine. |
| Code | **VERT** | Le commit ne touche qu'en.json et 10 articles de `aide/en`. |
| Articles `aide/en` | **VERT** | Les 23 fichiers de la branche sont identiques, octet pour octet, à ma version britannique de `docs/ux/aide/en` : aucun conflit à l'intégration. |
| Test `anglaisBritannique.test.ts` | **VERT** | 3/3. Il interdit -ize, color, center, catalog et organization, avec les exceptions size, resize, seize, prize et « Confluence Data Center ». |

Les quelques mots français restants sur ces écrans sont des **contenus fictifs** des démos et du centre (« Se former aux outils… »), pas des libellés.

Captures : `captures/uk-{centre,marque,partage,distribuer,onboarding,editeur-zoom}.png`.

Demandes concernées : anglais britannique dans en.json et dans l'aide EN, test d'orthographe.
