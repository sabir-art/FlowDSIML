# Inventaire : specs validées ↔ app en ligne (main b163f58), 01/12

> **Remplacé par `inventaire-livraison-2026-12-17.md`** (17/12). Ce fichier reste pour l'historique.

Vérifié dans le code de main (fichier:ligne, `fr.json`, `git log`) et, pour l'éditeur, à l'écran (faux Supabase, données fictives, clair et sombre). Classé dans l'ordre de livraison fixé le 01/12. Détail par élément : rapports d'audit A (rail droit), B (contenu de l'éditeur), C (refonte et transverses), D (hors éditeur) ; B et C ont été arrêtés avant la fin, pour limiter la consommation : leurs lignes « non vérifié » restent à voir.

## 1. INSPECTOR-01 v1.1 (priorité 1) : **Pas livré**

Main est exactement la colonne « Avant » des planches v1.1. Aucun commit ne s'y rattache depuis la décision du 26/11.

| Panneau | Statut | Écart principal |
| --- | --- | --- |
| Socle (jetons `--fd-insp-*`, composants `Inspector*`, `.btn.line`, e2e `inspecteur`) | Pas livré | Rien n'existe ; libellés au-dessus des champs (pas de colonne de 92 px), champs blancs à contour, titres en capitales, en-tête de 52 px (48 attendus) |
| **Voix off** | Partiel | Segmenté de source et carte « Nouvelle voix » là (L62) ; pas de région « Synthèse », pas de ligne Langue (phrase « Langue de la démo : français. »), bandeau bleu au lieu du « ? » ; la mention de confidentialité nomme le fournisseur de voix (`ai.voice.notice`) |
| **Étape** | Pas livré | Pas d'aperçu de la bulle en tête, pas de lignes Position, Animation, Chapitre… ; paragraphes d'aide visibles |
| **Hotspot sélectionné** | Pas livré | Pulsation en case à cocher (`HotspotPanel.tsx:155`), pas de retour ‹ ni d'aperçu |
| Points d'intérêt | Partiel | Liste de 46 px avec une icône cible au lieu de la pastille numérotée |
| Bouton d'action | Pas livré | Un interrupteur seul sur un grand vide, sans aperçu |
| Suite du parcours | Partiel | Règle encadrée en pointillé, sans flèche ni lignes « libellé \| contrôle » |
| Flou | Pas livré | Annuler et Appliquer dans l'en-tête de la fenêtre, pas au pied |
| Zoom | Partiel | Pas de vignette avec le cadre |
| Projecteur | Partiel | Curseurs là ; pas de vignette avec le halo ; aide de 5 lignes visible |
| Recadrage | Partiel | Pas d'aperçu en tête ; L/H/X/Y avec libellé au-dessus, sans préfixe ni Lier |
| Image | Livré pour l'essentiel | Un paragraphe d'aide de 4 lignes reste visible |
| Design | Partiel | Pas de « + » dans le titre ; couleurs dans un champ à contour, sans « 100 % » |
| Assistant | Non vérifié | Proposition en carte non générée sur le banc |
| Réglages de la démo | Pas livré | Toutes les sections ouvertes (2 ouvertes et 5 repliées attendues) |

## 2. Voix, sous-titres, vue par mode

| Spec | Statut | Écart principal |
| --- | --- | --- |
| **L62 Voix off** | Partiel | Livrés : source sans perte (dbe4f72), carte « Nouvelle voix » (43d3541), sélecteur de voix (8062e8c). Pas livrés : liste Langue avec drapeau, **aperçu avant de générer**, **position du lecteur**, **lecteur visible et déplaçable dans l'éditeur**, muet côté visiteur ; « Générer la voix » à 32 px (40 attendus) ; variables en `{{…}}` dans Texte lu |
| **L30b Voix et sous-titres** | Livré | Mineurs : pas de réglage de vitesse ; le quota atteint ne dit pas « Il se renouvelle le… » |
| **Vue du mode (extension, r054, spec 0.3.3 §2)** | Pas livré | Ni sur main ni sur dev-mvp : un clic sur un mode démarre toujours (« Un clic démarre la capture. », `lib/i18n.ts:420`) ; pas de vue du mode avec réglages et « Démarrer la capture » |

## 3. Autres specs validées non livrées ou partielles

| Spec | Statut | Écart principal |
| --- | --- | --- |
| Éditeur P1 (21/11) | Partiel | P1-2 « Depuis une autre démo… » et P1-4 état vide commun des panneaux pas livrés ; P2-1 « Améliorer avec l'IA » pas livré ; menu d'étape sans « Télécharger la capture » |
| **L63 Assistant (25/11)** | Partiel | Seul le choix du modèle est livré ; la présentation des corrections (étiquette du champ, surlignage, « Tout appliquer ») n'est pas là, l'ancien texte est barré (`ai.css:75`) |
| **INVITE-01** | Pas livré | Lien inconnu : « Invitation introuvable. » ; pas d'états expirée ou utilisée, pas de « Demander une nouvelle invitation » ; un seul statut « Invité » dans Équipe, « Renvoyer » désactivé (`Members.tsx:390`) |
| A2 Éditeur avancé | Partiel | Pas de surcharge par étape (§1), pas d'« Appliquer à… » par réglage (§10), fond « Image » du pop-up absent ; pas de badge « n choix » |
| A1 et F1 Partage | Partiel | Passer en accès public : ni confirmation ni avertissement RGPD (`AccessPanel.tsx:205`) ; bouton pop-up d'Intégrer sans texte, position ni ouverture auto ; format « Lien texte » absent |
| L65 Partager | Partiel | Intégrer, Liens personnalisés et Page de la démo gardent la pastille d'accès dans l'en-tête (`SharePage.tsx:437`) ; fenêtre « Nouveau lien personnalisé » en `{{clé}}` |
| L11 Partage sécurisé | Partiel | Carte « Accès à la démo » plus affichée (`AccessSummary` inutilisé) ; pas de champ Message ; lien personnel valable 1 h (30 min attendues) |
| L46 Variables | Partiel | `{{company}}` visible dans Réglages › Variables utilisées (`SettingsTab.tsx:241`) et dans les extraits de recherche ; titre de la page personnalisée sans « + Variable » |
| L12 Gains éditeur | Partiel | « Appliquer à » en interrupteur au lieu d'un choix ; pas de raccourci Z ; rail « Flou » au lieu de « Flou ou masque » |
| L19 Analytics | Partiel | Filtres non appliqués aux onglets Sondages et Segments ; « Clics CTA » remplacé par « Fins de démo » en Temps réel |
| F3 et F4 Formation | Partiel | Pas de pilotage par structure (carte de chaleur) ; pas de sections « Collection » ni « Automatique » dans le centre |
| RADIUS-01 | Partiel | Seule l'étape 1 (`packages/ui`) ; pilules à côté de coins arrondis encore dans l'éditeur et Analytics |
| EMPTY-01 | Partiel | Livré pour les Paramètres seulement |
| MOTION-01 | Livré | Mineurs : le panneau d'outil disparaît d'un coup à la fermeture (240 ms attendus) ; jeton `fade-reduced` absent |
| L48-B États vides | Livré pour l'essentiel | Titres Parcours et Leads manquants ; QuotaDialog sur l'ancien gabarit |
| L18 Éditeur avancé | Livré | Mineur : « Médiathèque pleine… » remplacé par l'alerte de quota générique |
| L48-G Types | Livré | Icône Box au lieu de Map ; 4ᵉ catégorie « Démo vidéo » non prévue |
| Deltas T5 et T9 | Partiel | T5 non suivi dans « Nouvelle démo », T9 dans les filtres |
| Retours 24/11 (§3) | Partiel | Logo de Design : « Médiathèque » au lieu de « Choisir dans la médiathèque » ; « Exporter (PDF, GIF) » encore dans le menu ⋯ |

**Reportés volontairement (décision écrite)** : PDF « mode d'emploi » complet (L15), SCORM léger (L16), domaine personnalisé (vague B).

**Livrés** : L48-E, L30, L41, L42, L43, L47, L48-A, L48-C, L48-D, L48-F, L13, L14, F2, L21 (étape vidéo), L23, L40, L44, L45, L52, L60, L64, L66, L46-bis, COMP-01, CHOIX-01, SETTINGS-HDR-01, EXT-02, AUTH-ILL, MOB-01, e-mails, retours du 21/11 (éditeur).

## 4. Ensuite, dans l'ordre du 01/12

| Lot | Statut | Référence |
| --- | --- | --- |
| Centre de formation, guide v2 | Pas livré (nulle part) | `propositions/centre-formation-clarte/` §2.4 et §2.4 bis (0b7c6eb) |
| Vidéo et zoom | Pas livré | `specs/video-zoom-01/spec.md` (e02ca6a) |
| Agent (AGENT-01) | Pas livré | `specs/agent-01-assistant-agent.md` et la planche HD (d3a4787), §6 largeur du panneau (79b1070) |
| Extension 0.3.7 | — | dont la vue du mode (§2 ci-dessus) |

Demandes concernées : question du client « pourquoi les fonctionnalités travaillées en UX/UI ne sont-elles pas encore dans l'outil ? » ; liste de rattrapage du dev (01/12).
