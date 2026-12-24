# Page vivante : cadre non admis et sortie de page — spec UX

- **Date :** 24/12/2026.
- **Origine :** lot A du dev (7b25b487), intégré sur main en b294b53f pour une raison de sécurité, avant la recette.
- **Changements visibles concernés :**
  1. un cadre vers une adresse non admise est vide ;
  2. une page qui quitte son document est remplacée par sa copie fixe.

Les deux cas se produisent dans le lecteur et dans l’aperçu de l’éditeur. Sans message, ils ressemblent à une panne. Les textes ci-dessous sont décidés par l’UX.

## 1. Cadre non admis : un encart à la place du vide

La garde pose aujourd’hui `<!doctype html>` dans le cadre. On y met un petit document fixe à la place, sans script et sans lien.

- **Texte :** « Contenu externe non affiché dans la démo ».
- **Icône :** Lucide `square-dashed`, 20 px, en SVG inline, avec `aria-hidden="true"`.
- **Mise en page :**
  - icône et texte centrés dans le cadre ;
  - fond `#eceef1`, texte `#4b5563` (6,9:1) en 13 px, `font-family: system-ui, sans-serif` ;
  - aucune bordure : le cadre de la page garde la sienne.
  - Les couleurs sont écrites en dur, car les jetons de l’app ne sont pas disponibles dans la page capturée. Le gris neutre tient sur une page claire comme sur une page sombre.
- **Petits cadres :** les cadres invisibles ou minuscules (pixels de mesure, publicités masquées) ne montrent rien.
  - Règle : `@media (max-width: 119px), (max-height: 59px) { body { display: none } }`, avec un fond transparent.
  - Sous 240 px de large : l’icône seule, et le texte reste lisible par les lecteurs d’écran.
- **Accessibilité :**
  - `<html lang="fr">` et `<title>Contenu externe non affiché dans la démo</title>` dans le document de l’encart, pour que le cadre ait un nom lisible ;
  - aucun élément focalisable.
- **Pas d’adresse du site, et pas de lien vers lui :** on ne rouvre pas ce que la garde a fermé, et on ne montre pas d’adresse tierce.
- **La page reçoit toujours « load »,** comme aujourd’hui.

Texte du document, à copier tel quel :

```html
<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Contenu externe non affiché dans la démo</title>
<style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;gap:8px;background:#eceef1;color:#4b5563;font:13px/1.4 system-ui,sans-serif;text-align:center;padding:8px;box-sizing:border-box}
svg{flex:none;width:20px;height:20px}@media (max-width:239px){span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}
@media (max-width:119px),(max-height:59px){body{display:none}html{background:transparent}}</style></head>
<body><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1"/><path d="M9 21h1"/><path d="M14 3h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M21 9v1"/><path d="M3 14v1"/><path d="M21 14v1"/></svg><span>Contenu externe non affiché dans la démo</span></body></html>
```

### Pour l’auteur, dans l’éditeur

La vérification de la page vivante (`liveCheck`) ajoute une ligne d’information quand au moins un cadre a été remplacé : « 2 contenus externes de cette page ne sont pas affichés dans la démo. Seuls les lecteurs vidéo et les cartes le sont. » Au singulier : « 1 contenu externe de cette page n’est pas affiché… ».

- La ligne est neutre, pas en attention : la démo fonctionne.
- La ligne ne donne pas l’adresse du site.

## 2. Page qui quitte son document : prévenir

Quand la page vivante est remplacée par sa copie fixe, le lecteur affiche un toast neutre, 6 secondes, `role="status"` :

« Ce lien mène hors de la démo. La page reste affichée telle qu’à la capture. »

- Un seul toast par étape : on ne le répète pas si la personne reclique.
- Pas de bouton : il n’y a rien à faire.
- Si la copie fixe est illisible, c’est l’erreur existante qui s’affiche, sans toast.
- Même toast dans l’aperçu de l’éditeur.

## 3. Critères de recette (Sandbox, 1440 et 390 px, clair et sombre)

- Un cadre de 400 × 200 vers une adresse non admise montre l’encart. Un cadre de 1 × 1 ne montre rien. Un cadre de 200 × 120 montre l’icône seule.
- YouTube, Vimeo, Loom, OpenStreetMap et Google Maps s’affichent toujours.
- L’encart a le contraste ≥ 4,5:1 et n’a aucun lien. Son titre est lu par les lecteurs d’écran.
- Un lien qui quitte la page affiche le toast une seule fois, puis la copie fixe.
- La ligne d’information de l’éditeur compte bien les cadres remplacés.

> **Mise à jour du 24/12 :** les vidéos (YouTube et autres services qui ne jouent pas dans la page) et la nouvelle ligne de l’éditeur sont décrites dans `vivant-video.md`. La phrase « Seuls les lecteurs vidéo et les cartes le sont » y est remplacée.
