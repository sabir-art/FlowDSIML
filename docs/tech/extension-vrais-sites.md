# Lot 14 : l'extension sur de vrais sites

Demande du propriétaire : tester l'extension sur de vrais sites riches, pas seulement sur nos pages de
test. Mesures des 19 et 20 décembre, avec l'extension (alors en version 0.3.9) **construite et chargée** dans Chromium.

- Script : `apps/extension/e2e/banc/vrais-sites.cjs` (hors CI : il dépend du réseau et de sites qui changent).
- Chaque passage fait une vraie capture, ouvre l'écran de vérification et envoie au **faux Supabase**.
  Aucune écriture en production, aucun vrai compte, rien de payant, aucune permission ajoutée.
- Aucune image de site tiers n'est dans le dépôt (il est public). Les images ont été regardées une à une
  dans la session ; elles sont décrites ici en texte.
- Lancer : `node e2e/mock-supabase.cjs`, construire avec `WXT_E2E=1 WXT_DEBUGGER=1`, puis
  `SHOTS_DIR=/un/dossier/hors/depot node e2e/banc/vrais-sites.cjs` (filtres `SITES=` et `MODES=`).

## 1. Sites et gestes

| Famille | Site | Gestes joués |
|---|---|---|
| Contenu | Wikipédia (article « Navigateur web ») | titre, paragraphe, lien vers un autre article, titre de la page d'arrivée |
| Contenu | MDN (page « HTML » en français) | titre, paragraphe, lien vers une autre page, titre de la page d'arrivée |
| Application d'une page | TodoMVC (React) | saisie d'une tâche, case cochée, filtre « Completed », filtre « All » |
| Application d'une page | Excalidraw | outil rectangle, tracé sur le canevas (glisser), outil ellipse, clic sur le canevas |
| Boutique de démonstration | SauceDemo | identifiants de test publiés par le site, « Login », « Add to cart », panier, « Checkout » |
| Média avec bandeau de cookies | 20 Minutes | « Accepter et fermer », un titre de la une, titre de l'article |
| Pièges | the-internet.herokuapp.com | cadre (iframe), fenêtre modale, survol, glisser-déposer, nouvel onglet, alertes du navigateur, contenu qui arrive 5 s plus tard, défilement infini |

Modes joués : captures d'écran en cadre Page (avec pause puis reprise), Élément et Zone ; capture guidée ;
« Ajouter à une démo » ; démo HTML guidée ; Sandbox ; vidéo sans micro et avec micro simulé. Pour les
pages pièges : Page, Élément, HTML, Sandbox, vidéo. Chaque clic du banc dure 120 ms, comme un clic de
souris.

Ce que le banc ne peut pas faire (Chromium sans écran) : le vrai popup ouvert par l'icône, la fenêtre
d'autorisation de Chrome, l'image réelle de l'onglet en vidéo (remplacée par un faux flux : la barre, les
repères, la pause, l'écran de revue et le micro simulé sont réels, pas l'image). Les captures d'écran
mesurent 1 280 × 657 au lieu de 800 de haut : c'est la fenêtre du navigateur sans écran, pas un défaut.

## 2. Tableau site × mode

**OK** : tous les gestes donnent le résultat attendu, images et relecture regardées.
**Corrigé** : défaut trouvé ici, corrigé, avec un test local. **Limite** : comportement à connaître (§4).

| Site | Page | Élément | Zone | Guidée | Ajout | HTML guidée | Sandbox | Vidéo | Vidéo + micro |
|---|---|---|---|---|---|---|---|---|---|
| Wikipédia | OK | OK | OK | OK | OK | Corrigé (D6) | Corrigé (D6) | OK | OK |
| MDN | OK | Corrigé (D4) | OK | Corrigé (D4) | Corrigé (D4) | Corrigé (D2, D7) | Corrigé (D2, D7) | OK | OK |
| TodoMVC | OK | OK | OK | OK | OK | Corrigé (D8), L3 | Corrigé (D8), L3 | OK | OK |
| Excalidraw | OK | OK | OK | OK | OK | Limite (L5) | Limite (L5) | OK (L6) | OK (L6) |
| SauceDemo | OK | OK | OK | OK | OK | OK | OK | Corrigé (D3) | Corrigé (D3) |
| 20 Minutes | OK (L7) | OK (L7) | OK (L7) | OK | OK | Limite (L8) | Limite (L8) | OK | OK |

