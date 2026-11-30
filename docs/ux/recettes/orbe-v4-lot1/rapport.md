# Recette réelle : orbe v4, lot 1 (lecteur et réglage de la démo), 0e70c66

**Référence** : `docs/ux/propositions/orbe-v4-integration/spec.md` et sa planche d'intégration.

**Banc** :
- `claude/dev-mvp` à 0e70c66 (commits d70ea5b à 0e70c66) ;
- app et lecteur lancés comme en CI, faux backend, données fictives ;
- Chromium en clair et en sombre, à 1280 × 800 et à 390 px.

**Arbitrages du chef, appliqués** :
- canvas à ×1,79 (taille / 0,56), pour que le globe fasse exactement la taille demandée ;
- pas de touches K ni M dans ce lot : Entrée, Espace et C suffisent ;
- sans CORS, le niveau de la voix est simulé, jamais muet.

**Hors recette** : le déclencheur de Mouvement « changement d'écran » attend le choix du client. Seuls le glissement et l'écart automatique sont jugés ici.

**Tests** :
- e2e `orbe-lecteur` : **21/21, sur 6 passages d'affilée** ;
- e2e `orbe-editeur` : **8/8** ;
- ma sonde sur la pastille quand l'orbe est à gauche.

Lors d'un 7e passage, sur une copie de l'e2e où j'ai ajouté ma sonde, le glissement et l'écart ont échoué une fois. Cet échec ne s'est pas reproduit sur les 6 passages de l'e2e d'origine : à surveiller comme une possible instabilité.

## Verdict : ROUGE, sur un seul point (la pastille sort de l'écran quand l'orbe est à gauche)

