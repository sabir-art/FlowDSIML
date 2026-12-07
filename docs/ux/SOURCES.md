# Sources de l'UX ramenées sur `main`

Copie des fichiers de référence depuis la branche `claude/ux-design-system` (commit `c5ce2924`), le
1ᵉʳ décembre 2026. Copie de fichiers, sans fusion de branches. La branche UX n'a pas été modifiée.

But : la spec et la maquette d'un lot sont sous les yeux de l'agent dev, sur la branche où il code.

## Ce qui a été copié (824 fichiers : 794 nouveaux, 30 mis à jour)

| Dossier | Contenu |
|---|---|
| `specs/` | Toutes les specs en texte (85 fichiers après copie, contre 37 avant) |
| `maquettes/` | Toutes les maquettes HTML (736 pages), leurs CSS et scripts. Les dossiers `refonte/lot*` et `refonte/ext02` contiennent une page par écran, thème et largeur |
| `propositions/` | Propositions de l'UX : textes, HTML, CSS |
| `aide/`, `i18n/`, `emails/` | Textes de l'aide, chaînes d'interface, gabarits d'e-mails |
| `audit/`, `revues/`, `a11y/`, fichiers à la racine | Audits, revues, composants, identité, inventaire de livraison |
| `brand-tutoclic/` | Logos et symboles en SVG |

Pour les 30 fichiers déjà présents sur `main` avec un contenu différent, la version de la branche UX
était la plus récente (dates des derniers commits comparées fichier par fichier) : elle a été reprise.

## Ce qui n'a pas été copié, et pourquoi

| Exclu | Poids sur la branche UX | Raison |
|---|---:|---|
| Images PNG des maquettes (732) | 74 Mo | Rendus des pages HTML : la page HTML est la source, et elle se rouvre dans un navigateur |
| Images et vidéos des propositions | 59 Mo | Illustrations ; le texte et le HTML sont copiés |
| Planches PNG des specs (29) | 16 Mo | Voir la note ci-dessous |
| `recettes/`, `recette/`, `captures/`, `conformite/` | 55 Mo | Preuves et verdicts de recette, pas des références pour coder |
| `store/` | 2,5 Mo | Fiche de la boutique : déjà dans `docs/extension/store` |
| `ci/` | 5 Ko | Script de la branche UX, hors périmètre |
| Polices `.woff2`, icône `.ico` | moins de 1 Mo | Binaires déjà présents dans l'app |

Note sur les planches des specs : aucune n'a été gardée. Une spec qui cite une planche PNG garde son
lien, qui ne s'ouvre pas sur `main`. La planche se lit sur la branche UX, au même chemin. Si une
planche s'avère indispensable à un lot, l'ajouter seule, compressée, avec le lot.

## Deux fichiers laissés dans leur version de `main`

- `a11y/declaration-accessibilite.md` : la version de `main` est la plus récente.
- `maquettes/reference/assets/reference.css` : ce fichier est la source de
  `apps/web/src/styles/maquette-peau.css` (généré par `scripts/maquette-css.py`). La version de la
  branche UX est plus récente, mais la reprendre demande de régénérer la feuille de l'app, ce qui
  revient à la session dev. À arbitrer par le lead.

## Poids

Le dossier `docs/ux` passe de 17 Mo à 53 Mo sur le disque. Ce sont des fichiers texte : Git les
compresse bien, et beaucoup de pages ne diffèrent que par le thème. Si ce poids gêne, la première
réduction possible est de ne garder que les pages `-clair-1440` des dossiers `refonte/lot*`.

## Contrôles faits après la copie

- Aucun motif de secret (clés Supabase, JWT, secrets de webhook, clés de fournisseurs).
- Adresses e-mail : uniquement des domaines fictifs (`.example`, `example.com`, `example.org`).
- `scripts/build-help-kb.mjs --check`, `scripts/build-legal.mjs --check`, `pnpm format:check` : verts.

## Pour la suite

Avant chaque lot visuel, le lead recopie ici les specs et maquettes du lot. L'idéal est que la
branche UX reparte régulièrement de `main` (voir `docs/tech/audit-architecture.md`, problème 5.2).

## Ajouts de la branche UX depuis la copie (à reprendre sur `main` avec le lot concerné)

| Date | Fichiers | Lot | Rôle |
|---|---|---|---|
| 03/12/2026 | `maquettes/refonte/video-zoom-01/webcam-barre.html` et ses 7 PNG | VIDEO-ZOOM-01 §1b (règle D13) | Menu Webcam de la barre de capture vidéo : vignette de 32 px, Position (4 coins), Taille (Petite, Moyenne, Grande), webcam indisponible ; clair et sombre. Fait foi avec `specs/video-zoom-01/spec.md` §1, point 1 |
| 03/12/2026 | `maquettes/refonte/video-zoom-01/webcam-editeur.html` et ses 5 PNG | VIDEO-ZOOM-01 §1b | Section Webcam du panneau de l’étape vidéo (Afficher, Position, Taille ; affichée et masquée) et ligne Webcam de la frise ; clair et sombre. CSS de `propositions/inspector-01/source/` |
| 07/12/2026 | `maquettes/refonte/l41-auto-par-niveau/auto-par-niveau.html` et ses 5 PNG | L41 §4 (Auto par niveau) | Bloc « Ce que fait « Auto » » de la Console : une règle par effort (Rapide, Équilibré, Approfondi), repli, modèle non proposé ; aperçu du menu Modèle et effort ; clair et sombre |