| Page piège | Page | Élément | HTML guidée | Sandbox | Vidéo |
|---|---|---|---|---|---|
| Cadre (iframe) | Corrigé (D9) | Corrigé (D9) | OK (L9) | OK (L9, L10) | OK (L9) |
| Fenêtre modale | OK | OK | Limite (L5) | Limite (L5) | OK |
| Survol puis lien | OK | OK | OK | OK | OK |
| Glisser-déposer | OK | OK | Limite (L5) | Limite (L5) | OK |
| Nouvel onglet | Limite (L11) | Limite (L11) | Limite (L11) | Limite (L11) | Limite (L11) |
| Alertes du navigateur | OK | OK | Limite (L5) | Limite (L5) | OK |
| Contenu qui arrive 5 s plus tard | OK | OK | Limite (L5) | Limite (L5) | OK |
| Défilement infini | OK | OK | OK | OK (L10) | OK |

Partout : la barre est visible et entière, la pause ne capture rien, la reprise recapture, l'écran de
vérification s'ouvre (ou l'envoi part seul quand aucune donnée personnelle n'est repérée), l'envoi
arrive au faux serveur avec le bon nombre d'images et d'étapes, « Ajouter à une démo » dit « Flouter et
ajouter n étapes ». Aucune image vide. La copie fixe rejouée ne fait **aucun** appel réseau. Le mot de
passe de test tapé sur SauceDemo n'est dans aucun champ envoyé ni dans aucune étape.

