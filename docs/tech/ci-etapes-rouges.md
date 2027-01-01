# Étapes rouges de la CI et de la nuit : causes et correctifs

État au 1ᵉʳ décembre 2026, commit `5510b5b` de `main`. Sources : CI `46718105421` et contrôle de
nuit `e2e-complet` du même commit (181 tests lancés, 9 en échec).

Ce document donne le correctif exact de chaque test. Les fichiers de test ne sont pas modifiés ici :
les correctifs sont à appliquer par la session dev.

## Résumé

| Test                                 | Où il échoue         | Cause                                                                    | Qui corrige                       |
| ------------------------------------ | -------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| `bulle-precedent`                    | CI et nuit           | Déjà corrigé par le dev                                                  | À intégrer sur `main`             |
| `presentateur-complet`               | CI et nuit           | Déjà corrigé par le dev                                                  | À intégrer sur `main`             |
| `onboarding-import`                  | CI et nuit           | Déjà corrigé par le dev                                                  | À intégrer sur `main`             |
| `adresse-demo`                       | Nuit                 | Test en retard sur l'interface                                           | Dev, correctif 1                  |
| `analytics-avance`                   | Nuit                 | Sélecteur ambigu dans le test                                            | Dev, correctif 2                  |
| `formation-contenu`                  | Nuit                 | Mesure de contraste prise pendant une animation                          | Dev, correctif 3                  |
| `suggestions`                        | Nuit                 | Espace insécable non prévue par le test                                  | Dev, correctif 4                  |
| `cloche-build`                       | Nuit                 | Le workflow de nuit ne sert pas le build de production                   | Lead, correctif 5                 |
| `espacements`                        | Nuit                 | Plafond de 900 s par test, le test dure environ 1 140 s                  | Lead, correctif 5                 |
| `temps_reel_espace.test.sql` (pgTAP) | CI, autour de minuit | Test sensible à l'heure                                                  | Dev, correctif 6                  |
| `mouvement`                          | CI, par moments      | Course : contrôle pris pendant les micro-transitions du mouvement réduit | Dev, correctif 7 (fait, 7b57d8f8) |

Aucun de ces six derniers échecs ne révèle un défaut de l'app : quatre viennent des tests, deux du
workflow de nuit. Les quatre correctifs de tests ont été vérifiés en local, sur des copies des
fichiers hors du dépôt, contre les serveurs de développement : chaque test passe en entier.

## Correctif 1 : `apps/web/e2e/adresse-demo.e2e.cjs`

**Cause.** Le test attend une ligne repliable « Adresse personnalisée ». Depuis la planche 2 de la
fenêtre Partager, l'adresse est une section toujours ouverte (`SharePage.tsx`, `AddressField` dans
`.shl-sec`), ce que `partager.e2e.cjs` vérifie déjà. Le bouton cherché n'existe plus.

**Correctif.** Supprimer les lignes 45 à 52 :

```js
// §1.3 : l'adresse personnalisée est une ligne repliable du mode Lien
const fold = page.getByRole('button', { name: 'Adresse personnalisée', exact: true });
await fold.waitFor();
ok(
  (await fold.getAttribute('aria-expanded')) === 'false',
  'ligne « Adresse personnalisée » repliée par défaut',
);
await fold.click();
```

et supprimer la ligne 97 :

```js
await page.getByRole('button', { name: 'Adresse personnalisée', exact: true }).click();
```

Les lignes qui suivent (`#sh-slug`, puis `.sh-addr-ro` pour le rôle lecteur) attendent déjà le bon
élément. Résultat en local : 13 contrôles verts.

## Correctif 2 : `apps/web/e2e/analytics-avance.e2e.cjs`, ligne 490

**Cause.** Après l'enregistrement d'une alerte, `getByText('Clic sur le bouton d’action')` trouve
deux éléments : le nom de l'alerte dans la liste (`button.l19-al-name`) et la valeur d'une liste
déroulante « Quand » (`.fd-sel__value`). Playwright refuse un sélecteur ambigu.

**Correctif.** Viser la ligne de la liste par son rôle :

```js
// avant
await page.getByText('Clic sur le bouton d’action', { exact: true }).waitFor();
// après
await page.getByRole('button', { name: 'Clic sur le bouton d’action', exact: true }).waitFor();
```

Résultat en local : 75 contrôles verts.

## Correctif 3 : `apps/web/e2e/formation-contenu.e2e.cjs`, après la ligne 108

**Cause.** axe-core analyse la fenêtre « Publier » pendant son animation d'entrée. Les couleurs
mesurées sont des couleurs en cours de fondu (`#6c7783` au lieu du jeton `--fd-color-text-subtle`
`#5f6b78`), d'où un contraste de 4,24 pour 4,5 attendu. Fenêtre affichée, le contraste est conforme.

**Correctif.** Attendre la fin des animations de la fenêtre avant l'analyse :

```js
const dlg = page.locator('dialog.gdpr-dialog[open]');
await dlg.waitFor();
// Fin de l'animation d'entrée : axe mesure les couleurs finales, pas celles du fondu
await dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
```

Résultat en local : 19 contrôles verts. Le même geste vaut pour tout test qui lance axe juste après
l'ouverture d'une fenêtre.

## Correctif 4 : `apps/web/e2e/suggestions.e2e.cjs`, ligne 183

**Cause.** Le texte affiché contient une espace insécable après « sur » (`locales/fr.json`, clé
`ai.suggest.limited`, conforme aux règles de typographie). L'expression du test attend une espace
ordinaire. La demande envoyée contient bien 100 textes : seule la comparaison du libellé échoue.

**Correctif.** Accepter les deux espaces :

```js
// avant
/^Analyse limitée aux 100 premiers textes sur 12\d : .* à partir de l’étape 2/.test(txt),
// après
/^Analyse limitée aux 100 premiers textes sur\s12\d : .* à partir de l’étape 2/.test(txt),
```

Résultat en local : 21 contrôles verts.

## Correctif 5 : `.github/workflows/e2e-complet.yml` (workflow de nuit)

**Causes.**

- `cloche-build` a besoin du build de production servi sur le port 5175. Le workflow de nuit ne lance
  que les serveurs de développement : connexion refusée.
- `espacements` dure environ 1 140 secondes ; la boucle coupe chaque test à 900 secondes (code 124).
- La tâche dure 7 190 secondes pour un plafond de 120 minutes : elle est à sa limite.

**Correctif.** `ci.yml` lance maintenant toute sa liste à chaque push et chaque nuit (121 tests sur
181, dont ces deux-là dans les bonnes conditions). Le workflow de nuit n'a plus qu'à lancer les
autres. Dans l'étape « Lancer tous les e2e », au début de la boucle :

