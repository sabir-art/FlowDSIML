# AGENT-01 : éléments désignables d'une capture image (relevé technique)

> Préparation de la dette « AGENT-01 : éléments désignables d'une capture image », option (b) du 09/12
> (`docs/tech/dettes.md`). Relevé seulement : aucun code avant l'accord du chef.

## 1. Aujourd'hui

- **À la capture** (`apps/extension/entrypoints/recorder.content.ts`, `onPointerDown`), le script de capture,
  déjà injecté dans l'onglet, envoie au service de l'extension un `ClickPayload` (`lib/messages.ts`). Il contient
  la boîte de l'élément cliqué (`element`, en pixels CSS de la fenêtre), son libellé (`labelText` puis
  `elementLabel`), son sélecteur, sa balise, la fenêtre, le point cliqué, et les repérages de données personnelles
  (`scanPage()`, `lib/scan.ts`).
- **À l'envoi** (`lib/upload.ts`), ces données vont dans `steps.element_meta` (jsonb, `'{}'` par défaut, sans
  contrainte de taille). Les champs sont `selector`, `tag`, `label`, `element`, `viewport`, `dpr`, `click` et
  `pii` : les zones repérées, floutées ou non.
- **L'agent** (`apps/web/src/assistant/agentHotspotTarget.ts`) ne propose sur une capture image qu'une cible,
  `clicked`, calculée depuis `element_meta.element`. Les autres éléments visibles sont perdus.
- **Le manifeste publié** (`packages/manifest`) ne contient pas `element_meta`. Seuls l'éditeur et l'agent la
  lisent. Le serveur ne lit que `element_meta -> 'pii'`, pour le contrôle avant publication.

## 2. Ce que l'extension voit à la capture

Au moment du clic, le script a accès au DOM de la page, avec les mêmes droits que pour l'élément cliqué. Il
peut donc relever, sans rien demander de plus :

- les éléments interactifs visibles dans la fenêtre, avec le même filtre que l'élément cliqué
  (`INTERACTIVE` : `a, button, input, select, textarea, label, [role], [onclick], [tabindex]`), en excluant
  `[data-fd-ui]`, `[aria-hidden="true"]` et les éléments masqués ;
- pour chacun : sa boîte (`getBoundingClientRect`, coupée aux bords de la fenêtre), son libellé (même calcul que
  l'élément cliqué : `labelText`, puis `aria-label`, `placeholder`, `title` ou `alt`, via `elementLabel`) et son
  rôle (`role` explicite, sinon déduit de la balise : `link`, `button`, `textbox`, `checkbox`, `combobox`,
  `tab`, `menuitem`…).

Pas de capture hors de la fenêtre : la boîte doit correspondre à l'image envoyée. Pour une capture pleine page
(L25-01), on ne garde que la partie visible au clic, comme pour l'élément cliqué.

## 3. Format proposé

Nouveau champ `targets` dans `element_meta`, sans migration (la colonne est en jsonb) :

```json
"targets": [
  { "id": "t1", "rect": { "x": 0.412, "y": 0.083, "w": 0.061, "h": 0.034 }, "label": "Exporter", "role": "button" }
]
```

- `rect` est relatif à la fenêtre capturée (de 0 à 1, 4 décimales), comme `hotspots`. On convertit au moment de
  l'envoi, avec la même fonction que l'élément cliqué (`toRelRect`, `capturedViewport`).
- `label` : 80 caractères au plus, espaces réduits. Un élément sans libellé lisible est ignoré, car l'agent ne
  pourrait pas le nommer.
- `role` : un mot de la liste fermée ci-dessus, sinon `other`.
- `id` : `t1`, `t2`… stable pour cette étape. `clicked` reste la cible de l'élément cliqué.
- Plafond : **60 cibles**, en gardant d'abord les plus grandes et celles qui ont un libellé. Doublons (même boîte
  à 1 % près) retirés.

## 4. Taille ajoutée par capture

Environ 110 octets de JSON par cible (boîte 4 × 6 chiffres, libellé moyen de 20 caractères, rôle). Une page
ordinaire a 15 à 40 éléments visibles, soit **2 à 5 Ko**. Le plafond de 60 cibles donne au plus **environ 9 Ko**
par étape. Pour comparaison, l'image d'une étape fait 100 à 400 Ko. C'est dans la base (`steps.element_meta`),
pas dans le stockage. Ce n'est pas copié dans le manifeste, et le lecteur ne le télécharge jamais.

