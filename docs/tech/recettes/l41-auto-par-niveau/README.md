# Recette L41 §4 : « Auto » selon l'effort (Console › Modèles IA)

Maquette : `docs/ux/maquettes/refonte/l41-auto-par-niveau/auto-par-niveau.html` (états A et B, clair et sombre).
Spec : `docs/ux/specs/l41-console-modeles-ia.md` §4. Captures produites par `e2e/console-modeles.e2e.cjs`
(`SHOTS_DIR=… [THEME=dark]`), données fictives.

| Capture (clair / sombre) | Ce qu'elle montre |
| --- | --- |
| `auto-par-niveau-a.png` / `-sombre.png` | État A : Sonnet, Opus et Haiku proposés ; Rapide → Haiku, Équilibré → Sonnet, Approfondi → Opus, repli « Le suivant de la liste » après un filet ; aperçu Modèle (Auto, Modèle standard, avancé, léger) et Effort (Équilibré coché) |
| `auto-par-niveau-b.png` / `-sombre.png` | État B : Opus n'est plus proposé ; Approfondi garde « Claude Opus (non proposé) », bordure orange, « Non proposé : Auto utilise Claude Sonnet » ; l'aperçu n'a plus « Modèle avancé » |

Départ réel, page entière, en clair (recette UX) :

| Capture | Ce qu'elle montre |
| --- | --- |
| `auto-par-niveau-depart.png` | Haiku non proposé par défaut : le bandeau « 1 règle d'Auto vise un modèle qui n'est plus proposé : Rapide. » et la ligne Rapide en orange (« Claude Haiku (non proposé) », « Non proposé : Auto utilise Claude Sonnet »), visibles ensemble |
| `auto-par-niveau-depart-haiku.png` | même page juste après avoir coché Claude Haiku : plus de bandeau, Rapide sans orange, « Modèle léger » dans l'aperçu |

## Comportement

- Une règle par niveau (Rapide, Équilibré, Approfondi), puis le repli « Modèle indisponible ou quota atteint · Pour
  les trois niveaux ». « Le suivant de la liste » n'est proposé que pour le repli (aussi refusé par le serveur et la
  base pour un niveau).
- Les règles « Demandes courtes » et « Analyse de toute la démo » ne sont plus affichées. Sans effort choisi
  (assistant actuel), le serveur applique la règle Équilibré.
- Aperçu : libellés génériques tant que le client n'a pas répondu (AGENT-01, question 4), un par modèle ; aucun nom
  réel de modèle.
- **Départ réel** : Haiku n'est pas proposé par défaut, la règle Rapide le vise ; la Console le signale (« Rapide »
  en orange, bandeau). Décision du chef (option a) : l'avertissement reste, l'administrateur règle la situation.

## Vérifications

`e2e/console-modeles` : 68/68 en clair et en sombre (aperçu en deux sections, Auto et Équilibré cochés, aucun nom
réel ; quatre règles et plus d'anciennes ; « Le suivant de la liste » seulement pour le repli ; filet avant le
repli ; départ réel ; états A et B ; règle enregistrée et journal « Auto · Équilibré » ; 4 règles empilées à 8 px à
390 px). Deno : `_shared/ai` et `ai/` au vert (Auto sans effort = Équilibré, règles par niveau).