```bash
for f in e2e/*.e2e.cjs; do
  # Déjà lancé par ci.yml, à chaque push et chaque nuit : pas de doublon ici
  grep -q "node $f" ../../.github/workflows/ci.yml && continue
  total=$((total + 1))
```

La nuit ne lance plus qu'une soixantaine de tests, et les deux échecs de workflow disparaissent.

## Correctif 6 : `supabase/tests/temps_reel_espace.test.sql`, lignes 46 et 52

**Cause.** Vu sur la CI `46765430009`, lancée à 23 h 00 UTC, soit 0 h 00 à Paris. Le test insère une
fin de démo à `now() - interval '10 minutes'` et un lead à `now() - interval '90 seconds'`, puis
attend qu'ils comptent « du jour ». La fonction calcule le jour à l'heure de Paris
(`20261201270000_temps_reel_espace.sql`, ligne 17). Entre 0 h 00 et 0 h 10 à Paris, ces événements
tombent la veille : les contrôles 3 et 4 échouent. Le test est donc rouge dix minutes par jour, sans
lien avec le code poussé.

**Correctif.** Ne jamais dater ces deux événements avant le début du jour de Paris :

```sql
-- ligne 46 (demo_complete) : remplacer  now() - interval '10 minutes'  par
greatest(now() - interval '10 minutes', date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
-- ligne 52 (lead) : remplacer  now() - interval '90 seconds'  par
greatest(now() - interval '90 seconds', date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
```

Ce correctif n'a pas été lancé : il est à vérifier par le dev avec `supabase/tests/local/run.sh`.

## Correctif 7 : `apps/web/e2e/mouvement.e2e.cjs` (fait, 7b57d8f8, accepté par le lead)

**Cause.** En mouvement réduit, un garde-fou global donne à chaque élément `transition: all 0,01 ms`.
Après la suppression d'une étape, une vague de ces micro-transitions arrive 100 à 200 ms plus tard.
Le contrôle « aucune autre animation que des fondus » listait les animations à ce moment-là et
pouvait les compter. Avec le zoom du canevas (VIDEO-ZOOM-01 §5), la vague tombait plus souvent
pendant la mesure.

**Correctif.** Le test attend la fin de ces micro-transitions avant de lister les animations. Les
animations visibles restent toutes contrôlées : rien n'est assoupli.

## Correctif 8 : `enregistrement-echec` (main rouge du 10/12, d9c9aac3) : défaut du produit

**Symptôme.** Part 2, « Éditeur : bandeau d'erreur à l'échec définitif seulement » : 4 écritures au lieu de 3
après les essais à 5 s et 20 s, puis tout le reste décalé (bandeau trop tôt, effacé trop tard). Intermittent :
1 passage sur 5 en local, 12 sur 12 avec 6 instances en parallèle.

**Cause.** Un défaut du produit, pas le test. `VarTextField` appelait `editor.setEditable(!disabled)` ; dans
Tiptap 2, `setEditable(editable, emitUpdate = true)` émet un événement « update » par défaut, et `onUpdate`
appelle `onChange` avec le texte actuel. Chaque fois que le champ passait de lecture seule à modifiable, ou que
l'éditeur était recréé (libellé du champ arrivé avec la suite des textes, L33), la valeur inchangée était réécrite
en base. Sur une machine chargée, cette écriture tombait pendant la panne simulée et comptait comme un essai de
plus. Pour les utilisateurs : écriture inutile à l'ouverture, qui peut réécrire une valeur ancienne si un autre
membre vient de modifier le champ.

**Correctif.** `setEditable(!disabled, false)` : changer l'état du champ n'est plus une saisie. Test unitaire
`VarTextField.test.tsx` (rouge avant le correctif). Le test e2e n'est pas modifié.

## Correctif 9 : `player-robustesse` (CI de branche rouge du 10/12, 496e6043) : défaut du produit

**Symptôme.** « E2E publication », cas « Retour du réseau détecté par le navigateur » : après les 6 « ok » du
réseau coupé, `.p-img` n'apparaît pas en 5 s (« Timeout 5000ms exceeded »). Intermittent : 1 passage sur 20 en
local.

**Cause.** Une course dans le produit. L'écran « Connexion impossible » (`SysScreen`, `apps/player/src/Gate.tsx`)
n'ajoutait son écoute de l'événement `online` que dans un `useEffect`, que Preact exécute après l'affichage (frame
suivante). Le test attend le titre puis rebranche aussitôt le réseau : si l'événement partait entre l'affichage et
l'effet, rien ne l'écoutait, l'ouverture n'était jamais relancée. Pour un vrai visiteur : un retour du réseau juste
à l'apparition de l'écran restait sans effet. La police auto-hébergée (P2, même commit) a pu élargir la fenêtre en
ajoutant du travail au premier affichage, sans la créer.

**Correctif.** L'écoute est posée dans un `useLayoutEffect`, avant l'affichage. Test unitaire
`apps/player/src/gateOnline.test.tsx` (événement `online` émis aussitôt après le rendu ; rouge avant le correctif).
Le test e2e et ses délais ne sont pas modifiés.

## Correctif 10 : `player-robustesse`, « Démo supprimée : capture déjà préchargée affichée » : test fragile

**Symptôme.** 3 passages sur 30 en local : après la suppression simulée, l'étape 2 n'affiche pas sa capture.

**Cause.** Le test supposait un ordre qu'il ne garantissait pas. Le lecteur précharge la capture suivante dans un
effet, après l'affichage de l'étape ; le test passait la démo en « supprimée » (toute image autre que s1 en 404) dès
que la capture 1 était visible. Si la requête de préchargement de s2 arrivait après, s2 n'était jamais en cache. Le
produit est correct.

**Correctif.** Le test attend la réponse 200 de s2 (`waitForResponse`, posée avant le chargement de la page) avant
de supprimer la démo : la condition « préchargée avant la suppression » est vérifiée au lieu d'être supposée.
L'assertion et les délais sont inchangés.

## Correctif 11 : `demo-melangee`, « étape 2 : ni bulle de guide, ni rangée du Sandbox » (part 6)

**Symptôme.** 4 échecs (1 440 et 390 px, clair et sombre) sur la CI de branche de e63b9b76, reproduits en local.

**Cause.** LECT-01 §9 a placé la région d'annonce d'étape (`.sr-only`, `aria-live`) dans `#p-main`. Le test lisait
`#p-main.innerText`, qui inclut ce texte masqué (« Étape 2 sur 3 »), et refusait /Étape 2 sur/, pensé pour la rangée
visible de l'ancien Sandbox. Rien de visible n'avait changé ; l'e2e n'avait pas été lancé avant le push de LECT-01.