| Point | Verdict | Mesure |
| --- | --- | --- |
| Lecteur Bulle : pas d'orbe, three.js jamais chargé | **VERT** | Aucune requête vers three.js. |
| Style Orbe : chargé à la demande | **VERT** | Une seule requête three.js, environ 195 Ko gzip mesurés par le dev (budget de 200 Ko). |
| Place et taille à 1280 px | **VERT** | 72 px, à 24 px du bord droit, centré sur la barre (écart vertical 0). La ligne audio de la bulle et les boutons de voix de la barre laissent la place à l'orbe. |
| Place et taille à 390 px | **VERT** | 48 px, à 16 px du bord, sur la ligne des sous-titres, sans chevaucher la barre ni les sous-titres ; pas de défilement horizontal. |
| États Arrêt, Connexion, Parole, Pause, Erreur | **VERT** | Parole suit le niveau réel de la voix (0,755 mesuré par l'analyseur). Pastille d'icône : Lecture à l'arrêt, Volume en parole, Pause en pause, chargement en connexion, alerte en erreur. |
| Noms accessibles et clavier | **VERT** | « Écouter la voix off », « La voix off parle — mettre en pause » et « Voix off en pause — reprendre la lecture », avec `aria-pressed`. Entrée et Espace lancent ou mettent en pause ; C masque les sous-titres. |
| Pastille du temps au focus ou au survol (orbe à droite) | **VERT** | « 0:00 / 0:03 » et Sous-titres, à gauche de l'orbe, comme sur la planche. |
| **Pastille quand l'orbe est à gauche** (glissé ou écarté) | **ROUGE** | Mesuré au focus : la pastille va de **-100 à 16 px** et le bouton Sous-titres de **-18 à 10 px**. Le bouton est hors de l'écran mais garde le focus au clavier : on ne voit ni le temps ni le bouton qu'on active. Capture : `0e70c66-ux-pastille-orbe-a-gauche.png`. |
| Mouvement : glissement | **VERT** | État Mouvement pendant le glissement ; position gardée. |
| Mouvement : écart automatique | **VERT** | Si la zone cliquable de l'étape passe sous l'orbe, il glisse seul en bas à gauche (left 24) et ne la couvre plus. |
| Clair et sombre, affichages B, C et D | **VERT** | Aura en clair par défaut, Nacre une fois choisie, orbe d'origine en sombre. |
| Repli sans WebGL, ou three.js bloqué | **VERT** | Globe CSS, le bouton marche, aucune erreur. |
| Mouvement réduit | **VERT** | Déplacement et écrasement nuls (sonde du moteur). |
| Performance | **VERT** | Un seul canvas WebGL vivant ; la boucle s'arrête quand l'onglet est caché et reprend au retour. |
| Clignotement | **VERT** | 0 flash sur le globe, 1 par seconde au plus sur un petit bloc, en clair comme en sombre (limite : 3). |
| Réglage de la démo (éditeur) | **VERT** | « Lecteur audio » propose Bulle, Barre du lecteur et Orbe. La ligne « Sur fond clair » (icône sun) n'apparaît qu'avec Orbe. Médaillon, Aura « par défaut » et Nacre ont des vignettes de 18 px en @2x. Le choix est enregistré (`player: orb`, `orbLook: pearl`) et retrouvé après un passage par Barre. |
| Taille du canvas (×1,79) | **VERT**, 1 remarque | Le globe a bien la taille demandée. |

## Correction attendue (point ROUGE)

- La pastille s'ouvre **du côté où il y a de la place** : à gauche de l'orbe quand il est dans la moitié droite de la fenêtre, à droite sinon (`left: calc(var(--orb) + 8px); right: auto`).
- Recalcul à chaque fin de glissement et après l'écart automatique.
- e2e : orbe à gauche, focus sur l'orbe, la pastille et le bouton Sous-titres sont **entièrement dans la fenêtre**.

## Remarques non bloquantes

1. **Halo rogné au bas de la fenêtre** (1280 px) : le canvas fait 128 px pour un globe de 72 px. L'orbe étant centré sur la barre, le bas du canvas dépasse la fenêtre d'environ 7 px, et son bord droit d'environ 4 px. Le halo est presque transparent à cet endroit et ça se voit peu. Si on veut l'éviter : `right: max(24px, (128 − 72) / 2 px)`, soit 28 px, ou remonter l'orbe de 8 px.
2. **Icône d'état** : Lecture à l'arrêt montre l'action, les autres montrent l'état (Volume, Pause). C'est cohérent avec la spec, qui demandait une icône Pause en pause, donc accepté. À revoir avec le client s'il trouve l'icône Volume ambiguë.

Captures :
- `0e70c66-orbe-lecteur-arret.png`, `-parole.png`, `-sombre.png`, `-390.png`, `-sans-webgl.png`, `-ecart.png` ;
- `0e70c66-orbe-editeur-liste.png` ;
- `0e70c66-ux-pastille-orbe-a-gauche.png`.

Demandes concernées : orbe v4, lot 1 (lecteur, style « Orbe », réglage de la démo « Lecteur audio » et « Sur fond clair », tailles, états, clavier, mouvement réduit, repli sans WebGL, glissement et écart automatique).

## Contre-recette sur a1490f7 (commits 7c78ded, b3c596b, 0e1b60f et a1490f7) : VERT

**Tests** :
- e2e `orbe-lecteur` : **25/25**, avec les nouveaux contrôles de la pastille et du halo ;
- e2e `orbe-editeur` : **9/9** ;
- ma sonde, indépendante de l'e2e, au **focus** et au **survol**, orbe à droite puis à gauche.

| Point | Verdict | Mesure |
| --- | --- | --- |
| Pastille, orbe à droite (1280 px) | **VERT** | Elle s'ouvre à gauche de l'orbe, de 1060 à 1176 px, entièrement dans la fenêtre, au focus comme au survol. Le bouton Sous-titres est visible. |
| Pastille, orbe à gauche (1280 px, après l'écart automatique) | **VERT** | Elle s'ouvre **à droite** de l'orbe, de 104 à 220 px, entièrement dans la fenêtre, au focus comme au survol. Le bouton Sous-titres est visible. Avant le correctif : de -100 à 16 px. |
| Pastille à 390 px | **VERT** (e2e) | Orbe à droite : pastille de 194 à 318 px. Orbe glissé à gauche : pastille à sa droite, de 66 à 190 px. Entière dans les deux cas. |
| Halo | **VERT** | Il reste entier en bas (l'orbe est remonté de 8 px ; marge de 1 px sous le canvas). Sur le côté, le canvas dépasse encore de 4 px, mais cette bordure est transparente : sur les 2 dernières colonnes de l'écran, le plus grand écart de couleur avec le fond est de 8 sur 765. Invisible. |
| Non-régression du lot | **VERT** | Bulle sans three.js ; tailles 72 et 48 px ; états, noms accessibles, Entrée, Espace et C ; un seul canvas ; boucle arrêtée onglet caché ; repli sans WebGL ; mouvement réduit ; 0 flash ; glissement et écart automatique ; réglage de la démo. Tout est inchangé. |
| Stabilité de l'e2e | **VERT** | Il attend désormais sur l'état. Le dev l'a fait passer 10 fois de suite, et il est passé à chacun de mes 3 passages. |

**Mouvement** : le déclenchement est maintenant regroupé en un seul endroit (`cueMoving`). Le déclencheur « changement d'écran » attend toujours le choix du client : il n'est pas jugé ici.

Captures : `a1490f7-pastille-orbe-a-gauche.png` (orbe écarté en bas à gauche, focus, pastille à droite) et `a1490f7-pastille-orbe-a-droite.png` (survol, pastille à gauche, halo).

**Bilan : le lot 1 de l'orbe v4 est VERT.**

Demandes concernées : orbe v4, lot 1, contre-recette sur a1490f7 (pastille à droite et à gauche, à 1280 et à 390 px, au survol et au focus ; halo ; non-régression).

## Retouche demandée après la contre-recette : fond du bouton Sous-titres dans la pastille

**Constat** (relevé à l'écran) :
- la pastille est une gélule de 36 px, arrondie à 18 px ;
- le bouton Sous-titres activé a un fond de 28 px, presque carré (arrondi de 6 px, `.p-voice-cc-btn`) ;
- au bout de la gélule, les deux formes se contredisent.

Planche : `captures/pastille-sous-titres.png` (vrai lecteur, zoom ×3).

**Correction (A, recommandée)** :
- `.p-orb-pill .p-voice-cc-btn { border-radius: 999px; }` : bouton rond de 28 px ;
- `.p-orb-pill { padding-right: 4px; }`, aussi en `.is-left` : la marge fait 4 px tout autour et le rond est concentrique à la gélule (rayon 14 = 18 − 4) ;
- activé : disque teinté et icône rose ; désactivé : pas de fond et icône grise. L'état se voit par la forme et pas seulement par la couleur.

**Variante B** (aucun fond) : acceptable seulement avec l'icône Lucide `captions-off` quand les sous-titres sont désactivés. Sans elle, l'état ne tiendrait qu'à la couleur.

**Règle générale** : un contrôle à fond posé dans un conteneur arrondi suit son arrondi (rayon intérieur = rayon extérieur − marge).

## Contrôle sur main c83b3f3 (orbe déplacé en transform) : inchangé à l'œil

- e2e `orbe-lecteur` sur main : **26/26**, avec la pastille à droite et à gauche, l'écart automatique (left 24, en bas), le mouvement réduit et 390 px.
- Sonde, en clair et en sombre :
  - **Départ** : l'orbe est au même endroit qu'au lot 1 (1184 × 699, à 24 px du bord droit) ; la position passe maintenant par `transform`, avec left et top à 0.
  - **Glissement** : sur 10 pas de 60 × 30 px, le centre de l'orbe reste sous le pointeur, avec un écart de 0 px à chaque pas. L'orbe arrive exactement où on le lâche, puis revient à Arrêt. Aucune erreur.
  - **Écart automatique** (capture `orbe-lecteur-ecart`) : orbe en bas à gauche, halo entier, pastille à sa droite. C'est identique à a1490f7.
