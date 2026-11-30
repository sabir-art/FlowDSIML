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