**Correctif.** La mesure lit le texte visible de `#p-main`, sans les éléments `.sr-only`. Une vérification ajoutée
contrôle que l'annonce « Étape 2 sur 3 » est bien dans main. Les autres e2e qui lisent `#p-main` (`a11y-clavier`)
passent.

## Correctif 12 : `controles-natifs`, « Centre de formation (réglages) : menu : axe color-contrast » (part 1)

**Symptôme.** Une fois, sur la CI de branche de 65ae8bd2 ; la même part était verte sur le commit d'avant
(636345b9), et le lot ne touchait ni le Centre de formation ni ses menus. Non reproduit en local.

**Cause.** Le test lançait axe juste après le clic qui ouvre le menu. Or le menu s'ouvre en fondu (MOTION-01 §3,
`fd-pop-in`, 200 ms, opacité) : sur une machine de CI lente, axe pouvait mesurer le texte encore à demi transparent,
donc un contraste trop faible. Les listes (Select) attendaient déjà la fin de leur animation ; le menu, non.

**Correctif.** Le test attend que le menu soit affiché puis la fin de ses animations (`settled`, la même attente que
pour les listes) avant de lancer axe. Aucun délai allongé, aucune règle d'axe désactivée.

## Observé, pas de correctif : `ia-statut-lent`, « Agent : état « en cours » (aria-busy) visible en moins de 100 ms »

**Symptôme.** Une fois, sur la CI de `main` de 5990f0b8 (tentative 1) : 198 ms pour la fenêtre Agent, au lieu de
moins de 100 ms (`BUSY_MAX_MS`). La tentative 2 du même commit est verte.

**Mesures.** Sur les autres passages en CI, la même fenêtre entre dans l'état « en cours » en 18, 22 et 24 ms ; en
local, en 31 à 39 ms. Le lot de ce commit ne touchait pas le panneau de l'agent. On retient un pic isolé de la machine
de CI, pas un défaut du produit.