## 5. Où le stocker

`steps.element_meta.targets`, à côté de `element` et `pii`.

- Il n'y a ni migration ni nouvelle table. La RLS de `steps` s'applique déjà : lecture et écriture par les membres
  de l'espace.
- La duplication d'une démo et les modèles copient déjà `element_meta` en entier (fonctions de copie des
  migrations `rpc`, `formation_parcours`, `quiz`) : `targets` suit sans changement.
- « Remplacer la capture » (`agentReplaceCaptureRun.ts`, éditeur) réécrit `element_meta` : `targets` est remplacé
  avec, pour correspondre à la nouvelle image.

## 6. Impact sur `packages/manifest` (contrat éditeur, lecteur, fonctions)

**Aucun.** `element_meta` n'est pas publiée. L'agent crée une bulle ordinaire (`hotspots`) à partir de la boîte
de la cible, et cette bulle entre dans le manifeste comme aujourd'hui. Le lecteur, les exports et les fonctions
Edge ne changent pas.

Côté application, seul `agentHotspotTarget.ts` change. `targetsOf` ajoute les cibles `t1…tn` à `clicked`, et
`resolveTarget` les traduit en boîte, avec les mêmes contrôles que pour `clicked` : boîte dans l'image, et
recadrage (`options.crop`) appliqué comme à l'envoi (`intoCrop`).

## 7. Compatibilité des captures existantes

- Une étape sans `targets` (capture déjà faite, import d'images, vidéo, étape vide) garde le comportement
  actuel : seule `clicked` est proposée. L'agent continue de donner les étapes en texte.
- Une ancienne extension (avant la version qui relève les cibles) envoie des étapes sans `targets` : même cas,
  sans erreur. Il faut publier une nouvelle version de l'extension sur le Chrome Web Store pour en profiter.
- Pages HTML : déjà couvertes par `html_meta.links`, rien ne change.

## 8. Données personnelles

Les libellés sont du texte de la page, et peuvent donc contenir des données personnelles : nom d'un client dans
un lien, adresse e-mail dans un bouton, numéro dans un onglet. Mesures proposées :

1. **Même règle que l'image** : une cible dont la boîte touche une zone floutée (repérée automatiquement ou
   ajoutée à la main sur l'écran de vérification) est retirée à l'envoi, avant tout stockage. Ce qui est flouté
   sur l'image n'existe donc pas non plus en texte.
2. **Même détecteurs que la capture** : le libellé passe par `matchText` et `inlineLabelValue` (`pii.ts`, déjà
   dans l'extension, également dans `packages/core`). En cas de donnée repérée (e-mail, téléphone, IBAN, carte,
   n° de sécurité sociale…), la cible est retirée. Le libellé n'est jamais masqué partiellement.
3. Les champs de saisie (`input`, `textarea`) ne donnent jamais leur valeur, seulement leur libellé
   (`labelText` renvoie déjà `''` pour un `input`), comme pour l'élément cliqué.
4. Les flous ajoutés plus tard dans l'éditeur (`steps.blurs`) sont aussi appliqués à la lecture par l'agent : une
   cible sous un flou n'est pas proposée.
5. Rien de plus ne part vers le serveur d'IA que ce que l'agent lit déjà d'une étape : identifiant, libellé et rôle,
   jamais la capture.

## 9. Permissions de l'extension

**Aucune permission ajoutée.** Les cibles sont relevées par le script de capture déjà injecté (`activeTab`,
`scripting`), au même moment et avec le même accès au DOM que l'élément cliqué et les repérages de données
personnelles. Le manifeste de l'extension ne change pas, et `e2e/manifeste.cjs` (permissions figées) reste
inchangé.

## 10. Tests prévus (lors du lot)

- Extension : relevé des cibles sur une page de test (visibilité, plafond, doublons, rôles, libellés), cibles
  retirées sous une zone floutée ou avec une donnée personnelle, aucune valeur de champ. Taille du JSON au plafond.
- Application : `targetsOf` et `resolveTarget` avec `targets` (recadrage, flous de l'éditeur, cible inconnue),
  ancienne étape sans `targets`.
- e2e : capture d'une page de test, puis l'agent pose une bulle sur un autre élément que celui cliqué.
- `e2e/manifeste.cjs` inchangé et vert.