## 3. Défauts trouvés et corrigés

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D1 | Après un changement de page, la barre n'était reposée qu'à la **fin complète** du chargement. Sur un site chargé de publicités, la page restait sans barre plusieurs secondes et les clics faits entre-temps étaient **perdus sans rien dire**. | Tous les sites lents (0,5 s mesurée sur un site d'actualité rapide ; 3,6 s sur la page lente du test) | La barre revient dès que la page est lisible (captures d'écran et vidéo). `entrypoints/background.ts` | `e2e/barre-page-lente.e2e.cjs` : avant, barre absente 3,6 s et clic perdu ; après, barre en 0,2 s et clic capturé |
| D2 | Composants à « shadow DOM » : la copie HTML montrait **grand ouvert** un menu que le site gardait replié. | MDN (grand menu par-dessus l'article) | Ce qu'un composant n'affiche pas est relevé avant la copie et caché dans la copie. `lib/htmlShadow.ts` | `e2e/html-composants.e2e.cjs`, `lib/htmlShadow.test.ts` |
| D3 | Un bouton écrit en `<input type="submit">` n'avait **pas de nom** : étape et repère vidéo sans titre. | SauceDemo (« Login ») | Le libellé du bouton est lu ; un champ de saisie reste sans nom. `lib/labelText.ts` | `lib/labelText.test.ts` |
| D4 | Si la page changeait **pendant** que Chrome prenait l'image d'une étape, Chrome ne répondait jamais : toutes les captures suivantes attendaient derrière. Sur la page d'arrivée, la barre **disparaissait** au premier clic et plus rien n'était capturé. | MDN, dans 3 modes sur 5 | Une capture sans réponse est abandonnée après 8 s ; la barre ne reste jamais masquée ; l'étape manquée est annoncée tout de suite. `lib/captureQueue.ts`, `entrypoints/recorder.content.ts` | `e2e/capture-page-quittee.e2e.cjs` (rouge 3 fois sur 3 avant), `lib/captureQueue.test.ts` |
| D5 | La capture de la page entière partait **pendant l'appui** de la souris : une fois sur quatre, le clic était avalé (le lien n'était pas suivi). | Page longue avec lien (reproduit en local, 2 fois sur 8) | Elle attend le relâchement (250 ms), n'est pas tentée si la page est déjà partie, et est abandonnée après 3 s : l'étape garde l'image de la fenêtre. `lib/trackedTabs.ts` | `e2e/capture-page-quittee.e2e.cjs` (12 passages verts sur 12 après) |
| D6 | Cases, boutons radio et listes : la copie HTML perdait l'état **coché ou choisi** (posé par un script ou par la personne). | Wikipédia : « Standard » et « Clair » décochés dans la copie | L'état vivant est recopié avant la copie (`lib/htmlFormState.ts`) ; le nettoyage commun le garde depuis le 20/12 (`packages/core`, fait par le dev principal). Le texte tapé reste retiré. | `e2e/html-etat-formulaire.e2e.cjs`, `lib/htmlFormState.test.ts` |
| D7 | Ce qu'un composant dessine dans son arbre caché (« shadow DOM ») n'était pas copié : recherche, « Thème », « Français » absents, bouton sans style. | MDN : fidélité de la copie fixe **66 à 72 %** | L'arbre caché est recopié à plat, comme du DOM ordinaire, avec ses styles limités au composant ; le nettoyage commun est inchangé. `lib/htmlShadow.ts`. Mesuré après : **97,4 %**, toujours 0 appel réseau. | `e2e/html-composants.e2e.cjs`, `lib/htmlShadow.test.ts` |
| D8 | La vérification HTML annonçait des centaines de « données personnelles » pour un catalogue chargé par la page. | TodoMVC : **423** annoncées | Le chiffre du haut ne compte que le visible ; le reste est dit à part (« Et n valeurs dans les données chargées par la page, remplacées par précaution. »). Le masquage ne change pas. `entrypoints/html-review/main.ts` | `e2e/html-donnees-chargees.e2e.cjs` |
| D9 | Un clic dans un cadre (iframe) n'était ni capturé ni annoncé. | Page piège avec un éditeur de texte dans un cadre | Cadre du même site : le clic est capturé comme sur la page (captures d'écran). Autre site, HTML, vidéo : la barre l'annonce une fois par cadre. Aucune permission de plus, manifeste inchangé. `lib/frames.ts` | `e2e/cadres.e2e.cjs`, `lib/frames.test.ts` |