**Décision.** Le seuil de 100 ms reste inchangé, rien n'est modifié. Si l'échec revient, on fait un profil du panneau
de l'agent au moment de l'envoi (ce qui s'exécute entre le clic et `aria-busy="true"`) avant toute autre mesure.

## Correctif 13 : `export-ticket`, attente de « Partager » après le GIF (part 5) : test fragile, puis défaut du produit

**Symptôme.** CI de branche de ea5b7feb (16/12), part 5 : `locator('#sh-panel-export')` dépasse 30 s. La ligne
précédente est « un ticket « gif » de plus ».

**Cause.** Le GIF est téléchargé juste avant l'écran « prêt ». Un Échap reçu entre les deux trouvait l'export encore
« en cours » : il était avalé et la fenêtre restait ouverte. Le test attendait ensuite Partager pendant 60 s.

**Correctif.** Le test attend l'écran « prêt » avant Échap (c3c3a0a2). En vérifiant, on a trouvé un défaut voisin du
produit : le ticket restait en mémoire après la livraison. Un échec suivant dans la même fenêtre (autre format)
notait donc en « Échec » un fichier déjà téléchargé. Correctif 56a79c88 : après la livraison, le ticket et
l'annulation sont oubliés. Deux cas e2e couvrent ces deux situations.

## Chromium non installé (« Executable doesn't exist »), cause extérieure : source apt retirée

**Symptôme.** Une part entière des e2e échoue (CI de branche de c3c3a0a2, part 1, 16/12). Chaque test s'arrête sur
« browserType.launch: Executable doesn't exist … chrome-headless-shell ». Aucun test n'a vraiment tourné.

**Cause.** L'étape `playwright install --with-deps chromium` a échoué plus haut dans le même job : le dépôt apt de
Microsoft a répondu « 403 Forbidden » (`packages.microsoft.com … InRelease`), et l'installation s'est arrêtée
(« Failed to install browsers », code 100).

**Réponse.** Relancer le job échoué, sans toucher au code. Avant de chercher dans un test, regarder si l'étape
d'installation de Playwright du même job est rouge.

**Correctif durable (16/12, accordé par le chef).** La cause est revenue le même jour (job « E2E extension » de
c895f618). Chaque étape « Navigateur Chromium (Playwright) » de `ci.yml` et de `e2e-complet.yml` retire d'abord la
source apt Microsoft (`sudo rm -f /etc/apt/sources.list.d/microsoft-prod.*`) : elle ne sert pas à Chromium, qui
vient des dépôts Ubuntu et de Playwright.

## Nuit, job « Vidéo de 10 min réelles » : taille au-delà du budget (dette n°4)

**Ce que vérifie l'étape.** `e2e-complet.yml`, job `video-reelle` : `DEBIT_REEL=1 node e2e/banc/debit-video.cjs`
enregistre 10 min réelles d'un faux flux animé réaliste (30 i/s, 1 080 p) avec l'extension construite pour les
tests. Le fichier doit tenir dans le budget de `lib/videoRate.ts` (95 % de 50 Mio, soit 47,50 Mio). Mesure de
référence (16/12, en local) : 45,47 Mio, 96 % du budget, marches 20, 15 et 10 i/s, image restée en 1 080 p.

**Causes possibles d'un rouge.**

- La marge est faible (environ 4 %). Un encodeur VP9 plus gourmand (nouvelle version de Chromium sur la machine de
  CI) ou une machine plus lente (images perdues, puis rattrapées) peut la consommer : lire dans le journal la ligne
  « temps réel : … Mio » (taille, débits visés, marches d'image).
- Un changement de `lib/videoRate.ts` ou de `entrypoints/offscreen/main.ts` (paliers, contrôles, marches d'image)
  qui rend le débit adaptatif moins réactif.
- Si le rouge vient d'un contrôle de lecture (« un seul fichier », « clusters », « durée lisible »), c'est un défaut
  d'assemblage des morceaux, pas de taille : même cause que le banc accéléré de la CI.

**Correctif.** Ne pas relever le seuil ni retirer le contrôle. Relancer une fois pour écarter une machine lente ; si
le dépassement se confirme, comparer les débits visés et les marches d'image à la mesure de référence et corriger le
débit adaptatif. Si seule une baisse de qualité permettrait de tenir, la décision revient au propriétaire
(décision vidéo du 08/12 : images par seconde d'abord, résolution en dernier ; dette n°4 de `dettes.md`).

## Part 6, `agent-03` : « quiz : corbeille « quiz entier » de 3 questions » (course dans le test)

**Symptôme.** CI de branche de 8c6343df (16/12), part 6 : cette seule vérification échoue, toutes les autres passent,
y compris « Rétablir » sur le quiz juste après. Le test passe en local (3 sur 3).

**Cause.** Défaut du test, pas de l'app. `confirmDelete` attendait que la dernière ligne d'action dise « Faite » ou
« Échouée ». Juste avant la suppression du quiz, la dernière ligne disait déjà « Échouée » : celle de la corbeille de
voix refusée, à l'étape précédente du test. L'attente réussissait donc avant la fin de la suppression du quiz, et les
vérifications lisaient la corbeille et la ligne d'Historique avant leur écriture : la marge fixe de 500 ms ne suffit
pas sur une machine de CI chargée.

**Correctif (4fb24d3f).** Le test compte les lignes d'action avant la demande et attend une ligne de plus, au statut
final. Vérifications inchangées ; 27/27 en clair, en sombre puis en clair.

## E2E extension, banc `debit-video`, « contenu animé : … 1920 × 1080 (540 attendu) » (main 748e2cb4)

**Symptôme.** Job « E2E extension », 3ᵉ enregistrement du banc du débit (contenu animé, accéléré) : marches d'image
jusqu'à ×0,5 rapportées, mais l'image lue « à la fin » est encore en 1 080. Vert sur la CI de branche du même code.

**Cause.** Défaut du banc, pas de l'extension. L'image « de fin » est lue une seconde avant la fin ; le banc attendait la
hauteur de la dernière marche de résolution décidée, même quand elle tombait dans les dernières secondes. Sur une
machine plus lente, les marches arrivent plus tard (l'image aux trois quarts était encore en 1 080). En local, ×0,5
tombe vers 22,5 s sur 30 s et l'image de fin est bien en 540.

**Correctif (49c6e6dc).** L'extension note l'instant de chaque marche (`imageStepsAt`, enregistrement local seulement).
Le banc attend la hauteur de la dernière marche appliquée au moins 1,5 s avant la fin, et affiche les instants. Si ce
contrôle rougit encore, comparer les instants affichés à la durée : une marche appliquée tôt et absente de l'image
serait un vrai défaut de l'extension.

**Suite (CI de branche de 4045d071, 16/12).** Rouge encore : « à la fin, 1440 × 810 (540 attendu) », marche ×0,5 à
23,5 s sur 30,1 s. Second défaut du banc : la taille « de fin » était lue après les retours au quart, à la moitié et aux
trois quarts, donc celle des trois quarts (22,6 s, avant la marche). Le banc la lit désormais juste après être allé à la
fin. Reproduit en local (×0,5 à 23 s, trois quarts en 1440 × 810, fin en 960 × 540) : vert avec le correctif.

## E2E extension, banc `debit-video`, « pire cas : le débit visé baisse par paliers … ([1500000,300000]) » (27/12)

**Symptôme.** Job « E2E extension », part 1, 2ᵉ enregistrement du banc du débit (bruit, accéléré) : le débit visé
passe de la base au plancher en une fois, alors que le banc attend au moins trois débits. Vert sur `main` avec la même
extension.

**Cause.** Mesure du banc, pas l'extension. L'enregistreur livre ses octets par tranches de 1 s, que l'accélération
ne raccourcit pas. À ×20, un contrôle a lieu toutes les 0,5 s et l'écart entre « la base tient » et « seul le plancher
tient » vaut 450 ko, soit à peine plus d'une tranche de bruit (410 ko). Deux tranches livrées ensemble sur une machine
chargée font sauter tous les paliers. En local, sur 7 passages : 3 ou 4 débits, le minimum admis. En temps réel, cet
écart vaut 9 Mo pour des tranches de 0,4 Mo : le saut direct n'existe pas pour un utilisateur.

**Correctif.** Le pire cas tourne à ×10 (60 s au lieu de 30) : une tranche pèse la moitié de l'écart. Contrôles
inchangés. Mesuré : 5 à 6 débits à chaque passage (5 passages). Si ce contrôle rougit encore avec deux débits
seulement, regarder la charge de la machine avant de soupçonner `lib/videoRate.ts`.

**Suite, même banc sous très forte charge (27/12, 4 cœurs occupés sur 4, 5 passages par mesure).**

- « contenu animé : vidéo enregistrée localement » rouge 4 fois sur 5 : **défaut de l'extension, corrigé** (0.4.24).
  Un enregistreur remplacé à un palier avant d'avoir produit un octet laissait un morceau vide ; l'assemblage
  (`joinWebm`) le refusait et toute la vidéo était perdue. Le morceau vide est ignoré (`lib/webmJoin.ts`, test
  unitaire). Après correctif : vidéo enregistrée 5 fois sur 5. En temps réel le cas demande un arrêt dans la
  demi-seconde qui suit un palier, sur une machine saturée : rare, mais la vidéo entière partait.
- « une image clé toutes les 2 s environ » rouge 3 fois sur 5 sur le contenu animé (écarts de 2,5 à 3 s à ×20, de 4
  et 6 s à ×10, sans trou entre clusters) : sur une machine saturée, l'encodeur de Chrome saute une image clé
  demandée, et la suivante vient 2 s plus tard. L'extension ne peut que demander l'écart
  (`videoKeyFrameIntervalDuration`). Contrôle laissé tel quel : sans charge, 2,05 à 2,2 s en local comme en CI. S'il
  rougit en CI, regarder d'abord la charge de la machine (durée de l'étape, autres contrôles du passage).
- « clusters dans l'ordre … (écarts 0 à …) » : vu 1 fois sur 3 par le dev principal, puis 1 fois ici sur une
  vingtaine de passages sous charge. Rien n'est inversé : deux clusters portent la même milliseconde, et deux images
  aussi. Sur une machine saturée, le flux livre deux images coup sur coup ; la seconde, si c'est une image clé, ouvre
  un cluster. Le contrôle exigeait un écart strictement positif entre clusters, plus que ce qu'un WebM demande. Il
  vérifie maintenant que ni les clusters ni les images ne reviennent en arrière (les images n'étaient pas contrôlées
  avant), toujours sans trou de plus de 1,5 s. Limite : le fichier fautif n'a pas été gardé, l'explication vient des
  écarts mesurés (3 à 20 ms pour 33 à 200 ms attendus).

## pgTAP `temps_reel_espace.test.sql`, de nouveau autour de minuit (main 3307c0b1, CI 50178560660)

**Cause.** CI lancée à 23 h 00 min 41 s UTC, soit 0 h 00 min 41 s à Paris. Le correctif 6 bornait la fin de démo de
v-3 et le lead au début du jour (`greatest(now() - …, début du jour)`). Juste après minuit, la fin de démo tombait donc
à 40 s de `now()` : v-3 comptait comme visiteur en direct (« visiteurs en ce moment », 4 au lieu de 3) et le fil
d'activité changeait d'ordre (contrôles 1, 6, 10, 12 et 15). Entre 0 h 00 et 0 h 05 à Paris, un événement « du jour »
a forcément moins de 5 minutes : aucun placement des données ne pouvait vérifier à la fois « fini aujourd'hui » et
« pas en direct » tant que la fonction lisait l'heure du serveur.

**Correctif (dev, 17/12).** L'heure devient un paramètre : `private.live_space_at(espace, démo, heure)` porte le
calcul (migration `20261217190000_temps_reel_heure.sql`) ; `public.live_space` garde son contrat et l'appelle avec
`now()`. Le test fige l'heure (un 15 juin à 14 h, Paris) : mêmes attentes, aucune n'est assouplie. Cas ajouté « minuit »
(0 h 00 min 41 s) : deux visiteurs des 5 dernières minutes en direct, la fin de la veille pas comptée du jour, le fil
dans l'ordre. Contre-épreuve : avec le jour calculé sur `now()`, les contrôles du jour et de minuit rougissent.

## Vitest player-core `liveFrame.shim.test.ts` : « document is not defined » après la fin du fichier (CI c7fc4bc3)

**Cause.** La couche de lecture vivante mesure la santé de la page toutes les 300 ms jusqu'à 2,5 s (r076,
`liveHealth.ts`). Le test exécute la couche dans jsdom. Sur la CI, ses tests ont duré 1,5 s : jsdom était fermé quand
le minuteur `health` s'est déclenché, et il a lu `document` (« Uncaught Exception … Timeout.health »). Vitest compte
cette erreur et rend l'étape rouge. Non reproduit en local (fichier plus lent, ou processus fermé avant le minuteur).

**Correctif (dev, 18/12).** Le fichier attend, avant de fermer jsdom, la dernière mesure de santé (`last: true`) :
plus aucun minuteur de la couche n'est en vol. Aucune attente n'est assouplie.

## « Mes démos : sélection multiple » : `NOT OK - deux cartes (8)` (main 43266a6c, 24/12)

**Cause.** Le squelette de Mes démos (6 cartes grises) a la même classe `.demo-card` que les vraies cartes et reste le temps
d'un fondu. Le test attendait `.demo-card`, puis comptait : 6 cartes, ou 8 pendant le fondu, au lieu de 2. Reproduit en
ralentissant le faux serveur (suite des comptes : 6, 8, 2). La ligne « NOT OK » était loin de la fin du journal.

**Correctif (dev, 24/12).** Attente commune `e2e/_demos.cjs` (`demosPretes` : vraies cartes là, squelette parti), utilisée
par les 16 tests qui ouvrent Mes démos. Les attentes ne changent pas. Les étapes de la CI affichent maintenant leurs
lignes « NOT OK » en dernier.

## « Intégrations : webhooks, journal et test » : `NOT OK - L23-06 : ligne ping « Test » en tête` (main 29a2489c, 25/12)

**Cause.** Après « Envoyer un test », le bandeau d'échec s'affiche dès la réponse, puis le journal se recharge. Le test lisait la
première ligne juste après le bandeau, parfois avant ce rechargement. Rien à voir avec l'ordre des lignes. Reproduit à chaque
fois en retardant le journal de 800 ms.

**Correctif (dev, 25/12).** Le test attend la 5e ligne du journal (10 s au plus), puis fait la même vérification. Le même
ralentissement a montré un défaut de la page : d'un webhook à l'autre, le journal de l'ancien restait un instant sous le nouveau.
Le webhook et son journal sont maintenant chargés et affichés ensemble (`WebhookDetail.tsx`).

## « Médiathèque (media) » : `NOT OK - fenêtre de sélection vide…` (branche dev 90109316, 25/12)

**Cause.** La fenêtre de sélection s'ouvre, puis la liste des fichiers se charge ; « Aucun fichier pour le moment » n'apparaît
qu'ensuite. Le test cherchait la phrase dès l'ouverture. Reproduit à chaque fois en retardant la liste de 800 ms.

**Correctif (dev, 25/12).** Le test attend la phrase (10 s au plus), puis fait la même vérification. Rien n'a changé dans la page.

**À retenir (troisième cas en deux jours).** `count()`, `textContent()` et `isVisible()` ne patientent pas. Après une action qui
recharge des données, attendre d'abord l'élément attendu, puis vérifier.

## « Quiz : questions, erreurs à la sortie du champ… » : `NOT OK - QZ-02 : question ajoutée, champs neutres` (d1af71c3, 25/12)

**Cause : un défaut de l'application.** Après un changement d'écran, `RouteFocus` met le focus sur le titre, au plus 100 ms après
son affichage. Une personne (ou un test) qui avait déjà cliqué « Ajouter une question » se faisait reprendre le focus : le champ,
quitté vide, montrait son erreur. Reproduit 7 fois sur 8 en cliquant dès l'apparition du bouton.

**Correctif (dev, 25/12).** `routeFocus.tsx` ne déplace plus le focus si la personne a déjà cliqué ou tapé sur le nouvel écran.
Le test du quiz contient maintenant ce cas.

## « Sécurité : capture gardée… » : `NOT OK - compte B : « Changer de compte »… avec le focus à l'ouverture` (main b86caece, 25/12)

**Constat.** Extension 0.4.6. Après la connexion d'un second compte, la carte « Capture d'un autre compte » s'affiche bien, mais
plus rien n'a le focus (`"focus":""`). Rouge à chaque passage de la CI sur `main` et sur `claude/dev-mvp`, vert à chaque passage en
local, même en ralentissant le processeur 20 fois : **la cause exacte n'a pas été reproduite**.

**Ce qui est établi.** L'accueil du popup se rend en plusieurs temps (espaces, carte, modes, page active), et peut se rendre deux
fois de suite après une connexion. La carte ne posait le focus qu'une fois, au premier affichage ; un rendu suivant pouvait le
faire perdre sans que rien ne le repose. Le test, lui, lisait le focus après un délai fixe de 800 ms.

**Correctif (dev extension, 25/12).** Dans le popup (`entrypoints/popup/nonEnvoye.ts`, `accueil.ts`) : le focus de la carte est
garanti. À la fin de chaque affichage de la carte et de chaque rendu de l'accueil, si la carte est à l'écran et que plus rien de
visible n'a le focus, il revient sur son premier bouton. Dans le test : le délai fixe est remplacé par l'attente de la carte et de
son focus (5 s au plus) ; le contrôle est le même, et il dit maintenant où se trouve le focus s'il manque.

**À retenir.** Un focus posé « à l'ouverture » dans un écran qui se rend en plusieurs temps doit être revérifié à la fin du rendu.

## « Guide optionnel du Sandbox A8 (éditeur…) » : `NOT OK - axe plan avec le guide : color-contrast` (f524585c, 25/12)

**Symptôme.** Une fois, part 5, sur la CI de branche. Les 27 autres contrôles passaient ; vert en local.

**Cause.** Test seulement. Axe était lancé pendant que le message de confirmation s'effaçait (`fd-toast-out`). Mesuré
sur une copie figée du message : aucune erreur de 100 à 60 % d'opacité, contraste de 2,7 à 40 % et de 1,56 à 20 %.
Affiché, le message est conforme.

**Correctif.** Le test attend la disparition du message avant axe. Aucune règle désactivée.

## Débusquer les tests qui lisent l'écran trop tôt : faux serveur ralenti (25/12)

**Méthode.** `FAKE_LATENCY_MS=800 node e2e/<nom>.e2e.cjs` retarde chaque réponse du faux Supabase. Un test qui passe à vitesse
normale et échoue ainsi lit l'écran avant l'arrivée des données : sur une machine de CI chargée, il échouera un jour. Avant de
corriger, se demander si une vraie personne, sur un réseau lent, verrait le même défaut.

Tous les tests au ralenti : `bash scripts/e2e-lent.sh` (ou `1 4` pour le premier quart). Chaque nuit, `e2e-complet.yml` les
passe en quatre parts (tâche `e2e-lent`). Un échec n'y bloque pas la mise en ligne : il se corrige avant de devenir un rouge de `main`.

**Ce que fait `e2e/_calme.cjs`** (installé par le faux Supabase sur chaque page) : `waitForTimeout`, `waitForFunction`,
`waitForSelector` et `locator.waitFor()` attendent aussi la fin des demandes en cours. Les vérifications ne changent pas.

**Règles pour un test nouveau.**

- Après un clic suivi d'une lecture immédiate (`count()`, `textContent()`, `isVisible()`, état du faux serveur) :
  `await page.calme()`, ou `ok(await jusqua(() => condition), …)` pour un enregistrement groupé.
- Pour regarder un état de passage (« Rédaction en cours… », squelette, bouton occupé) : `locator.attendreBrut()`,
  `page.brut.waitForFunction()`, `page.pause(ms)`. Les attentes ordinaires laisseraient passer cet état.
- Le squelette d'une page porte souvent les mêmes classes que le contenu : attendre son départ avant de compter.
- « Aucun élément » est vrai pendant un chargement : attendre le calme avant de vérifier une absence.

## « Sécurité : capture gardée… » : `NOT OK - compte A reconnecté : il retrouve sa capture (Capture d'un autre compte…)` (main d87dc054, 25/12)

**Cause : un défaut du popup, reproduit en local.** La carte « capture non envoyée » n'était jamais retirée à la déconnexion.
Elle restait donc dans la page, avec le texte du compte précédent, jusqu'à ce que l'accueil du compte suivant la redessine.
Entre les deux, le compte qui venait de se connecter voyait un instant une carte qui n'était pas la sienne (ici « Capture d'un
autre compte » sur sa propre capture). Le test, qui attend seulement que la carte soit visible, lisait cet ancien texte sur une
machine lente. C'est aussi ce qui expliquait le focus perdu du cas précédent : la carte « déjà là » ne reprenait pas le focus.

**Correctif (dev extension, 25/12).** Dans le popup (`entrypoints/popup/nonEnvoye.ts`, `accueil.ts`) : hors session, la carte est
retirée ; et une réponse demandée avant une déconnexion ou un autre rendu n'est plus jamais affichée après coup (seule la
dernière demande compte). L'attente du test n'a pas changé ; un contrôle de plus vérifie que la carte n'est plus là sur l'écran de
connexion (rouge avant le correctif).

**À retenir.** Un élément qui dépend du compte connecté se retire à la déconnexion, il ne s'attend pas au rendu suivant.

## « Capture sur plusieurs onglets… (L25-01) » : `NOT OK - annonce de l'onglet pour les lecteurs d'écran` (main cf279c2b, 25/12)

**Constat.** Dans le nouvel onglet, la puce « Onglet 2 · Aide » est bonne, mais la zone lue par les lecteurs d'écran ne contient
pas « Capture dans l'onglet 2 : Aide ». Les deux sont pourtant écrits au même instant par la barre : l'annonce a donc été
remplacée ensuite. **Non reproduit en local**, même en retardant de 2,5 s la capture du clic qui ouvre l'onglet.

**Ce qui est établi.** La barre n'avait qu'une zone d'annonce, où chaque nouvelle annonce effaçait la précédente ; et les annonces
passant par `say()` étaient posées à l'image d'affichage suivante, qu'un onglet pas encore au premier plan ne produit pas. Une
seconde annonce rapprochée (étape, cadre, étape manquée) pouvait donc effacer celle de l'onglet avant qu'elle soit lue.

**Correctif (dev extension, 25/12).** Dans la barre (`entrypoints/recorder.content.ts`) : les annonces rapprochées (3 s) sont
dites ensemble, la seconde n'efface plus la première, et le texte est posé tout de suite. Le test n'attend rien de plus ; il écrit
maintenant ce que la zone contient, pour savoir quelle annonce a pris la place si l'étape redevient rouge.

`bulle-precedent`, `presentateur-complet` et `onboarding-import` sont les seules étapes rouges de la
CI de `main`. Leurs corrections existent sur `claude/dev-mvp` et ne sont pas encore intégrées. Tant
qu'elles ne le sont pas, `main` reste rouge et le déploiement automatique ne part pas.

## Tests intermittents : relevé du 26/12 (300 dernières exécutions)

Rouges sans changement de code (même commit vert à la relance), par cause :

| Cause                                                                                                                      | Tests touchés                                                           | Correctif commun                                                                          |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| axe mesure un texte à mi-fondu (`color-contrast`)                                                                          | `publier-fenetre` (2 fois), `l48e-editeur`                              | `_axe.cjs` : attendre la fin des animations avant toute mesure                            |
| Le squelette de chargement pris pour la page                                                                               | `demos-selection`, `l48a-dossiers`                                      | `_calme.cjs` : un élément du squelette ne termine plus une attente                        |
| Demande de la page quittée comptée « en cours »                                                                            | `onb-02` (26 min), part 8 coupée à 45 min                               | `_calme.cjs`, et un délai par test (`_delai.cjs`)                                         |
| Miroir apt lent                                                                                                            | installation de webkit (3 fois)                                         | `ci-navigateur.sh` : autre miroir dès le deuxième essai                                   |
| Défaut du produit : « refaire » tapé pendant qu'une annulation s'écrit était perdu                                         | `annuler-etapes`                                                        | `useDemoEditor.ts` : une touche à la fois, la suivante trouve les piles à jour            |
| Défaut du produit : menu « Actions de la page » refait pendant qu'il est ouvert, entrées sans leur rôle                    | `prise-en-main` (main, 26/12)                                           | `packages/ui/src/navigation.tsx` : entrées remises en état à chaque changement            |
| Réponse du lecteur local rendue après la fermeture de la page (« Fetch response has been disposed »)                       | `contraste-sombre` (main, 26/12)                                        | `fake-supabase.cjs` : réponse attendue dans le `try`                                      |
| Couleur mesurée pendant sa transition : le bouton « Nouvelle variable » devenait actif entre la fin d'attente et la mesure | `contraste-sombre` (en local, machine chargée, 31/12)                   | attente et mesure dans le même appel                                                      |
| Fenêtre Partager pas encore ouverte : le test visait un champ de l'éditeur, que la fenêtre couvrait ensuite                | `controles-natifs` (en local, machine chargée, 31/12)                   | `a11y.e2e.cjs` : ces pages déclarent leur fenêtre (`modal`), attendue avant tout contrôle |
| Copie du squelette encore en train de s'effacer (200 ms) : deux `.canvas-frame` dans la page                               | `masques-texte` (main, 01/01)                                           | attendre le départ de `.sk-ghost` avant de mesurer ou de capturer l'écran                 |
| Pause fixe avant de lire un écran chargé plus tard                                                                         | `center`, `a11y-clavier`, `l45-espacements` (en local, machine chargée) | attendre la demande au serveur, ou l'élément                                              |
| Ordre d'arrivée, données pas encore chargées                                                                               | `assistant-fichiers-envoi`, `integrations`, `parametres-entete`         | corrigés un par un le 25/12                                                               |

Pour un nouveau test : attendre un élément qui n'existe que sur la page chargée, jamais une durée. Pour regarder exprès un état de
passage : `attendreBrut` et `page.brut`.

## « Connexion de l'extension : un lien d'Auth en attente… » : `Get "https://ghcr.io/v2/": context deadline exceeded` (main ba202bc75, 27/12)

**Cause.** Panne de réseau : le registre des images de Supabase n'a pas répondu. Le code n'y est pour rien.

**Correctif.** `liens_auth.sh` télécharge les deux images avant de commencer, en 3 essais au plus. Après, l'étape échoue comme avant.

## « L60 : banc de la capture HTML » : `listen EADDRINUSE: address already in use :::54410` (main 89b06a592, 28/12)

**Cause.** Aucun serveur n'est lancé deux fois. Le port 54410 est dans la plage où Linux prend les ports des connexions sortantes et des
serveurs « port libre » des tests (32768 à 60999). S'il est déjà donné à l'un d'eux, le serveur du banc ne démarre pas. Mécanisme
reproduit en local ; le journal de la CI ne disait pas qui tenait le port.

**Correctif.** Le job réserve 54400 et 54410 à 54412 avant de lancer quoi que ce soit : le système ne les donne plus. Si l'étape échoue
encore, elle affiche maintenant qui tient le port.

Revu le 28/12 (`claude/dev-extension` 5c70135a2, part 1) : `EADDRINUSE` sur 54400, alors que la réserve venait d'être posée. Elle
était posée après l'installation et le téléchargement du navigateur ; une connexion sortante ouverte avant garde son port. La réserve
est maintenant la première étape du job de l'extension.
C'est l'explication cohérente avec le journal, pas une preuve : l'étape ne disait pas qui tenait le port. Si le faux Supabase ne démarre
pas, elle affiche maintenant les connexions sur 54400 (`ss`). Le banc `popup-captures` écoutait sur un port fixe non réservé (54477) :
il prend un port libre.

## « Catalogue de démos du centre (demo-center) » : à 599 px, « +2 » au lieu de « +1 » (`claude/dev-mvp` eb9d1d66e, 28/12)

**Cause.** Le test attendait un nombre d'étiquettes à une largeur où elles tenaient à 1 px près. La police, un peu plus large en CI,
en faisait passer une de moins. L'app respectait sa règle dans les deux cas.

**Correctif.** Nombre exact à 390 et 560 px, où il reste au moins 38 px de marge. À 599 px, juste sous le seuil, le test vérifie la
règle : étiquettes entières, rien de coupé, étiquettes visibles et « +n » égales au total. Pour un nouveau test qui compte ce qui tient
dans une largeur : mesurer la marge avant de choisir la largeur.

## « e2e avec un faux serveur ralenti », `editor` : « formulaire supprimé » (main 324d71b00, e2e complet du 28/12)

**Cause.** Défaut du produit. Supprimer un formulaire (ou un chapitre) n'attendait pas l'écriture en cours des étapes, comme le font les
autres suppressions. Un formulaire déplacé puis supprimé aussitôt laissait son étape reliée à une ligne disparue.

**Correctif.** `useDemoEditor.ts` : la suppression passe après les écritures en attente. `editor` retient l'écriture du déplacement et
vérifie l'ordre, sans dépendre de la vitesse de la machine.

## `corbeille-etapes` : « ligne : vignette de l'étape » (main 559ec43ab, 28/12)

**Cause.** Course du test. Une ligne de l'Historique montre une icône, puis l'image quand son adresse signée arrive : c'est voulu. Le
test cherchait l'image dès que la ligne s'affichait. Échec reproduit en retardant cette réponse.

**Correctif.** Le test retient la réponse, vérifie l'icône d'attente, laisse passer, puis attend l'image chargée pour de vrai
(`complete` et `naturalWidth`). Aucun délai fixe.

## « L60 : banc de la capture HTML » : « Débloquer » de la barre, boutons « Autoriser » au lieu de « Réessayer » (`claude/dev-mvp` 81580e5fb, 28/12)

**Cause.** Course du test. `micro-autorisation` attendait que l'alerte « bloqué » soit visible. Tant que la dernière feuille de style de la
page n'est pas chargée, l'attribut `hidden` ne masque pas encore l'alerte : le test la croyait affichée. Rien ne se voit à l'écran, Chrome
attend les styles. Reproduit en retardant cette feuille.

**Correctif.** Le test lit l'attribut `hidden`, que la page retire quand Chrome a refusé, et non plus le rendu.
Depuis le 28/12 (`claude/dev-extension` e9f78f698), il vérifie aussi l'affichage réel de l'alerte, une fois les styles chargés.

## « Popup : hauteur et états » (`popup-hauteur`) : « les 32 états du popup (0 relevés) » (`claude/dev-extension` 05013a7e4, 28/12)

**Cause.** Le test n'était plus à jour, l'écran est correct. Pour préparer un brouillon, le banc `popup-captures` ouvre l'écran de
vérification avec une seule capture et attendait sa miniature. Depuis la 0.4.33, une seule capture s'affiche sans colonne de
miniatures (spec `ext-verification-une-capture.md`) : la miniature existe mais reste cachée, l'attente n'aboutissait pas.

**Correctif.** Le banc attend la capture affichée dans l'aperçu (`#stage img`), sans délai allongé ; ses relevés des états et du menu
ne changent pas. La vue elle-même est vérifiée par `verif-une-capture` : avec une capture, pas de colonne, aperçu élargi, rien qui
déborde à 1440 et 1280 px ; avec trois captures, la colonne est là et rien ne déborde.

## `jeu-de-donnees-publie` : « selon le lien : aucune ligne dans les fichiers publiés (v1.json, latest.json) » (05013a7e4, 28/12)

**Cause.** Coïncidence du test, pas une course ni une fuite. Il cherchait « 932 », une valeur du jeu, n'importe où dans le fichier publié.
L'identifiant de version, tiré au hasard, contient parfois ces trois chiffres. Échec reproduit à l'identique en forçant un tel identifiant.

**Correctif.** Les nombres sont cherchés comme des valeurs entières. Un contrôle de plus vérifie que la recherche trouve chaque valeur du jeu,
et ni un identifiant ni une heure. Pour un nouveau test qui cherche une donnée dans un fichier : prendre une valeur qui ne peut pas sortir
au hasard.

## `administrateur-espace` : « sans lead : pas d’export (Supprimer l’espace efface ses démos…) » (`claude/dev-extension` 090298695, 28/12)

**Cause.** Vrai défaut de l'app, sans lien avec cette branche ni avec le lot « suppression » du 27/12. La fenêtre « Supprimer l'espace »
prenait les nombres lus à l'ouverture de la page. Un clic avant leur arrivée ouvrait la fenêtre avec la phrase générale, et sans proposer
d'exporter les leads, même quand l'espace en a. Échec reproduit à l'identique en retenant cette lecture.

**Correctif.** Les nombres sont relus au clic, bouton occupé, et la fenêtre s'ouvre avec eux. Si la lecture échoue, la phrase générale reste,
et l'export est proposé quand même. Le test retient la réponse, vérifie qu'aucune fenêtre ne s'ouvre avant elle, puis essaie l'échec.

## Réserve des ports : passage en revue de tous les jobs (28/12)

Aucun échec ici : vérification faite après celui de `claude/dev-extension` 5c70135a2. Linux prend les ports des connexions sortantes
entre 32768 et 60999. Un serveur de test qui écoute sur un port fixe de cette plage peut le trouver pris.

- Jobs de l'app (accessibilité, styles, capture vivante, parts e2e, publication, nuit) : rien à réserver. Leurs serveurs fixes sont sous
  la plage (5173, 5174, 5175, 5183), les autres prennent un port libre (`listen(0)`).
- « Migrations SQL + pgTAP » : 54399, le Postgres de `liens_auth.sh`. Réservé en première étape.
- « Vidéo de 10 min réelles » (`e2e-complet.yml`) : 54400 et 54410 à 54412, sans réserve jusqu'ici. Réservés en première étape.

Règle : un port fixe au-dessus de 32768 se réserve dans la première étape du job, avant toute connexion ; sinon, `listen(0)`.

## « e2e au ralenti (part 2 sur 4) », `html-editor` : « une seule annulation retire le groupe partout », puis aperçu absent (main a46e0ac9e, 29/12)

Deux échecs sans lien entre eux, et aucun défaut de l'éditeur.

**Annulation d'un groupe : cause.** Course du test. Une modification de « toutes les étapes » s'annule en trois écritures à la file. À
800 ms par réponse, la pause de 1,3 s finissait juste entre la première et la deuxième : aucune demande en cours à cet instant, le test
lisait donc les étapes 2 et 3 trop tôt. Le journal le confirme : la vérification suivante a attendu la fin de ces écritures.

**Correctif.** Le test attend que les trois étapes soient écrites (`jusqua`). `_calme.cjs` compte aussi une réponse finie depuis moins de
60 ms : une pause ne peut plus finir entre deux écritures à la file, dans aucun test (`scripts/e2e-calme.test.mjs`). Le vrai risque est
vérifié en plus : un groupe annulé pendant que sa première écriture est retenue ne laisse rien, sur aucune étape.

**Aperçu : cause.** Banc de test. Le faux serveur relaie les fichiers du lecteur depuis le serveur de dev, qui ferme une connexion après 5 s
de repos. Une demande partie à cet instant est coupée (`ECONNRESET`, `socket hang up`), le fichier est perdu et le lecteur ne démarre pas.
Reproduit en rouvrant l'aperçu 5 s après le précédent, comme cette nuit-là.

**Correctif.** La demande coupée est rejouée (`maxRetries`). Aucun délai allongé.

## Passage à 2027 : six tests de dates rouges (main d2bcc62a4, CI et e2e complet du 01/01)

`corbeille-etapes`, `partager`, `invitation-etats`, `defilement-video-a-verifier`, `versions-publiees`, `revenir-version`.

- L'application affichait juste dans les six cas : « 1er janv. », et l'année d'une date de l'an passé (« 24 nov. 2026 »).
- Les tests, eux, attendaient un jour en chiffres seuls (`\d+`) ou une date sans année.
- Correctif : `e2e/_dates.cjs` calcule le texte attendu à partir de la date enregistrée. Il n'utilise ni le code de l'app ni Intl, et les
  comparaisons sont exactes (jour, mois, année, heure) au lieu d'un motif.
- Contrôlé à cinq dates avec une horloge simulée (test et navigateur) : 15/12/2026, 01/01, 01/02 et 15/03/2027, 29/02/2028.
- Défaut trouvé en cherchant la cause, sur d'autres écrans : « 1 janv. » au lieu de « 1er janv. ». Ils passent maintenant par la règle
  commune, et `date-commune.test.ts` refuse un nouvel appel direct à Intl pour une date avec son jour.
- Pour un nouveau test : une date affichée se calcule avec `_dates.cjs`, elle ne s'écrit pas en dur.

## `deconnexion-rendu-en-cours` : « déconnexion simple : aucun bandeau (Ouvrez la page à capturer.) » (main c58de14ae, 1er janvier 2027)

**Cause.** Défaut du produit, par intermittence. Après la connexion, l'accueil du popup s'affiche en plusieurs lectures au serveur, et
finit par vérifier l'onglet à capturer. Si la personne se déconnecte avant la fin, cette vérification répondait après la déconnexion et
posait son message (« Ouvrez la page à capturer. ») sur l'écran de connexion. Reproduit en retardant les lectures de l'accueil d'une
seconde (rouge avant la correction).

**Correctif.** `popup/bandeau.ts` et `popup/accueil.ts` : un affichage de l'accueil dépassé ne pose plus rien quand l'écran de
connexion est affiché (`signedOutNow`), avant et après la lecture de l'onglet. Le test garde ses trois cas et en gagne un quatrième,
avec les lectures retenues.