D4 et D5 ne touchent que la construction **avec** le protocole de débogage (`WXT_DEBUGGER=1`, celle des
tests et de l'option A). La version de la boutique (option B, sans débogage) prend l'image autrement et
n'a pas ces deux défauts ; D1, D2 et D3 la concernent.

## 4. Limites à connaître

| | Limite | Ce que voit la personne | Suite possible |
|---|---|---|---|
| L3 | Sur une application d'une page, l'enregistrement vivant **repart de zéro** : il rejoue les scripts, pas ce que la personne a fait. | TodoMVC : la tâche ajoutée et cochée est dans la copie fixe, pas dans l'enregistrement vivant rejoué (liste vide). | Par conception (D16). À dire dans l'aide : un Sandbox montre le site, pas l'état créé pendant la capture. |
| L5 | En HTML, une étape = une page copiée. Un changement **dans** la page (fenêtre modale fermée, glisser-déposer, texte arrivé plus tard, dessin sur un canevas) ne crée pas de page. | Une seule page copiée. « Ajouter cette page » dans la barre copie l'état voulu. | Connu (L60). Le dire dans l'aide du mode HTML. |
| L6 | Un outil sans texte ni nom accessible n'a pas de libellé. | Excalidraw : repères vidéo vides pour les outils, « Actions pour la forme sélectionnée » pour un clic sur le canevas. | Les sites sans nom accessible donneront toujours « Cliquez ici ». |
| L7 | Sur une page lourde, l'image d'une étape peut montrer l'état **d'après** le clic. | 20 Minutes : l'image de l'étape « Accepter et fermer » montre la page sans le bandeau. | La prise d'image dure plus longtemps que l'appui. À vérifier à la main sur un poste réel avant une 0.4.0. |
| L8 | Le bandeau de cookies fait partie de la première page copiée. | 20 Minutes : la copie HTML s'ouvre sur le bandeau. | Le popup le dit maintenant dans les vues HTML et Sandbox : « Acceptez les cookies et fermez les fenêtres avant de démarrer : la première page est copiée telle quelle. » |
| L9 | Un clic dans un cadre (iframe) d'un **autre site** n'est pas capturé. | La barre le dit une fois par cadre : « Les clics dans ce cadre ne sont pas capturés » (corrigé D9 pour les cadres du même site). | Écouter un cadre d'un autre site demanderait de changer le manifeste : à décider par le propriétaire. En HTML et en vidéo, aucun cadre n'est écouté : la barre le dit aussi. |
| L10 | L'enregistrement vivant rejoué diffère du site quand la page se construit par scripts ou par défilement. | Cadre : 68 % ; défilement infini : 51 % (la page rejouée repart du haut). La copie fixe est à 100 %. | Même cause que L3. |
| L11 | Un nouvel onglet n'est suivi que si « Suivre les nouveaux onglets » est activé. | Le clic qui ouvre l'onglet est capturé ; ceux faits dans le nouvel onglet ne le sont pas. | Voulu. Le banc joue le réglage par défaut (désactivé). |

Deux pièges du banc lui-même, sans rapport avec l'extension : la bulle « mot de passe compromis » de
Chrome avale les clics après la connexion à SauceDemo (le gestionnaire de mots de passe est coupé dans le
profil du banc) ; un clic de script instantané (0 ms) part avant la prise d'image.

## 5. Ce que montrent les images (regardées une à une)

- **Wikipédia.** Captures Page : l'article entier, net, sans la barre. Élément : le cadre entoure le titre,
  puis le paragraphe. Zone : la zone tracée ; un clic hors de la zone garde la page entière (voulu). La
  copie fixe est identique au site à 99,9 % ; les boutons radio « Standard » et « Clair », décochés avant le correctif D6, y sont maintenant cochés (repassé sur le site : 100 %). La vérification annonce 2 pages,
  9 scripts, 10 données remplacées (noms de personnes de l'article).
- **MDN.** Captures nettes. Copie fixe après les correctifs D2 et D7 : l'article, le menu replié, la
  recherche, « Thème », « Français », le filtre et le bouton « View in English » avec son style ; même les
  encarts de publicité sont là. L'enregistrement vivant est conforme, publicité en moins.
- **TodoMVC.** Les 4 étapes montrent la liste à chaque instant. Les trois pages HTML (liste, filtre
  « Completed », filtre « All ») sont copiées seules au changement d'adresse ; l'étape de saisie garde
  « Préparer la démo ».
- **Excalidraw.** Le tracé (glisser) est capturé comme une étape ; le canevas est copié en image (98,5 %).
- **SauceDemo.** Avec un appui de 60 à 200 ms, l'image de l'étape « Login » montre bien la page de
  connexion. Les pages produits et panier sont copiées à 100 %, images comprises.
- **20 Minutes.** Captures nettes malgré la publicité. La vérification HTML liste 20 scripts et un
  « contenu d'un autre site » (le bandeau de consentement).
- **Vidéo.** Sur chaque site : compte à rebours, barre « Vidéo », pause et reprise, un repère par clic au
  bon libellé, écran « Vérifier la vidéo » ; avec le micro simulé, le bouton Micro est dans la barre et le
  fichier porte le son (taille doublée).

## 6. À vérifier à la main avant une 0.4.0

1. Le vrai popup et « Capturer seulement cette page » (aucun test automatique ne peut le prouver).
2. La fenêtre d'autorisation de Chrome (sites, micro).
3. L7 sur un poste réel : image d'une étape sur une page très lourde.
4. Une vraie vidéo d'onglet sur un des sites de ce rapport.
