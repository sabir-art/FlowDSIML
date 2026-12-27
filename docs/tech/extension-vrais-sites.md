# L'extension sur de vrais sites (lots 14 à 17)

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

---

# Lot 15 : onze autres sites, et l'arrivée dans l'app

Suite du lot 14, demandée par le propriétaire (« surtout améliorer le UI/UX »). Mesures du 24 décembre,
extension **construite et chargée** dans Chromium, version 0.4.0 puis 0.4.1 après corrections.

- Sites : `apps/extension/e2e/banc/vrais-sites-lot15.cjs` (ajoutés à la liste du banc du lot 14).
- Nouveau : après l'envoi, ce que l'extension a écrit est **rouvert dans la vraie app** (éditeur et aperçu),
  servie en local sur son faux Supabase : `apps/extension/e2e/banc/vrais-sites-app.cjs`. On vérifie que
  chaque étape s'affiche, que l'aperçu se lit et qu'aucune erreur n'apparaît. `APP=0` saute cette partie.
- Mêmes règles : faux Supabase, aucun vrai compte (les identifiants utilisés sont ceux que les sites de
  démonstration publient), rien de payant, aucune permission ajoutée, aucune image de site tiers dans le dépôt.

## 7. Sites et gestes du lot 15

| Famille | Site | Gestes joués |
|---|---|---|
| Administration de démonstration | react-admin (« Posters Galore », Material UI) | identifiants de démonstration, « Sign in », menus « Posters » puis « Customers » |
| Administration de démonstration | AdminLTE 3 | repli du menu (icône seule), carte du tableau de bord, menu « Widgets », retour |
| Documentation avec onglets | Bootstrap (« Navs and tabs ») | titre, onglets « Profile » et « Contact », lien vers une autre page, titre d'arrivée |
| Documentation avec onglets | Vite (VitePress) | titre, onglets de commande « Yarn » et « pnpm », page « Features » |
| Glisser-déposer | SortableJS | clic sur un élément, glisser un élément de la liste, clic sur l'élément déplacé |
| Glisser-déposer dans un cadre | jQuery UI « Sortable » (cadre du même site) | clic puis glisser dans le cadre |
| Page longue à chargement progressif | quotes.toscrape.com/scroll | citation, défilement jusqu'au chargement suivant, citation chargée, auteur |
| Catalogue paginé | books.toscrape.com | un livre, sa fiche, « Home », « next » |
| Formulaire | page d'essai de Selenium (envoi par l'adresse) | texte et mot de passe d'essai, liste déroulante, case, bouton radio, « Submit », message |
| Formulaire à étapes dans un cadre | W3Schools (éditeur d'essai, cadre du même site) | étape 1 : saisie puis « Next » ; étape 2 |
| Site lent | the-internet (« Slow Resources ») | titre pendant le chargement, paragraphe |

Modes joués sur chaque site : captures en cadre Page et Élément, démo HTML guidée, Sandbox, vidéo.

## 8. Tableau site × mode du lot 15

| Site | Page | Élément | HTML guidée | Sandbox | Vidéo | Ouverture dans l'app |
|---|---|---|---|---|---|---|
| react-admin | OK | OK | Corrigé (D10, D14) | Corrigé (D10, D14) | Corrigé (D12) | OK |
| AdminLTE | OK | OK | OK | OK | OK (P5) | OK |
| Bootstrap | OK | OK | Limite (L5, P2) | Limite (L5, P2) | OK | OK |
| Vite | OK | OK | Corrigé (D13) | Corrigé (D13) | OK | OK |
| SortableJS | OK | OK | Limite (L5) | Limite (L5) | OK | OK |
| jQuery UI (cadre) | OK | OK | Limite (L12) | Limite (L12) | Corrigé (P9) | OK |
| Page longue | OK | OK | OK | OK | OK | OK |
| Catalogue | OK | OK | OK (P3) | OK (P3) | OK | OK |
| Formulaire Selenium | OK | OK | Corrigé (D11) | Corrigé (D11) | Corrigé (D12) | OK |
| Formulaire W3Schools (cadre) | OK | OK | Limite (L12) | Limite (L12) | Corrigé (P9) | OK |
| Site lent | OK | OK | OK | OK | OK | OK |

Partout : 55 passages, aucune image vide, la barre est entière, l'envoi arrive avec le bon nombre d'images
et d'étapes, l'éditeur de l'app affiche chaque étape et l'aperçu se lit, sans erreur dans la console de l'app.

## 9. Défauts trouvés et corrigés au lot 15 (version 0.4.1)

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D10 | Application d'une page : après « Sign in », l'écran bouge d'abord (bouton qui tourne), puis l'adresse change quand le serveur répond. L'état d'attente était copié comme une étape, et la page d'arrivée **n'était jamais copiée** : la démo montrait deux fois la connexion, jamais le tableau de bord. | react-admin, HTML et Sandbox | L'adresse reste surveillée après un changement d'écran ; la copie de l'état d'attente est retirée et la page d'arrivée copiée à sa place. `entrypoints/htmlbar.content.ts` | `e2e/html-etat-transitoire.e2e.cjs` (rouge avant : « Connexion → Connexion en cours » ; vert après : « Connexion → Tableau de bord ») |
| D11 | **Fuite.** Un formulaire envoyé par l'adresse (méthode GET) écrit dans l'adresse de la page d'arrivée tout ce qu'on a tapé, mot de passe compris. Cette adresse partait telle quelle avec l'étape (`page_url`), la fiche de la page et l'enregistrement vivant. | Page d'essai de Selenium : `…?my-password=…` dans 2 étapes | Les valeurs d'un paramètre au nom sensible (mot de passe, jeton, clé, session…) et celles où une donnée personnelle est reconnue sont remplacées par `***` avant tout envoi, dans les 3 modes. Le reste de l'adresse ne change pas. `lib/safeUrl.ts` | `e2e/adresse-sensible.e2e.cjs` (rouge sans le correctif : mot de passe et e-mail dans l'envoi), `lib/safeUrl.test.ts` |
| D12 | Un champ dont le libellé est écrit à côté (Material UI, `<label>` autour du champ) n'avait **pas de nom** en captures d'écran et en vidéo : bulle « Cliquez ici », repère vidéo vide. | react-admin (« Username »), Selenium (4 repères vides sur 6) | Le champ prend son libellé, comme en capture HTML ; jamais ce qu'on y a tapé. `lib/typedField.ts` | `lib/typedField.test.ts` |
| D13 | Le nom d'une étape finissait par un caractère invisible (l'ancre « # » des titres d'une documentation). | Vite : « Getting Started » suivi d'un espace de largeur nulle | Les caractères invisibles sont retirés des titres d'écran. `lib/screenChange.ts` | `lib/screenChange.test.ts` |
| D14 | Changer d'écran **pendant** qu'une copie HTML se termine (ranger les images d'un tableau de bord prend plusieurs secondes) : la copie gardait le contenu de l'écran d'avant avec le titre et l'adresse du suivant, et la page suivante n'était **jamais copiée**. | react-admin : le tableau de bord rangé sous le nom et l'adresse de « Posters », la liste « Posters » absente | Titre, nom d'écran et adresse sont lus au moment de la copie, pas à la fin ; une page où l'on arrive pendant une copie est copiée dès que celle-ci est finie. `lib/htmlCapture.ts`, `entrypoints/htmlbar.content.ts` | `e2e/html-copie-lente.e2e.cjs` (rouge avant : « Accueil → Stock » avec l'adresse de « Clients » ; vert après, 3 passages) |

## 10. Améliorations UI/UX du lot 15 (tranchées par la lead UX)

Constats envoyés à la lead UX avant de coder ; ses décisions sont dans
`docs/ux/specs/extension-lot15-ameliorations.md`.

| | Constat sur les vrais sites | Ce qui change dans la 0.4.1 | Test |
|---|---|---|---|
| P1 | Le bouton disait « Flouter et envoyer » même quand rien n'allait être flouté. | « Envoyer n captures » (ou « Ajouter n étapes ») quand aucune zone ne sera floutée ; le bouton suit chaque zone cochée, décochée ou tracée. | `e2e/verif-bouton.e2e.cjs` |
| P2 | En HTML, 5 clics sur des onglets donnaient 1 page, sans explication. | La barre dit « Chaque nouvel écran devient une étape ». Au premier clic qui change la page sans créer d'étape : « Même écran : rien de nouveau à copier. », une fois par capture. | `e2e/html-meme-ecran.e2e.cjs` |
| P3 | Noms d'étapes longs : « Posters Galore Administration · après « SIGN IN » ». | Titre sans le nom du site commun, 40 caractères au plus ; en double : le libellé du clic (« Sign in ») ; sinon « Titre (2) ». | `lib/stepNames.test.ts` |
| P4 | « Cliquez ici » pour un bouton à icône seule. | « Cliquez sur ce bouton », « sur ce lien », « dans ce champ », « sur cette icône » ; le texte alternatif de l'image contenue sert de nom. | `lib/geometry.test.ts`, `lib/labelText.test.ts` |
| P5 | Repère vidéo sans titre. | « Clic n », numéroté dans l'ordre des repères. | `lib/video.test.ts` |
| P6 | La barre et sa carte couvrent le bas de la page (pied de formulaire, pagination). | Bouton « Réduire la barre » : pastille de 44 px en bas à droite (point d'enregistrement et compteur). La capture continue, l'état est gardé d'une page à l'autre et oublié à la capture suivante. | `e2e/barre-reduite.e2e.cjs` |
| P7 | Pastille « 0 » sans libellé sur les vignettes. | Pas de pastille à 0 ; à partir de 1 : « n zones floutées ». | `e2e/verif-bouton.e2e.cjs` |
| P9 | En vidéo, aucun repère quand toute l'action se passe dans un cadre du même site. | Les clics d'un cadre du même site deviennent des repères, comme en captures. Autre site : l'annonce ne change pas. | `e2e/cadres.e2e.cjs` |

P8 (libellés doublés « GitHub GitHub » dans « Liens externes » de l'éditeur) est hors de l'extension :
transmis au chef d'orchestre pour le dev principal.

Conséquence de P6 à connaître : la barre a un bouton de plus (44 px). À quatre largeurs de fenêtre
intermédiaires, elle se replie un cran plus tôt : en pause, la phrase d'état est masquée et « En pause »
reste affiché (`e2e/barre-etroite.e2e.cjs` : 270 contrôles au lieu de 274, tous verts).

## 11. Limites vues au lot 15

| | Limite | Ce que voit la personne | Suite possible |
|---|---|---|---|
| L5 | (rappel) Une étape HTML = un écran copié. Onglets sans changement d'écran, glisser-déposer : pas de nouvelle page. | Bootstrap, SortableJS : 1 page. La barre l'explique maintenant (P2). | « Ajouter cette page » copie l'état voulu. |
| L12 | Le contenu d'un **cadre** n'est pas dans la copie HTML : le nettoyage commun retire tout cadre qui n'est pas une vidéo ou une carte connue. | jQuery UI, W3Schools : la zone du cadre est vide dans la copie (fidélité 88 à 95 %). Les captures d'écran et la vidéo le montrent bien. | Recopier à plat un cadre du même site, comme les composants (D7), demanderait un chantier dans `packages/core` : à décider. |
| L13 | Un Sandbox d'une seule page n'a aucune zone cliquable. | L'aperçu de l'app affiche son avertissement « Aucune zone cliquable ». | Normal : il faut au moins deux pages, ou ajouter une zone dans l'éditeur. |
| L14 | Revenir sur une page déjà copiée crée une nouvelle copie. | Catalogue : « All products » trois fois (au départ, après « Home », après « next »), nommées par leur clic depuis P3. | Voulu : chaque passage peut montrer un état différent. |
| L10 | (rappel) L'enregistrement vivant rejoué par le banc diffère du site quand la page se construit par scripts. | Vite : 86,9 % (la page rejouée hors de son adresse affiche « 404 » ; l'aperçu de la vraie app, lui, affiche la page). | Même piste que L3, côté lecteur. |

---

# Lot 16 : éditeurs de texte, tableaux, cartes, graphiques et sites en français

Demande du chef d'orchestre après le lot 15. Mesures du 24 décembre, extension 0.4.1 **construite et
chargée** dans Chromium, même méthode (faux Supabase, ouverture de chaque envoi dans la vraie app).
Sites : `apps/extension/e2e/banc/vrais-sites-lot16.cjs`.

## 12. Sites et gestes du lot 16

| Famille | Site | Gestes joués |
|---|---|---|
| Éditeur de texte | ProseMirror (exemple de base) | saisie d'une phrase, bouton du menu (icône seule), menu « Insert », titre |
| Éditeur de texte | Lexical (bac à sable) | saisie, « gras », menu « Insert », « Horizontal Rule » |
| Éditeur de texte dans un cadre | TinyMCE (exemple de base, cadre du même site) | titre, saisie dans le cadre, « Bold » |
| Tableau | DataTables | tri par « Age », recherche, clic sur une ligne, page suivante |
| Tableau | Tabulator | tri par « Name », cellule, titre |
| Carte | Leaflet (exemple complet) | zoom, marqueur, glisser la carte, clic sur la carte |
| Carte | OpenStreetMap (interface en français) | zoom, bouton « Couches », glisser la carte |
| Graphique (canevas) | Chart.js | « Randomize », « Add Dataset », clic sur le graphique, autre page |
| Graphique dans un cadre | ECharts (éditeur d'exemples, cadre du même site) | clic sur le graphique, « Run » |
| Site en français | service-public.gouv.fr (fiche pratique) | refus des cookies, titre, deux volets dépliables, autre fiche |
| Site en français | Insee (tableau de chiffres) | titre, cellule du tableau, lien « Niveaux géographiques » |
| Site en français | Wikipédia (grand tableau triable) | en-tête triable, ligne, lien vers un article, titre |

Écarté : le bac à sable de Quill, dont l'éditeur vit dans un cadre d'un **autre** site (limite L9).

## 13. Tableau site × mode du lot 16

| Site | Page | Élément | HTML guidée | Sandbox | Vidéo | Ouverture dans l'app |
|---|---|---|---|---|---|---|
| ProseMirror | OK | OK | OK (L5) | OK (L5) | OK (P5) | OK |
| Lexical | OK | OK | OK | OK (L10) | OK | OK |
| TinyMCE (cadre) | OK | OK | Limite (L12) | Limite (L12) | OK | OK |
| DataTables | OK | OK | OK | OK | OK | OK |
| Tabulator | OK | OK | OK (L15) | OK (L15) | OK | OK |
| Leaflet | OK | OK | Corrigé (D15) | Corrigé (D15) | OK | OK |
| OpenStreetMap | OK | OK | Corrigé (D15, D17) | Corrigé (D15, D17) | OK | OK |
| Chart.js | OK | OK | Corrigé (D16) | Corrigé (D16) | OK | OK |
| ECharts (cadre) | OK | OK | Limite (L12) | Limite (L12) | OK | OK |
| service-public | OK | OK | Corrigé (D18) | non rejoué | OK | OK |
| Insee | OK | OK | OK | OK | OK | OK |
| Wikipédia (tableau) | OK | OK | OK | OK | OK | OK |

service-public, Sandbox : non rejoué après la correction D18. Le site a une protection contre les robots
qui a fini par bloquer le banc (réponses vides, puis sa page « Service-public.fr renforce temporairement sa
sécurité ») ; je n'ai pas insisté. La démo HTML guidée, elle, a été rejouée : 2 pages, copie fixe à 100 %.

Mesures après les corrections D15 et D17, sur les vrais sites : Leaflet, copie fixe **7 % → 100 %** ;
OpenStreetMap, copie fixe **21 % → 99,8 %** et enregistrement vivant **38 % → 99,8 %**.

Ce qui marche bien, à retenir : un **graphique dessiné sur un canevas** est copié en image, identique au
site (Chart.js : 100 %) ; les **tableaux** triés, filtrés et paginés donnent une page par état (DataTables :
4 pages nommées « Zero configuration », « Age », « Search: », « Systems Administrator ») ; le texte d'un
éditeur « contenteditable » est dans la copie ; les sites en français passent sans défaut propre à la langue.

## 14. Défauts trouvés et corrigés au lot 16

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D15 | **Cartes perdues dans la copie HTML.** Pour ranger une image dans la copie, l'extension la relisait depuis son service de fond : la demande ne disait pas de quelle page elle venait. Le serveur de tuiles d'OpenStreetMap répond alors par une image « accès bloqué » (avec un code de réussite) : chaque tuile de la carte était remplacée par cette image. | Leaflet : fidélité de la copie **7 %** ; OpenStreetMap : **21 %**. Toute carte à tuiles d'un logiciel métier est concernée. | Une image ou une police est d'abord relue depuis la page elle-même, comme le fait le site (même règle d'adresses, de types et de tailles) ; si le site ne l'autorise pas, le service de fond prend le relais comme avant. `entrypoints/htmlbar.content.ts`, `lib/assetFetch.ts`. Après : Leaflet **100 %**, OpenStreetMap **72 %**, puis **99,8 %** avec D17. | `e2e/html-image-provenance.e2e.cjs` (rouge avant : « ACCES-BLOQUE » dans la copie ; vert après) |
| D16 | Le nom d'une étape commençait par l'ancre du titre : « # Vertical Bar Chart ». | Chart.js (documentation VuePress) | Le lien d'ancre d'un titre (« # », « ¶ ») n'est plus lu dans le nom de l'écran. `lib/screenChange.ts` | `lib/screenChange.test.ts` |
| D17 | **La feuille de style d'impression s'appliquait à l'écran dans la copie.** La copie range toutes les feuilles du site dans une seule ; une feuille réservée à l'impression (`media="print"`) y perdait sa condition. Ce que le site masque à l'impression (en-tête, menus, boutons, panneaux) disparaissait de la copie. | OpenStreetMap : en-tête, panneau de gauche et boutons de la carte absents (fidélité 72 %). Tout site qui a une feuille d'impression est concerné. | Chaque feuille garde sa condition de média dans la copie fixe (`@media print { … }`) et dans l'enregistrement vivant ; une feuille de rechange (« alternate ») n'est plus appliquée. `lib/htmlCapture.ts`, `lib/liveCapture.ts`. Vérifié sur le vrai site : en-tête, panneau et boutons à la même place que sur le site (fidélité 99,8 %). | `e2e/html-feuille-impression.e2e.cjs` (rouge avant : menu, outils, volet et pied masqués), `lib/liveCapture.test.ts` |
| D18 | **La copie ne finissait pas sur un site de l'État.** La feuille de style du design DSFR référence 726 icônes et 20 polices ; la copie les relisait une à une, et la barre restait plus d'une minute sur « Capture de la page… » (aucune page copiée pendant l'essai). | service-public.gouv.fr ; tout site au design DSFR, et plus généralement toute feuille riche en icônes | Les images et polices d'une feuille sont lues par douze à la fois et rangées en une passe ; chaque ressource n'est lue qu'une fois par copie (copie fixe et enregistrement vivant partagés). `lib/htmlCapture.ts`, `lib/liveCapture.ts` | `e2e/html-feuille-icones.e2e.cjs` (240 icônes de 100 ms : page non copiée en 45 s avant ; 4,8 s après) |
| P8 | Libellés doublés « GitHub GitHub » dans « Liens externes » de l'éditeur (constat du lot 15) : le titre caché de l'icône svg était lu avec le texte du lien. | Vite, tout lien « icône + texte » | Le libellé d'un lien est son texte affiché, sans le titre de ses icônes ; un lien à icône seule prend son nom accessible, son `title`, puis le titre de l'icône. `lib/labelText.ts`, `lib/htmlCapture.ts` | `lib/labelText.test.ts` |

## 15. Limites vues au lot 16

| | Limite | Ce que voit la personne | Suite possible |
|---|---|---|---|
| L12 | (rappel, confirmée) Le contenu d'un **cadre** n'est pas dans la copie HTML. | TinyMCE : l'éditeur est vide dans la copie (son texte vit dans un cadre). ECharts : la zone du graphique est vide. Avec jQuery UI et W3Schools au lot 15, cela fait **4 sites sur 23**, dont l'éditeur de texte le plus répandu des logiciels métier. | À remonter en priorité : recopier à plat un cadre du même site dans la copie fixe. Faisable côté extension, comme les composants (D7), sans toucher au nettoyage commun. |
| L15 | La détection floute trop sur une page de démonstration de tableaux. | Tabulator : en plus des noms et dates de naissance fictifs du tableau (attendu), un titre et un paragraphe de la page sont floutés (168 remplacements). | La vérification avant l'envoi permet de les garder un à un. À examiner : pourquoi ce titre est pris pour un nom. |
| L10 | (rappel) L'enregistrement vivant rejoué par le banc reste vide pour une application construite par ses scripts. | Lexical : 25 % ; Leaflet : 2 %. La copie fixe est à 100 %. | Même piste que L3, côté lecteur. |

---

# Lot 17 : les cadres du même site dans la copie HTML (version 0.4.2)

Décision du chef d'orchestre du 24 décembre, sur la limite L12 : le contenu d'un cadre (iframe) manquait
dans la copie HTML sur 4 sites sur 23, dont l'éditeur de texte le plus répandu des logiciels métier.

## 16. Ce qui change

Un cadre dont le document est lisible depuis la page (même site ; aucune permission de plus, manifeste
inchangé) est recopié **à plat** dans la copie fixe, sur le modèle des composants (D7) :

- le cadre devient un bloc de sa taille (bordure comprise), qui contient le corps de son document ;
- ses styles sont recopiés, limités à ce bloc ; ils priment sur ceux de la page, et ceux de la page ne
  débordent pas dans le bloc (ils y sont annulés, comme dans un document neuf) ;
- une règle conditionnée à la largeur est tranchée pour la largeur du **cadre**, pas celle de la page ;
- son contenu passe par les mêmes protections que le reste : détection et remplacement des données
  personnelles, images rangées dans la copie, cases cochées gardées, scripts retirés, puis le nettoyage
  commun, inchangé ;
- un cadre écrit par un script (sans adresse) est recopié aussi ;
- un cadre d'un **autre** site n'est pas lisible : rien ne change pour lui (limite L9).

Code : `lib/htmlFrames.ts` (un sujet, trois sections), branché dans `lib/htmlCapture.ts`.
Tests : `e2e/html-cadre-meme-site.e2e.cjs` (12 contrôles ; rouge avant sur le contenu, les styles, la largeur, l'image, la case et le cadre écrit par script), `lib/htmlFrames.test.ts`.

## 17. Mesures sur les quatre sites cibles (démo HTML guidée)

| Site | Avant | Après | Ce que montre la copie |
|---|---|---|---|
| TinyMCE (éditeur dans un cadre) | éditeur vide, 94,7 % | **96,1 %** | le texte de l'éditeur, avec titres, gras, couleurs et liens, comme sur le site |
| jQuery UI « Sortable » | liste absente, 94,6 % | **99,5 %** | les sept éléments de la liste, à leur place |
| W3Schools (formulaire à étapes) | formulaire absent, 88,2 % | **91,2 %** | le formulaire « Register », ses champs et son bouton ; l'écart restant vient de la publicité vidéo d'un autre site, absente de la copie |
| ECharts (graphique dans un cadre) | graphique absent, 99,2 % | 98,7 % | le graphique, copié en image ; il est posé quelques pixels plus bas que sur le site |

Les chiffres comparent l'image de la copie à celle du site, pixel par pixel : un contenu absent sur fond
blanc coûtait peu de points, d'où des écarts modestes pour un gain visible très net.

## 17 bis. Non-régression et vitesse (0.4.2)

Après le lot 17, les sites des lots 14 et 15 ont été rejoués en démo HTML guidée avec la 0.4.2 : aucun
recul. Wikipédia 100 %, MDN 98,5 %, TodoMVC 99,7 %, SauceDemo 100 %, AdminLTE 98,5 %, catalogue 99,7 %,
formulaire Selenium 99,8 % (toujours aucun mot de passe dans l'envoi). La page piège à cadre (éditeur
TinyMCE dans un cadre) passe à 100 %, et le site d'administration react-admin donne 4 pages au lieu de 3
(effet du correctif D14).

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D19 | Les images d'une page étaient relues **une à une** pour être rangées dans la copie. Sur une page riche en images, la barre restait longtemps sur « Capture de la page… ». | Site d'actualité : 129 images, 17 s de copie ; la première page n'arrivait pas dans le délai du banc. | Les images de la page sont lues par douze à la fois, comme les icônes des feuilles de style (D18) ; leur adresse est relevée d'un coup, au moment de la copie. `lib/htmlCapture.ts` | `e2e/html-feuille-icones.e2e.cjs` (240 icônes et 120 images : 17,6 s avant, 6,9 s après) |

## 18. Limites du lot 17

| | Limite | Ce que voit la personne | Suite possible |
|---|---|---|---|
| L17 | Un cadre **dans** un cadre n'est pas recopié. | Sa place reste vide dans le bloc du cadre parent. | Recopier en profondeur, si un vrai site le demande. |
| L18 | Le bloc s'ouvre en haut du document du cadre. | Un cadre que la personne avait fait défiler est montré depuis le haut ; on peut le faire défiler dans la copie. | Reprendre la position de défilement. |
| L19 | Les unités liées à la fenêtre (`vh`, `vw`) valent pour la page, pas pour le cadre. | Un élément dimensionné en `100vh` dans le cadre peut être plus grand que dans le site. | Réécrire ces unités en pixels au moment de la copie. |
| L20 | Seule la copie fixe est concernée. | L'enregistrement vivant d'un Sandbox garde son comportement d'avant pour les cadres. | À voir avec le lecteur. |
| L9 | (rappel) Un cadre d'un autre site n'est pas copié. | Vidéo ou publicité d'un autre site : place vide. | Demanderait de changer le manifeste. |


## 19. Lot 18 : logiciels métier avec une démo publique (version 0.4.3)

Six démos publiques, ouvertes sans créer de compte (identifiants de démonstration affichés par l'éditeur
lui-même quand il y en a) : un CRM, un logiciel de gestion français, un outil de suivi de parc et de
tickets de matériel, un agenda, deux tableurs. Cinq modes chacun, soit 30 passages. Aucune image de ces
sites n'est dans le dépôt. Banc : `e2e/banc/vrais-sites-lot18.cjs`.

Écartés : FreeScout (sa démo demande une adresse e-mail), osTicket et Wekan (démos injoignables d'ici).

| Logiciel | Page | Élément | HTML guidé | Sandbox | Vidéo | Fidélité de la copie HTML |
|---|---|---|---|---|---|---|
| EspoCRM (CRM) | oui | oui | 5 pages | 5 pages | oui | 98,6 % |
| Dolibarr (gestion, en français) | oui | oui | 5 pages | 5 pages | oui | 100 % |
| Snipe-IT (parc et tickets de matériel) | oui | oui | 2 pages | 2 pages | oui | 99,7 % |
| TOAST UI Calendar (agenda) | oui | oui | 4 pages | 4 pages | oui | 74,7 % → **99,8 %** après L21 |
| Handsontable (tableur) | oui | oui | 1 page | 1 page | oui | 91,7 % → **99,9 %** après L21 |
| Luckysheet (tableur dessiné) | oui | oui | 1 page | 1 page | oui | 99,6 % |

Tous les envois aboutissent, aucune saisie ne fuit (le mot de passe de démonstration de Dolibarr et de
Snipe-IT n'est dans aucun envoi), et les démos s'ouvrent dans l'application avec leurs étapes.

### Défauts trouvés et corrigés

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D20 | Un lien de menu **replié en icônes** n'avait pas de nom : son libellé est dans la page, mais masqué. Bulle « Cliquez sur ce lien », repère vidéo vide. | EspoCRM : menu de gauche (Accounts, Opportunities, Calendar). | Sans texte affiché ni titre propre, l'élément prend le nom porté par ce qu'il contient (nom accessible, `title`, titre de l'icône). Résultat : « Accounts », « Opportunities », « Calendar ». `lib/labelText.ts` (`hiddenName`), `lib/typedField.ts` | `lib/typedField.test.ts`, `lib/labelText.test.ts` |
| D21 | Un **symbole seul** ou un **identifiant technique** servait de nom d'étape : « ▼ », « 2ea63b97-f355-… ». | Handsontable (flèche d'une cellule à liste), Snipe-IT (ligne de tableau). | Un texte sans lettre ni chiffre, un UUID ou une longue suite hexadécimale ne nomme rien : on prend la ligne suivante du texte (« Footrest »), sinon la phrase de repli (« Cliquez sur ce bouton », « Clic 3 »). `lib/labelText.ts` (`meaningless`) | idem |

### Limites vues au lot 18

| | Limite | Ce que voit la personne | Suite possible |
|---|---|---|---|
| L21 | **Corrigée (0.4.3).** La copie HTML ne gardait pas le défilement d'une zone interne (grille d'un agenda, corps d'un tableau). | L'agenda copié montrait la grille depuis minuit, le tableur ses premières lignes. | L'extension note la position de chaque zone défilée (`data-fd-scroll="haut,gauche"`, `lib/htmlScroll.ts`, test `e2e/html-zone-defilee.e2e.cjs`) ; le lecteur la repose à l'ouverture (`packages/player-core`, fait par le dev principal). Mesuré avec les deux moitiés réunies : agenda 74,7 % → 99,8 %, tableur 91,7 % → 99,9 %. L'enregistrement vivant d'un Sandbox n'est pas concerné. |
| L22 | Un tableur **dessiné sur un canevas** n'a pas de cellules dans la page. | Le clic sur une cellule n'a pas de nom (« Clic 2 » ; avant le lot 19, il prenait un nom faux, voir D22) ; la copie HTML montre le tableur en image, fidèle mais figé. | Aucune côté extension. |
| L23 | Un logiciel qui charge ses scripts **à la demande** (EspoCRM : plus de 1 000 fichiers demandés à la relecture) ne revit pas dans l'enregistrement vivant d'un Sandbox. | La copie fixe est fidèle (98,6 %) ; la version « vivante » affiche la page mais ses menus ne répondent pas. | Limite connue de l'enregistrement vivant (les demandes vers le site d'origine sont coupées). |
| L24 | L'agenda de démonstration tire ses rendez-vous **au hasard** à chaque chargement. | Dans l'enregistrement vivant, les rendez-vous ne sont pas ceux de la capture (53,8 %). La copie fixe garde les bons. | Propre aux démos à données aléatoires. |
| L25 | Noms d'étapes tirés de l'interface du logiciel : « prev », « 01:00 ». | Bulle « Cliquez sur « prev » » : c'est le nom que le logiciel donne à son bouton. | La personne renomme l'étape dans l'éditeur. |

## 20. Lot 19 : les limites du lot 18 qui touchent un usage courant

### Corrigé côté extension

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D22 | Un clic dans une grande zone marquée `tabindex="-1"` (grille d'un tableur, fenêtre) prenait pour nom **tout le texte de la zone**. | Luckysheet : repère vidéo « Add(more rows at bottom) Back to the top » pour un clic sur une cellule. | `tabindex="-1"` seul ne fait plus un élément actif : le clic se nomme par ce qui est vraiment cliqué, sinon par la phrase de repli (« Clic 2 »). `lib/labelText.ts` (`INTERACTIVE`), même règle pour les captures, la vidéo et le cadre du mode Élément. | `lib/typedField.test.ts` |
| D23 | Une **heure ou un nombre seul** nommait l'étape quand on cliquait dessus dans un bloc qui a un vrai nom. | Agenda : clic sur l'heure d'un rendez-vous, étape « 01:00 ». | Sans lettre et hors élément actif, on prend le nom du bloc court qui l'entoure (le titre du rendez-vous). Jamais dans un tableau ni une liste, où le voisin est une autre donnée ; un numéro de page ou un bouton « 2 » garde son nom. `lib/labelText.ts` (`nearbyName`) | idem |

### Deux défauts trouvés en chemin

| | Défaut | Où on le voit | Correctif | Test local |
|---|---|---|---|---|
| D24 | En capture HTML, la **page suivante pouvait ne pas être copiée**, sans rien dire, quand elle se chargeait très vite après un clic. Le service notait « une page suit peut-être » après avoir relu et réécrit la dernière page copiée ; une page arrivée avant la fin de ce travail s'entendait répondre qu'elle ne devait pas être copiée. | Test instable de `e2e/html.e2e.cjs` sur la CI (« page suivante capturée après le clic »), signalé par le dev principal. | La page suivante attend la fin de l'enregistrement du clic avant de demander si elle doit être copiée. `entrypoints/background.ts` (`htmlClickWork`) | `e2e/html-clic-page-rapide.e2e.cjs` (service ralenti dans la construction de test : 1 page au lieu de 2 avant, 2 après) |
| D25 | La copie HTML (et la détection des captures d'écran) d'un **grand tableau** était très lente : pour chaque cellule, la détection des données personnelles relisait toutes les lignes du tableau pour retrouver l'en-tête de colonne. | Tableau de 2 000 lignes : 25 s ; 3 000 lignes sans en-tête : 40 s, barre bloquée sur « Capture de la page… ». | La ligne d'en-tête de chaque tableau est cherchée une seule fois par passage. 3 000 lignes : 40 s → moins d'une seconde. `lib/scan.ts` (`headRow`) | `e2e/html-grand-tableau.e2e.cjs` (moins de 10 s ; l'en-tête de colonne sert toujours : un nom d'un seul mot sous « Nom » est remplacé) |

### Deux défauts d'envoi (relevés par le dev principal, priorité du chef du 24/12)

| | Défaut | Correctif | Test local |
|---|---|---|---|
| D26 | **Coupure de réseau pendant l'envoi** : un second « Envoyer » créait une seconde démo, ou ajoutait deux fois les étapes déjà parties (identifiants tirés à chaque essai). | L'envoi est rejouable : la démo, le rang de départ et l'identifiant de chaque étape sont fixés au premier essai et gardés (`lib/sendPlan.ts`). Une ligne ou une image déjà arrivée compte comme faite ; une page HTML déjà déposée n'est pas redéposée, sauf si son contenu a changé entre deux essais. Captures d'écran (`lib/upload.ts`) et copies HTML (`lib/htmlUpload.ts`). | `e2e/envoi-reprise.e2e.cjs` (nouvelle démo, et ajout à une démo coupé entre une étape et sa bulle), `e2e/envoi-html-reprise.e2e.cjs` ; rouges avant (2 démos, étapes et images en double) |
| D27 | **Navigateur fermé avant l'envoi** : rien ne proposait de reprendre, et la capture suivante effaçait ce qui était gardé. | Le popup montre « Une capture n'a pas été envoyée », avec « Reprendre l'envoi » et « Supprimer » (confirmation). Une autre capture ne démarre pas tant que ce choix n'est pas fait : plus aucun effacement silencieux. La destination est rangée dès le démarrage : une capture jamais terminée est reprise aussi (`lib/unsent.ts`, `entrypoints/popup/nonEnvoye.ts`). | `e2e/envoi-navigateur-ferme.e2e.cjs` (le navigateur est vraiment fermé puis rouvert sur le même profil) |

Durcissements après relecture du dev principal :

- **Lire avant d'insérer.** Sur un espace à sa limite d'étapes, la base refuse une étape déjà présente pour
  la limite du plan, avant de la reconnaître comme un doublon. L'envoi lit donc les étapes déjà là, et
  n'insère que celles qui manquent ; le doublon reconnu par la base reste un second filet.
- **Une image corrigée remplace l'ancienne.** Tant que l'étape n'est pas dans la base, son image est
  redéposée à chaque essai : un flou ajouté entre deux essais est dans l'image envoyée. Pour une vidéo ou
  une page HTML, un contenu qui a changé est redéposé (la vidéo sous un nouveau nom, l'ancienne retirée).
- **La bulle a un identifiant fixe**, comme l'étape : aucun essai ne peut en créer une seconde.
- **Copies HTML** : l'identifiant de l'étape est passé à `html-ingest` (`stepId`), qui nomme le fichier avec ;
  sa réponse « étape déjà présente » vaut page finie. Un serveur plus ancien ignore ce champ : l'envoi
  utilise toujours le chemin rendu.
- **Vidéo** : même plan (démo et étape fixées, vidéo et webcam déposées une fois), `e2e/envoi-video-reprise.e2e.cjs`.

Défaut trouvé par l'essai de bout en bout du dev principal (vraie app, vraie base) : pendant un **ajout
lancé depuis l'éditeur**, toute erreur d'envoi affichait « Cette démo n'existe plus ou vous ne pouvez plus la
modifier… annulez l'ajout ». Sur une simple coupure de réseau, la personne était poussée à annuler, donc à
perdre ses captures, alors que « Envoyer » aurait repris. Ce message ne sort plus que si la base ou le stockage
refuse vraiment (droits, démo absente) ; sinon, le message habituel (`demoGone`, `lib/errorText.ts`).

La carte du popup suit `docs/ux/specs/capture-en-direct.md` §5 : « Vérifier et envoyer », ou « L'envoi s'est
arrêté à n sur m » et « Reprendre l'envoi » quand il a été coupé en cours.

Non vérifié sur une vraie base depuis l'extension : le remplacement d'une image demande le droit de modifier
un fichier du stockage (règle `captures_update`, existante d'après le dev principal). À couvrir par l'essai
de bout en bout sur les vraies images de Supabase.

### Étapes en direct pendant la capture (r013, voie A), part de l'extension

Contrat : `docs/tech/capture-en-direct.md` §4.2 (dev principal). L'app interroge l'extension par le canal
existant (origine exacte de l'app, schéma strict, aucune permission de plus) ; l'extension ne pousse rien et
**rien n'est envoyé au serveur** avant « Envoyer ».

- `fd:live` : état (`none`, `recording`, `paused`, `review`, `sending`, `stopped`, `sent` pendant 10 s), démo
  (identifiant **fixé au démarrage**), liste complète des étapes dans l'ordre, vignettes des seules étapes que
  l'app n'a pas (20 et 1 Mo au plus par réponse).
- Vignette de 320 px fabriquée à la demande, jamais au clic : **toutes** les zones repérées y sont floutées,
  même celles que la personne décochera à la vérification. `fd:live-image` rend l'étape en 1 280 px, même flou.
- Titre : celui de la page, sauf si une donnée personnelle y est reconnue (e-mail, téléphone…) : « Étape n ».
  Limite : un nom propre dans un titre de page n'est pas reconnu par ces motifs ; il n'est montré qu'à la
  personne qui capture, dans son navigateur.
- Copies HTML et Sandbox : pas d'image, l'étape porte son identifiant (fixé à la copie) et son nom.
- `fd:live-focus` : met devant l'onglet de la capture, ou celui de la vérification.
- Code : `lib/live.ts` (contrat, pur, testé), `lib/liveFlow.ts` (état lu dans le stockage, vignettes).
  Test : `e2e/capture-direct.e2e.cjs` (19 contrôles), dont « la démo et les étapes créées à l'envoi portent
  les identifiants annoncés pendant la capture ».

### Laissé tel quel, et pourquoi

| | Limite | Décision |
|---|---|---|
| L22 | Tableur dessiné : pas de cellules dans la page. | Rien à lire côté extension ; le nom faux est corrigé (D22). |
| L23 | Logiciel qui charge ses scripts à la demande (EspoCRM, plus de 1 000 fichiers) : l'enregistrement vivant ne revit pas. | Hors extension. Le lecteur ne sait rejouer que les modules importés (table des modules) ; un script classique ajouté par un chargeur n'a pas d'équivalent. Il faudrait que le lecteur serve ces scripts depuis la capture, et relever la limite du nombre de scripts. La copie fixe reste fidèle (98,6 %). |
| L24 | Démo aux données tirées au hasard. | Propre à la démo ; une vraie application relit ses données enregistrées. |
| L25 | Nom tiré de l'interface du site (« prev » est le texte alternatif de l'image du bouton). | C'est le nom que le site donne ; la personne renomme l'étape. |

### L20 : enregistrement vivant d'un Sandbox et cadres du même site

Ce que fait le code aujourd'hui (`lib/liveCapture.ts`) : l'enregistrement vivant part du document tel que le
serveur l'a envoyé, et en retire tous les cadres. À la lecture, les scripts de la page sont rejoués.

| Cas | Aujourd'hui | Ce qu'il faudrait |
|---|---|---|
| Cadre **créé vide par un script** qui y écrit son contenu (éditeur de texte) | En principe rien à faire : le script est rejoué et recrée son cadre. Non mesuré sur un vrai site à ce lot. | À mesurer avant de conclure. |
| Cadre **écrit dans la page** avec une adresse du même site (démo jQuery UI) | Retiré : place vide. | L'extension pourrait y mettre la copie fixe du cadre (sans script), qu'elle sait déjà faire depuis le lot 17. Mais la réception (`html-ingest`) et le lecteur doivent accepter un cadre dans l'enregistrement vivant : décision de sécurité (D16), hors extension. |
| Cadre **créé par un script avec une adresse** (ECharts) | Vide : la demande vers le site est coupée à la lecture. | Le lecteur devrait servir le document du cadre depuis la capture. Hors extension. |

Les 55,9 % de l'agenda en vivant ne viennent pas des cadres : la démo tire ses rendez-vous au hasard (L24)
et la position de défilement n'est pas reposée dans l'enregistrement vivant (la correction L21 ne vaut que
pour la copie fixe ; la reposer en vivant est aussi du ressort du lecteur).

Conclusion : aucun gain possible côté extension seule sans toucher à l'isolement du lecteur. Le seul pas
utile (copie fixe du cadre écrit dans la page) attend une décision commune.

### D28 : ajout à une démo supprimée entre-temps

Mesuré par le dev sur une base locale : une étape ajoutée à une démo **dans la corbeille** est acceptée sans
erreur (la personne croit son ajout réussi), et pour une démo **effacée** la base répond `P0001 … introuvable`,
que l'extension ne reconnaissait pas (« L'envoi a échoué. Réessayez. » en boucle). Le stockage, lui, accepte les
images dans les deux cas.

Correctif : avant tout dépôt, l'extension lit la démo visée (`lib/demoAlive.ts`). Absente ou en corbeille : « Cette démo n’existe plus, ou vous ne pouvez plus la modifier. Rien n’a été envoyé : vos captures restent dans ce navigateur. », et rien
ne part. Les codes d'erreur restent un second filet (`demoGone` reconnaît aussi `P0001 … introuvable` et
`DEMO_NOT_FOUND`). Captures d'écran et copie HTML ; la vidéo crée toujours une nouvelle démo, elle n'est pas
concernée. Test : `e2e/ajout-demo-disparue.e2e.cjs` (9 contrôles, rouge avant).

### L23 : scripts chargés à la demande (côté extension)

Contrat du dev : `docs/tech/vivant-scripts-et-cadres.md` §3.1 et §5. L'enregistrement vivant gagne
`chunks: [{ url, code }]` : les scripts classiques absents du document source (ajoutés par un chargeur, ou lus par
fetch ou XHR puis évalués). Ni les scripts du document, ni les modules ES, ni le JSONP (des données, pas du code).
Bornes tenues avant l'envoi : 2 000 scripts, 3 Mo chacun, 15 Mo en tout avec `scripts` et `modules` ; le reste est
compté dans `missing`.

- Relevé : `lib/liveChunks.ts` (liste du navigateur, balises encore dans la page, JavaScript lu par fetch ou XHR).
- La liste du navigateur ne garde que 250 entrées par défaut : elle est agrandie dès le début du chargement de
  chaque page d'une capture HTML (mesuré : 248 scripts sur 300 sans cela, 300 avec).
- **Réglage éteint dans le paquet** tant que le lecteur et la réception ne sont pas en ligne (`WXT_LIVE_CHUNKS=1`
  au build pour l'allumer). Éteint, l'enregistrement est exactement celui d'avant, sans champ `chunks`.
- Test : `e2e/html-scripts-demande.e2e.cjs` (6 contrôles, rouge avant). La mesure sur EspoCRM reste à faire avec
  le dev, une fois le lecteur en ligne.

### L20 : cadres du même site (côté extension)

Contrat du dev : `docs/tech/vivant-scripts-et-cadres.md` §3.2 et §5. L'enregistrement vivant gagne
`frames: [{ id, url?, el?, live?, fixed? }]`, 10 au plus, un seul niveau (`lib/liveFrames.ts`).

| Cadre | Ce qui part |
|---|---|
| Écrit dans la page, adresse de la même origine | Reste à sa place sous `<iframe data-fd-frame="f1">` (attributs id, name, title, class, style, width, height seulement). `url`, `live` (collectLive appliqué au cadre) et `fixed` en repli. |
| Créé par un script, avec une adresse de la même origine | `url`, `live`, `fixed`, sans marque dans la page. |
| Créé vide puis rempli par un script (éditeur de texte) | `el` (attribut `id` de l'élément) et `fixed` seule, sans script. Sans attribut `id`, il n'est pas gardé. |
| Autre site (protocole, hôte ou port différent) | Rien. |

- `fixed` : document complet tiré du bloc que la copie fixe de la page fait déjà du cadre (lot 17), donc avec le
  même nettoyage et le même remplacement des données personnelles. Une donnée que l'auteur choisit de « Garder » y est
  rétablie comme dans la page.
- `live` : même remplacement des données personnelles que la page (document, scripts écrits, réponses).
- Les octets des cadres comptent dans les totaux de la page (15 Mo de scripts, 10 Mo de réponses, 30 Mo en tout) :
  un cadre qui ferait dépasser garde sa copie fixe seule.
- Un cadre rempli par `document.write` prend l'adresse de la page : il est reconnu à l'absence d'adresse écrite
  dans son attribut `src`, pas à l'adresse de son document.
- **Réglage éteint dans le paquet** (`WXT_LIVE_FRAMES=1` au build pour l'allumer). Éteint, aucun champ `frames`
  et aucun cadre dans le document, comme avant.
- Test : `e2e/html-cadres.e2e.cjs` (9 contrôles, rouge avant), `lib/liveFrames.test.ts`.

### Mesure EspoCRM en vivant, avec les scripts à la demande (24 décembre)

Démo publique d'EspoCRM, capture Sandbox de cinq écrans (accueil, sociétés, fiche, opportunités, agenda), réglage
`chunks` allumé (`VIVANT_PLUS=chunks` sur `e2e/banc/vrais-sites.cjs`), puis relecture avec le lecteur de `main`
(`buildLiveHost`, commit 83e5ceab), sans rien envoyer.

| Mesure | Résultat |
|---|---|
| Ressources chargées par la vraie page | 48, dont 17 fichiers de script : très loin des 250 entrées du navigateur |
| Scripts du document | 7, soit 3,12 Mo |
| Scripts à la demande gardés (`chunks`) | 10 à 13 selon l'écran, soit 2,2 à 2,75 Mo |
| Total de scripts par écran | 5,3 à 5,9 Mo, pour un plafond de 15 Mo |
| Rechargement de la page après le début de la capture | Aucun écart (11 scripts à la demande avec ou sans) |

**Un menu répond-il ? Non, et les scripts à la demande n'y sont pour rien.** Deux causes, hors de l'extension :

1. **Le lecteur et la réception retirent tout `<script>` sans marque, y compris les blocs de données**
   (`<script type="application/json">`), que l'extension laisse en place parce qu'ils ne s'exécutent pas. EspoCRM y
   range la configuration de son chargeur (`data-name="loader-params"`). Sans elle, la page rejouée réclame 30
   fichiers qui n'existent pas (`client/lib/transpiled/src/…`) et ne démarre pas. Essai, sur une copie de travail hors
   dépôt : en laissant passer ces blocs de données dans `buildLiveSrcdoc`, les demandes tombent de 30 à 3 et
   l'application démarre.
2. **Elle démarre alors sur son écran de connexion**, puis affiche « Not found » : elle lit sa session dans le
   stockage du navigateur (cookie ou localStorage), que l'enregistrement ne porte pas (voulu : ce sont des jetons).
   Elle demande l'écran de connexion et un gabarit, jamais chargés pendant la capture.

Suite proposée au dev et au chef : (1) garder les blocs de données JSON à la lecture et à la réception, avec le même
remplacement des données personnelles que le document ; (2) décider si l'on porte un état de stockage choisi, sans
jeton, ou si ces applications restent en copie fixe.

Décision du chef (24 décembre) : les blocs de données JSON seront gardés par le lecteur et la réception ; aucun état
de stockage n'est porté, les applications qui exigent une session restent en copie fixe. Côté extension, vérifié par
test (`lib/liveCapture.test.ts`) et corrigé :

- un bloc de données reste à sa place avec ses attributs ; un bloc qui a une adresse (`src`) est retiré ;
- une donnée personnelle écrite sous forme échappée dans un bloc (`\u00e9`, `\/`) n'était pas remplacée : le bloc
  est maintenant lu comme du JSON, chaque valeur traitée comme le texte du document, puis réécrit sans `<` ;
- les valeurs ne sont pas jugées d'après le nom de leur clé (comme le sont les réponses) : sur EspoCRM, la clé
  « intl-tel-input » faisait remplacer une valeur de configuration. Contrôlé sur la démo : la configuration du
  chargeur ressort identique sur les cinq écrans.

### 0.4.5 : cadres écrits vers une vidéo ou une carte admise

Décision du chef (24 décembre), contrat du dev : un `<iframe>` écrit dans le document source vers une vidéo ou une
carte admise reste à sa place dans l'enregistrement vivant. La liste des services et la décision sont celles de
`packages/core` (`embedFrame`), importées sans copie : le lecteur et la réception appliquent la même.

- Ce qui reste du cadre : son adresse **canonique** (rendue par `embedFrame` : ni paramètre de suivi, ni lecture
  automatique) et les attributs id, title, class, style, width et height. Rien d'autre (ni `allow`, ni `sandbox`,
  ni `srcdoc`, ni `name`).
- Une vidéo dont l'identifiant est illisible est gardée, adresse arrêtée à `/embed/` : le lecteur montre « Vidéo non
  disponible dans la démo ».
- Tout autre cadre d'un autre site est retiré, comme avant. Les cadres du même site suivent L20.
- Un seul niveau : un cadre admis écrit dans un cadre du même site n'est pas gardé.
- `lib/liveFrames.ts` (`keepEmbeds`), appelé par `collectLive`. **Réglage éteint dans le paquet**
  (`WXT_LIVE_EMBEDS=1` au build pour l'allumer). Éteint, aucun cadre, comme avant.
- Tests : `lib/liveCapture.test.ts` (vidéo, carte, http refusé, identifiant illisible, fausse marque) et
  `e2e/html-cadres-admis.e2e.cjs` (5 contrôles, rouge avant ; les sites de vidéo et de carte y sont joués par le
  test, aucune requête ne sort).

### Banc du 25 décembre : cadres admis sur cinq vrais sites, réglage allumé en local

But : savoir si `WXT_LIVE_EMBEDS` peut être allumé dans le prochain paquet. Banc
`apps/extension/e2e/banc/cadres-admis-vrais-sites.cjs` (hors CI) : cinq pages publiques de documentation dont le
code source contient une vidéo ou une carte intégrée, capturées en Sandbox, envoyées au faux serveur, puis rejouées
avec le lecteur de `main` (`buildLiveHost`). Aucune connexion, rien de payant ; les images sont restées hors du dépôt.

| Site | Cadres écrits dans la page | Gardés | Retirés à tort | Enregistrement (document + scripts) | À la relecture |
|---|---|---|---|---|---|
| Bootstrap (aide « Ratios ») | 1 vidéo YouTube | 1 | 0 | 0,65 Mo | Encart « Vidéo YouTube · Lire la vidéo », à la taille du cadre (728 × 410) |
| Tailwind (aide « aspect-ratio ») | 1 vidéo YouTube | 1 | 0 | 4,2 Mo | Encart, 488 × 275 |
| Foundation (aide « Responsive embed ») | 3 vidéos YouTube | 3 | 0 | 2,6 Mo | Trois encarts, aux tailles d'origine |
| UIkit (aide « Cover ») | 1 vidéo YouTube (fond d'écran) | 1 | 0 | 1,4 Mo | Encart, étiré à 1 920 × 1 080 comme la vidéo de fond |
| MDBootstrap (aide « Google maps ») | 4 cartes Google Maps | 4 | 0 | 5,9 Mo | Les quatre cartes s'affichent et répondent |

Constats :

- **Dix cadres admis sur dix sont gardés**, avec leur adresse canonique (les paramètres `rel`, `enablejsapi`,
  `origin`, `autoplay` et les identifiants de suivi disparaissent). **Aucun retiré à tort, aucun gardé à tort.**
- **Taille : sans effet mesurable.** Un cadre gardé pèse une balise, environ 150 octets.
- **Rendu des vidéos** : le lecteur ne charge pas la vidéo dans la page rejouée ; il pose son encart à la place et
  ouvre la vidéo par-dessus au clic. Le navigateur note un refus de sa règle de sécurité : c'est ce garde-fou, voulu.
- **Rendu des cartes** : la vraie carte se charge depuis Google à la lecture, comme sur le site.
- Sans le réglage, ces dix cadres laissent un trou dans la page rejouée.

Limites vues, à connaître avant d'allumer :

1. **Vidéo utilisée comme fond d'écran** (UIkit) : l'encart « Lire la vidéo » remplaçait un décor et occupait tout
   le bandeau (VV-02). **Corrigé le 25 décembre**, voir « Vidéos de fond » plus bas.
2. **Lecteur créé par un script** (une vidéo de Foundation, posée par l'API de YouTube) : il n'est pas écrit dans
   la page, donc pas gardé par ce lot. **Il revient quand même à la lecture** : le script de la page le recrée, et le
   lecteur lui pose le même encart « Lire la vidéo » (quatre cadres rejoués, 769 × 433 pour celui-ci). Mais le
   script de l'API n'est enregistré que si le réglage des scripts à la demande (L23) est allumé : alors aucune
   demande ne sort. Réglage éteint, la relecture va chercher ce script chez YouTube (2 demandes vers
   `www.youtube.com`). Correction du 25 décembre : la première version de cette note disait que la vidéo ne revenait
   pas. C'était une erreur du banc, qui ne comptait que les cadres portant un attribut `src` écrit ; ce cadre-là n'en
   a pas, le lecteur rend son adresse à la lecture seulement.
3. **Ancienne forme d'intégration de Google Maps** (`maps.google.com/maps?q=…&output=embed`, vue sur une autre page
   de MDBootstrap) : ajoutée depuis à la liste commune par le dev (`packages/core`), donc gardée.
4. **OpenStreetMap** : aucune des pages publiques sondées n'en avait dans son code source. Ce service n'est couvert
   que par les tests (`lib/liveCapture.test.ts`, `e2e/html-cadres-admis.e2e.cjs`).
5. Cadres non admis (publicité, contrôle anti-robot) : bien retirés.

Avis : **le réglage peut être allumé dans le prochain paquet.** Aucun défaut de l'extension sur ces cinq sites ; les
points 1 à 3 relèvent du lecteur, de l'interface ou de la liste commune.

### Vidéos de fond (vivant-video §9, VV-02), 25 décembre

Une vidéo qui sert de décor ne doit pas devenir un grand encart « Lire la vidéo ». La décision est dans la liste
commune (`packages/core` : `embedOfTag`, `isBackdrop`) ; l'extension ne fait que lui donner ce qu'elle voit.

- **Sur la page affichée** (`backdropFrames`, `lib/liveFrames.ts`) : pour chaque vidéo admise, `isBackdrop` dit si
  elle ne reçoit pas les clics, ou si son conteneur la coupe des deux côtés. La page du client n'est jamais modifiée.
- **Enregistrement vivant** (`keepEmbeds`) : tous les attributs de la balise sont passés à `embedOfTag` ; une vidéo
  vue en fond lui est signalée par `tabindex="-1"`. Le cadre gardé reçoit l'adresse « de fond » rendue, et toujours
  les seuls attributs sûrs (ni `tabindex`, ni marque).
- **Copie fixe** (`markBackdrops`, appelée par `lib/htmlCapture.ts` avant le nettoyage) : `tabindex="-1"` sur la
  copie du cadre ; le nettoyage commun en fait la marque de fond.

Tests : `lib/liveFrames.test.ts` (5 cas), `e2e/html-cadres-admis.e2e.cjs` (8 contrôles, dont 3 nouveaux).

Banc relancé (`SITES=uikit,foundation`) :

| Site | Cadre | Taille | Boutons | Ce qu'on voit |
| --- | --- | --- | --- | --- |
| UIkit | vidéo de fond, adresse « de fond » | 1 920 × 1 080 | 0 | Aucun encart, aucun texte |
| Foundation | 3 vidéos écrites | 769 × 577, 433, 243 | 1 chacune | « Vidéo YouTube · Lire la vidéo », inchangé |

### Banc du 25 décembre : cinq tableaux de bord et applications de gestion (HTML et Sandbox)

Demande du chef : cinq sites riches jamais passés au banc. Scénarios : `e2e/banc/vrais-sites-lot24.cjs`. Aucune image
dans le dépôt ; le seul compte utilisé est celui que la démo d'OrangeHRM publie sur sa page de connexion, lu dans la
page au moment du banc. Extension 0.4.6, lecteur de `main` (b86caece), réglages L23 et L20 éteints comme dans le paquet.

| Site | Ce que c'est | Gestes |
| --- | --- | --- |
| Grafana Play | Supervision : panneaux, menu repliable, cadres | Menu « Dashboards », dossier d'exemples |
| Plausible (démo publique) | Mesure d'audience : courbe, onglets, filtres dans l'adresse | Onglet, filtre « Google », onglet « Countries » |
| Sakai (PrimeVue) | Administration Vue : tableau paginé, graphiques sur canevas, fenêtre | Table, ligne, Chart, Crud, « New » |
| Ant Design Pro | Administration React : 17 canevas, onglets, sous-menus | Onglet du graphique, deux pages du menu |
| OrangeHRM (démo) | Ressources humaines : connexion, liste, fiche | Connexion, PIM, première fiche, Leave |

Résultat, identique en HTML et en Sandbox :

| Site | Pages | Envoi | Copie fixe (ressemblance) | Demandes sorties, copie fixe | Page vivante |
| --- | --- | --- | --- | --- | --- |
| Grafana Play | 2 à 3 | oui | 99,9 % | 0 | « Error loading Grafana » |
| Plausible | 3 | oui | 100 % | 0 | Écran d'erreur du site |
| Sakai | 5 | oui | 99,6 % | 0 | Toujours le tableau de bord, quelle que soit la page |
| Ant Design Pro | 4 | oui | 99,9 % | 0 | Reste sur l'écran de chargement du site |
| OrangeHRM | 5 | oui | 99,8 % | 0 | Fidèle (fiche, liste, congés) |

**La copie fixe est fidèle sur les cinq sites** : menus, tableaux, graphiques sur canevas (carte en nid d'abeilles
d'Ant Design Pro, camemberts de Sakai), fenêtre « Product Details » ouverte, thème sombre de Grafana. Les 10 envois
ont réussi, sans erreur dans l'app à l'ouverture.

#### Défaut de l'extension trouvé et corrigé : copie prise pendant le chargement

Sur OrangeHRM, la liste des salariés et la fiche étaient copiées avec l'indicateur d'attente, vides. Cause : la copie
attendait seulement que le DOM ne bouge plus pendant 0,5 s ; un indicateur animé en CSS ne change rien au DOM pendant
que la page attend sa réponse. La page vivante, elle, montrait la fiche : la démo avait deux versions différentes.

Correctif (`lib/liveRecorder.ts`, `lib/liveCapture.ts`, `entrypoints/htmlbar.content.ts`) : l'enregistreur de la page
compte les demandes en cours (`fetch` et `XMLHttpRequest`) et ne transmet que ce nombre. La copie attend que la page
soit calme **et** qu'aucune demande ne soit en cours, toujours 5 s au plus. Cela vaut après un clic et à l'arrivée sur
une page chargée en entier. Une demande qui dure (fil de messages, attente longue) cesse de compter après 3 s : elle
ne bloque rien. Test : `e2e/html-attente-donnees.e2e.cjs` (6 contrôles, rouge avant). Revérifié sur OrangeHRM : liste
(26 fiches), fiche et congés sont copiés chargés.

Limite : une demande partie avant l'installation de l'enregistreur (tout début du chargement) n'est pas comptée.

Suite, même jour (signalé par le dev sur OrangeHRM, Sandbox) : trois copies sur six étaient vides, prises avant le
démarrage de l'application (corps réduit au gabarit brut, 4 à 19 Ko). Cause : le gros fichier de code d'une
application peut être demandé après le chargement de la page ; ce n'est ni un `fetch` ni un `XMLHttpRequest`, donc il
n'était pas compté. La copie attend maintenant aussi les fichiers de code en route (`lib/pendingScripts.ts`), 5 s
au plus ; un fichier bloqué ou perdu ne la retient jamais plus longtemps. Contrôle ajouté au même test (7 contrôles).
Rejoué sur OrangeHRM : 5 pages, 5 copies complètes (1,6 à 1,9 Mo).

Troisième suite, même jour (signalé par le dev) : avec cette attente plus longue, le tableau de bord d'OrangeHRM
manquait au parcours, et le clic « PIM » se rattachait à la page de connexion, où ce menu n'existe pas. Cause : un
clic fait avant la fin de l'attente se rattachait à la dernière page copiée, quelle que soit son adresse, et la page
quittée n'était jamais copiée. Corrections :

- la barre dit « Capture de la page… Attendez la fin avant de cliquer » **dès l'arrivée** sur la page, et plus
  seulement quand la copie commence ;
- un clic de la personne fait avant la copie la déclenche tout de suite (seulement un vrai clic : OrangeHRM émet
  lui-même des clics à son démarrage, et la copie partait alors vide) ;
- un clic ne se rattache **jamais** à une page d'une autre adresse : il attend la copie de sa page, qui le porte ;
- une page encore vide (aucun texte, presque aucun élément affiché) retient la copie, 5 s au plus : la copie
  attend que l'application ait affiché quelque chose (`pageEmpty`, `lib/pendingScripts.ts`).

Test : `e2e/html-attente-donnees.e2e.cjs`, 9 contrôles. Rejoué deux fois de suite sur OrangeHRM en Sandbox : 6 pages
(connexion ×2, tableau de bord, liste, fiche, congés), toutes pleines (1,6 à 2,0 Mo), le tableau de bord porte le
clic « PIM ». Le banc attend désormais, comme une personne qui suit la consigne, que la barre ait fini avant le
geste suivant.

Limite : si la personne clique sur un lien qui quitte la page avant la fin de la copie, sur un site réel la copie
n'a pas toujours le temps de finir ; la page manque alors au parcours, mais le clic n'est plus rattaché à une
mauvaise page.

Décision du chef : on ne retient pas le clic et on ne le rejoue pas (on ne modifie pas le site capturé). En
contrepartie, l'auteur le sait (textes UX : `docs/ux/specs/extension-page-non-copiee.md`) :

- le service suit les documents de l'onglet capturé ; quand une page attendue est remplacée sans avoir été copiée,
  la page suivante est copiée dans tous les cas et garde l'adresse courte de la page manquante (domaine et chemin,
  sans paramètres, 48 caractères au plus) ;
- la barre affiche à cette page une carte d'alerte, « La page précédente n'a pas été copiée », avec cette adresse,
  jusqu'à « Compris » ;
- l'écran de vérification le dit dans le bilan (« 1 page n'a pas été copiée ») et sur l'étape qui suit le manque
  (« Une page manque juste avant », avec l'explication et l'adresse). Rien n'est bloqué.

Test : `e2e/html-attente-donnees.e2e.cjs`, 13 contrôles.

Faux positif corrigé au passage : sur la page de connexion d'OrangeHRM, « Forgot your password? » était flouté. Le
bloc qui le précède ne contient que le bouton « Login », lu comme un libellé d'identifiant. Un bloc fait seulement
de commandes n'est plus un libellé (`lib/scan.ts`).

#### Écarts qui ne relèvent pas de l'extension (page vivante, côté lecteur)

1. **Grafana** : au démarrage, l'application lit `/bootdata`. L'enregistrement contient bien cette réponse (386 Ko),
   sous l'adresse `/bootdata`. À la relecture, l'application la redemande avec les réglages de l'adresse
   (`/bootdata?from=now-6h&to=now&timezone=utc`) : l'adresse ne correspond plus, la demande sort, l'application
   affiche son erreur. S'y ajoute une erreur « Illegal invocation » dans son code. Piste pour le lecteur : retrouver
   une réponse par son chemin quand les réglages diffèrent.
2. **Plausible** : les chiffres sont lus par des demandes d'écriture (`POST …/query`). Par conception, l'extension
   n'enregistre que les lectures (`GET`), jamais le corps d'une écriture : 3 réponses gardées seulement, et
   l'application plante sans ses chiffres. Limite de conception, à connaître pour les sites qui lisent en `POST`
   (requêtes de tableau de bord, GraphQL). La changer demanderait une décision du chef (sécurité).
3. **Sakai** : chaque page vivante montre le tableau de bord, pas la page copiée, et 145 demandes sortent (morceaux
   de code chargés à la demande, réglage L23 éteint). Deux conséquences vues : les pages ne correspondent pas à
   l'étape, et les noms affichés viennent du vrai site à la relecture, sans remplacement.
4. **Ant Design Pro** : l'écran de chargement du site ne part jamais, sans erreur et sans demande sortie, même avec
   les scripts à la demande allumés (10 morceaux gardés, 2 Mo). Cause non trouvée.

Tant que la page vivante d'un site échoue ainsi, le visiteur voit l'erreur du site à la place de la copie fixe, qui
est bonne. À arbitrer par le chef avec le dev : garder la copie fixe quand la page vivante affiche une erreur ou ne
démarre pas.

#### Autres constats, laissés tels quels

- **Noms de produits floutés** (Sakai) : dans un tableau dont la colonne s'appelle « Name », les noms de produits
  (« Bamboo Watch ») sont pris pour des noms de personnes : 503 « données personnelles » annoncées. L'écran de
  vérification permet de les garder. Par prudence, je n'ai pas assoupli la détection : à arbitrer.
- **Page de connexion d'OrangeHRM** : la copie fixe floute la ligne « Username : … » publiée par la démo ; la page
  vivante l'affiche, car ce texte vient du code du site, que l'enregistrement ne réécrit pas.
- **Poids** : 6 à 7 Mo par page sur Sakai et 3,7 à 5,9 Mo sur Grafana, contre 0,4 Mo sur Plausible. Cause non
  cherchée.
- **Nom d'étape** : un clic sur une ligne de liste sans texte propre donne « Cliquez ici » et une page nommée
  « OrangeHRM (2) ».
- **Position dans la page** : sur Plausible, la troisième page a été copiée alors que le site était descendu vers
  le bas ; la relecture du banc la montre en haut. Non vérifié dans le lecteur réel.
- **Geste du banc** : le sélecteur de période de Grafana n'a pas été trouvé (bouton absent de l'accueil). C'est le
  scénario, pas l'extension.

### Banc du 25 décembre (soir) : tableau de bord, boutique, documentation (captures d'écran et HTML)

Trois sites publics jamais essayés, riches et de familles différentes, sans compte ni saisie : un tableau de bord
d'administration React (shadcn-admin), une boutique de démonstration (Saleor) et un site de documentation
(Docusaurus). Cinq gestes par site, en captures d'écran puis en copie HTML. Sites et gestes :
`apps/extension/e2e/banc/vrais-sites-lot26.cjs`. Aucune image n'est dans le dépôt ; ce qui suit vient du rapport
du banc et des images regardées dans la session.

**Défaut trouvé, grave, corrigé (0.4.8).** En captures d'écran, sur les trois sites, le clic sur un lien de menu
qui change l'adresse sans recharger la page ne donnait pas d'étape : menu « Tasks » du tableau de bord, fiche
produit de la boutique, menu « Installation » de la documentation. 3 clics de navigation sur 3 perdus.

- Cause : une régression de la 0.4.7 (construite, jamais transmise). Sur une page plus haute que la fenêtre, l'extension prend deux images :
  celle de la fenêtre pendant l'appui, puis celle de la page entière 250 ms après. La vérification ajoutée en 0.4.7
  (« l'onglet affiche-t-il encore la page du clic ? ») entourait les deux. L'adresse changeait pendant la
  seconde, et toute l'étape était abandonnée, avec la carte « La page a changé avant l'image », à tort.
- Les tests de la 0.4.7 ne l'ont pas vu : leurs pages tenaient dans la fenêtre, donc sans seconde image.
- Correctif : la vérification ne porte que sur l'image de la fenêtre. L'image de la page entière peut manquer,
  jamais l'étape (`lib/clickCapture.ts`, `shootView` et `shootFull` dans `lib/trackedTabs.ts`).
- Test : `e2e/clic-navigation.e2e.cjs`, cas 7 (page longue, deux liens de menu), rouge avant, vert après.
- Banc rejoué après le correctif : les trois clics sont capturés, chaque image montre la vue de départ.

**Tableau site × mode, après le correctif.** « Gestes pris » : gestes qui ont donné une étape (captures
d'écran) ou une page (HTML), sur les gestes que le banc a réussi à faire.

| Site                          | Captures d'écran                                   | Copie HTML                                                                             |
| ----------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Tableau de bord (shadcn)      | 3 gestes pris sur 3 faits ; envoi après vérification (3 zones à flouter) | 3 pages ; copie fixe fidèle à 99,3 % ; 10 données remplacées ; page vivante **vide** à la relecture |
| Boutique (Saleor)             | 2 pris sur 2 faits ; envoi après vérification (1 zone) | 3 pages ; copie fixe fidèle à 100 % ; scripts gardés pour 2 pages sur 3 ; page vivante fidèle à 100 % |
| Documentation (Docusaurus)    | 4 pris sur 4 faits ; aucune donnée, envoi automatique | 5 pages ; copie fixe fidèle à 100 % ; scripts gardés pour 3 pages sur 5 ; page vivante fidèle à 100 % |

**Ce qui marche.**

- Barre affichée sur les trois sites, dans les deux modes ; aucun message d'erreur ; tous les envois aboutissent.
- Copies fixes : rendu identique au site (mise en page, images, graphiques SVG, bloc de code, menu latéral).
- Copie HTML : un onglet ou un menu qui ne change pas d'écran n'ajoute pas de page (tri d'une colonne, catégorie
  dépliée), un changement d'écran en ajoute une. Conforme à la règle « un nouvel écran = une étape ».
- Documentation : l'essai de la pause passe (rien n'est capturé en pause, la capture reprend).

**Ce qui casse ou gêne.**

- **Page vivante vide sur le tableau de bord.** À la relecture, la version vivante de shadcn-admin n'affiche
  rien : le site charge ses écrans par des fichiers de code demandés au moment du besoin, et le navigateur les
  refuse depuis la démo (77 demandes sorties, erreurs de partage entre origines). C'est la limite connue des
  scripts chargés à la demande (réglage L23, éteint dans le paquet). Le lecteur doit alors montrer la copie fixe
  (règle de repli, `docs/ux/specs/vivant-repli.md`) ; ce banc ne joue pas le vrai lecteur, il ne le vérifie pas.
- **Demandes vers le vrai site à la relecture vivante** : 48 pour la boutique, 234 pour la documentation (fichiers
  de code du site). Les pages s'affichent bien, mais la démo dépend alors du site d'origine. Déjà relevé au
  banc du 25 décembre (matin) ; rien de nouveau, rien de corrigé ici.
- **Scripts gardés pour une partie des pages** (2 sur 3, 3 sur 5) : une donnée remplacée reste lisible dans le
  code de la page, donc cette page s'affiche en copie fixe. C'est la règle de sécurité voulue. Sur la
  documentation, 4 « données personnelles » sont repérées sur des pages qui n'en ont pas : de fausses détections
  (voir plus bas).
- **Captures d'écran, image prise pendant une animation** : sur le tableau de bord, l'image du clic sur l'onglet
  montre un graphique encore vide (il se dessine à l'ouverture), et celle du menu de tri montre le menu à
  moitié ouvert. L'image est prise à l'appui, par construction : pas un défaut de l'extension, mais l'auteur
  doit laisser la page finir de s'animer avant de cliquer.

**Second passage, gestes du banc corrigés (0.4.8).** Le premier passage n'avait pas pu faire six gestes sur
quinze (élément introuvable par le script, ou recouvert par un menu resté ouvert). Après correction des gestes,
treize sur quinze sont faits, dans les deux modes :

- Tableau de bord, captures d'écran : 5 étapes sur 5 gestes (onglet, « Tasks », menu de tri, « Users », « Add
  User »). L'image de « Add User » porte 32 zones à flouter (adresses e-mail et téléphones du tableau des
  utilisateurs). Copie HTML : 5 pages, 53 données remplacées, copie fixe fidèle à 99,3 %.
- Boutique, captures d'écran : 4 étapes sur 4 gestes faits (fiche produit, taille, « Add to bag », panier). Copie
  HTML : 4 pages ; « Add to bag » n'ajoute pas de page (même écran), l'ouverture du panier en ajoute une.
- Documentation : comme au premier passage (4 étapes, 5 pages).
- Aucun clic perdu : chaque geste fait a donné une étape en captures d'écran.
- Deux gestes restent non faits par le script : la catégorie « Sneakers » de la boutique (le panier ouvert la
  recouvre) et « Configuration » de la documentation en captures d'écran (fait en HTML). Ce sont des limites du
  script.

Je n'ai pas regardé les images de ce second passage (panier, fenêtre « Add User ») : seuls les chiffres du
rapport sont lus. Pas de mode Sandbox ni vidéo, pas de vrai lecteur.

**Fausses détections sur la documentation.** Deux examinées, de type « Nom » : « Any JSX » (dans « Any
JSX/TSX/MDX file… ») et « Using ESM » (titre d'encadré « Using ESM-only packages »). Cause : le motif « mot à
majuscule suivi d'un mot tout en capitales » de `packages/core/src/pii.ts`, dont la liste de sigles ne contient
ni JSX ni ESM. Ce fichier est hors du périmètre de l'extension : signalé au chef, non corrigé ici.

**Passage sur la 0.4.11 (26 décembre).** Mêmes trois sites publics, mêmes gestes, captures d'écran et copie HTML,
sans aucun compte. Construction de tests de la 0.4.11, qui embarque la détection des noms corrigée dans
l'application. Seuls les chiffres du rapport sont lus, les images de ce passage ne sont pas regardées.

| Site            | Captures d'écran           | Copie HTML                                                           |
| --------------- | -------------------------- | -------------------------------------------------------------------- |
| Tableau de bord | 5 étapes sur 5 gestes      | 5 pages, 53 données remplacées, copie fixe fidèle à 99,3 %           |
| Boutique        | 4 étapes sur 4 gestes faits | 4 pages, scripts gardés pour 2 pages sur 4, copie fixe fidèle à 100 % |
| Documentation   | 4 étapes sur 4 gestes faits | 5 pages, toutes vivantes, copie fixe fidèle à 100 %                  |

- Aucun écart avec le passage précédent sur ce qui était juste : aucun clic perdu, tous les envois aboutissent, aucun
  message d'erreur, aucune erreur dans les pages.
- Un écart voulu : sur la documentation, **0 donnée personnelle** repérée, contre 4 fausses détections (« Any JSX »,
  « Using ESM »…) au passage précédent. Sans donnée repérée, l'envoi des captures d'écran part seul, comme prévu.
- Deux chiffres ont bougé sans que j'en aie cherché la cause : sur la documentation, les 5 pages sont maintenant
  vivantes (3 sur 5 avant) ; à la relecture des pages vivantes, moins de requêtes sortent vers le site d'origine
  (tableau de bord : 10 contre 145 ; documentation : 64 contre 233 ; boutique : 48, inchangé). La fidélité de la
  copie vivante du tableau de bord reste à 84,9 % (84,1 % avant).
- Ces requêtes venaient du banc, pas du lecteur : il rejouait la page vivante sans sa coque. Le lecteur et le
  contrôle de l'éditeur passent par `buildLiveHost`, qui porte la règle arrêtant ce que le code du site demande à
  son site en tournant (scripts chargés à la demande, images posées après coup). Le banc fait maintenant comme
  eux, et compte à part les demandes arrêtées par cette règle. Refait sur les trois sites : **aucune requête ne
  sort** (tableau de bord : 10 demandes arrêtées ; boutique : 72 ; documentation : 40). Fidélité de la page vivante
  rejouée ainsi : 86,6 %, 100 % et 99,5 %. L'option `SORTIES=fichier.json` du banc garde le détail (adresse, type,
  initiateur, arrêtée ou non).
- Tableau de bord, page vivante à 86,6 % : ce chiffre trompe, la page vivante rejouée est **blanche** (le fond
  blanc ressemble à la page). Dans le lecteur, une page vivante vide est remplacée par la copie fixe (99,3 %) : le
  visiteur voit donc la bonne page, mais figée. Cause : le site charge ses pages par des imports à la demande
  écrits entre accents graves (`` import(`./route.js`) ``), que ni la capture de l'extension ni le lecteur ne
  reconnaissent (ils n'acceptent que les guillemets). La capture n'embarque que 13 modules sur 80.
- Essai fait, non livré : en reconnaissant ces imports à la capture, les 80 modules sont embarqués (2 Mo, aucun
  manquant). Mais le lecteur ne sait pas encore les relier : l'application affiche alors sa propre page d'erreur
  (« 500 »), ce qui est pire qu'une page blanche remplacée par la copie fixe. La correction de la capture attend
  donc celle du lecteur (diagnostic transmis au dev principal). Sur ce site, de toute façon, les modules contiennent
  les données d'exemple (noms, adresses) : la règle existante garde la copie fixe tant qu'elles sont remplacées.
- À retenir pour les passages d'avant : leurs chiffres de pages vivantes étaient plus favorables que le lecteur
  quand un site laissait charger ses fichiers ; ceux-ci sont ceux d'un visiteur.
- Les deux gestes que le script ne sait pas faire restent non faits (« Sneakers », « Configuration » en captures
  d'écran) : limites du script, pas de l'extension.
- Non joué sur de vrais sites : la vidéo, et les pannes du passage « tout va mal » (elles se jouent contre le faux
  serveur).

**Suite du 26 décembre : gestes aboutis, vidéo au banc.** Aucun code de l'extension ne change (toujours 0.4.11).

- Les deux gestes que le script ne savait pas faire aboutissent :
  - boutique, « Sneakers » : le panier s'ouvre dans un volet qui recouvre le menu ; le script le referme d'abord
    (Échap), comme une personne ;
  - documentation, « Configuration » : déplier « Guides » replie la catégorie où se trouve ce lien dans le menu ;
    le script suit le lien « Next » de bas de page, qui mène à la même page.
- Rejoué sur ces deux sites : 5 étapes sur 5 gestes en captures d'écran, sur chacun ; aucun clic perdu, envois
  aboutis. Copie HTML : 5 pages sur chacun, copie fixe fidèle à 100 %, page vivante à 100 % (boutique) et 99,5 %
  (documentation), aucune requête vers le site d'origine.
- Vidéo sur le tableau de bord (faux flux vidéo des tests, sans compte, sans micro) : l'enregistrement démarre, la
  pause et la reprise marchent, les 5 gestes donnent 5 repères, la vidéo est gardée (6,7 s). **Flou des données
  visibles dès le début : 6 données suivies dès le début de la vidéo**, ce qui correspond aux 6 adresses e-mail
  affichées à l'ouverture de la page ; 48 données suivies en tout sur l'enregistrement (les tableaux ouverts
  ensuite). Le banc rapporte maintenant ces deux nombres.
- Limites : le faux flux n'est pas une vraie image de l'onglet, donc le flou lui-même n'est pas regardé à l'image
  (seul le suivi des positions est mesuré) ; je n'ai pas vérifié une par une que les 48 données sont de vraies
  données personnelles.

**0.4.12 : imports à la demande écrits entre accents graves (26 décembre).** Le dev principal a fait la part du
lecteur (branche `claude/dev-mvp`, pas encore sur `main` au moment de cet essai). Essayé avec son lecteur en local
et une capture de l'extension corrigée, sur le tableau de bord :

- la capture embarque 80 modules au lieu de 13 (2 Mo, aucun manquant) ;
- l'enregistrement brut, rejoué dans la coque du lecteur, affiche le tableau de bord vivant (image regardée : menu,
  cartes de chiffres, graphique, liste des ventes), sans page d'erreur ; les seules demandes refusées sont les
  images d'avatar du site, arrêtées par la règle de la coque ;
- mais l'extension n'envoie pas cette page vivante : les 5 étapes partent avec la marque « page vivante non
  envoyée », parce que le code du site contient ses données d'exemple (noms, adresses), qui sont remplacées. C'est
  la règle existante (`lib/liveMasked.ts`), non modifiée : le visiteur voit la copie fixe, sauf si l'auteur choisit
  de garder ces données à l'écran de vérification.

Le gain de la 0.4.12 est donc pour les sites récents dont le code ne contient pas de données personnelles. À
intégrer avec ou après la part du lecteur : seule, la capture corrigée ferait démarrer l'application sur sa page
d'erreur. Non rejoué : les deux autres sites (ils n'utilisent pas cette écriture), et un site récent sans données
personnelles dans son code.

**Mesure du gain de la 0.4.12 sur d'autres sites publics récents (26 décembre).** Demande du chef : un site qui
charge ses pages à la demande, sans données personnelles dans son code, sans compte. Sept sites essayés (première
page seulement), capture de l'extension avant et après la correction, rejouée dans la coque du lecteur du dev
principal. Chiffres seuls, rien de ces sites n'est gardé.

| Site (famille)                         | Modules avant | Modules après | Page vivante rejouée                                |
| -------------------------------------- | ------------- | ------------- | --------------------------------------------------- |
| Tableau de bord (application Vite)     | 13            | 80            | blanche avant, complète après                       |
| Documentation d'un outil (VitePress)   | 3             | 12            | 6 % des mots, avant comme après                     |
| Autre documentation (VitePress)        | non mesuré    | 10            | 3 % des mots après                                  |
| Documentation d'un cadre (Nuxt)        | 0             | 191 (4,6 Mo)  | 9 % puis 10 % des mots                              |
| Bibliothèque de composants (Vite, SSG) | 87            | 198           | blanche, avant comme après ; 1 177 modules écartés  |
| Documentation (SvelteKit)              | non mesuré    | 0             | texte complet (page écrite par le serveur), figée   |
| Bibliothèque de composants (Vite, SPA) | aucun         | aucun         | pas d'enregistrement vivant du tout, avant ou après |

- **Le gain n'est constaté que sur le tableau de bord.** Les autres sites échouent pour d'autres raisons, hors de
  cette correction : adresse de chargement calculée par le code (VitePress), lancement depuis un script que la
  capture ne suit pas (SvelteKit), erreurs de l'application à la relecture (Nuxt), aucun enregistrement vivant
  (cause non cherchée). Dans ces cas, le lecteur garde la copie fixe.
- **Aucune dégradation constatée**, mais un coût : l'enregistrement grossit (jusqu'à 4,6 Mo de modules pour une
  page), et sur un très gros site la limite de 200 scripts par page est atteinte.
- Précaution ajoutée, avec son test : la capture prend d'abord tout ce qu'il faut pour démarrer (imports
  statiques), puis les morceaux chargés à la demande avec la place qui reste. La limite n'écarte plus le démarrage
  au profit de pages jamais ouvertes.
- Limites de la mesure : une seule page par site, sans clic dans la page rejouée ; le nombre de mots du site est
  peu fiable sur une application qui s'affiche après coup ; le lecteur utilisé est celui de la branche du dev
  principal, pas encore sur `main`.

**« Masquer en direct » sur de vrais sites (26 décembre, extension 0.4.21).** Demande du chef : vérifier sur des
pages réelles que chaque donnée masquée pendant un enregistrement vidéo est bien un rectangle gris uni. Huit pages
publiques (un article d'encyclopédie, une documentation, une boutique de démonstration, un média avec bandeau de
cookies, quatre pages « contact » ou « aide » d'organismes). Banc : `e2e/banc/direct-vrais-sites.cjs`. Parcours
réel : vidéo démarrée avec « Masquer en direct », puis chaque élément masqué et chaque portion de texte surlignée
sont amenés à l'écran et mesurés dans l'image de l'onglet. Chiffres seuls, rien de ces sites n'est gardé.

| Page (famille)                    | Éléments masqués | Portions de texte | Mesurés | Aplats unis au gris des masques |
| --------------------------------- | ---------------- | ----------------- | ------- | ------------------------------- |
| Article d'encyclopédie            | 0                | 2                 | 2       | 2                               |
| Documentation                     | 12               | 11                | 22      | 22                              |
| Boutique de démonstration         | 1                | 0                 | 1       | 1                               |
| Média avec bandeau de cookies     | 1                | 5                 | 0       | non mesurable (bandeau devant)  |
| Page « contact » d'un organisme   | 11               | 1                 | 11      | 11                              |
| Page « contact » d'un organisme   | 12               | 4                 | 13      | 13                              |
| Fiche d'un service public         | 2                | 0                 | 0       | éléments sans surface à l'écran |
| Page « aide » d'un projet         | 3                | 0                 | 3       | 3                               |

- **52 mesures, 52 aplats unis** (écart nul entre pixels, gris 143 exact) : 34 éléments et 18 portions de texte.
  La règle du masque est celle qui s'applique sur les 36 éléments visibles (filtre et fond lus dans la page).
- **À l'arrêt, les huit pages retrouvent leurs styles** : plus aucun masque.
- La pastille de la barre suit bien le nombre de données (une donnée présente deux fois compte une fois).
- Non mesuré : le média, dont le bandeau de cookies recouvre la page (les masques sont posés dessous, comme
  attendu) ; un élément recouvert par un autre bloc ; deux éléments sans surface visible.
- Mise au point du banc, à connaître : deux écarts apparents (154 et 204 niveaux) venaient de la mesure, la page
  finissant de défiler au moment de l'image. Vérifié sur l'image (rectangles gris pleins), puis corrigé dans le
  banc : défilement instantané, boîte relue jusqu'à ce qu'elle ne bouge plus.
- Limites : une seule page par site, sans se connecter ; le masquage en direct ne couvre que ce que la détection
  repère (ce passage ne mesure pas les oublis de détection) ; les cadres d'un autre site ne sont pas couverts.

**Vidéo sur de vraies pages : images clés, webcam, incrustation des masques (26 décembre, extension 0.4.23).**
Demande du chef. Six pages publiques (encyclopédie, documentation, boutique de démonstration, trois pages
« contact » ou « aide » d'organismes). Banc : `e2e/banc/video-vrais-sites.cjs`. Parcours réel : vidéo de 12 s avec
la webcam et un défilement, puis « Terminer » ; les masques sont ensuite incrustés par le vrai code et chaque zone
masquée est relue dans l'image. L'image enregistrée est celle du faux flux d'onglet (un Chromium sans écran n'a pas
de vrai flux) ; les données suivies, elles, viennent de la vraie page. Chiffres seuls.

| Page (famille)                  | Vidéo : plus grand écart entre images clés | Webcam | Données suivies à l'écran | Vidéo incrustée : écart | Zones relues, dans le gris des masques |
| ------------------------------- | ------------------------------------------ | ------ | ------------------------- | ----------------------- | -------------------------------------- |
| Article d'encyclopédie          | 2,1 s                                      | 0,65 s | 0                         | rien à incruster        | —                                      |
| Documentation                   | 2,1 s                                      | 0,65 s | 0                         | rien à incruster        | —                                      |
| Boutique de démonstration       | 2,1 s                                      | 0,6 s  | 1                         | 2,1 s                   | 1 sur 1                                |
| Page « contact » d'un organisme | 2,1 s                                      | 0,65 s | 1                         | 2,1 s                   | 1 sur 1                                |
| Page « contact » d'un organisme | 2,1 s                                      | 0,65 s | 6                         | 2,1 s                   | 12 sur 12                              |
| Page « aide » d'un projet       | 2,1 s                                      | 0,65 s | 0                         | rien à incruster        | —                                      |

- **Images clés** : 2,1 s au plus sur la vidéo de l'onglet (7 à 8 images clés en 12 s) et sur la vidéo aux masques
  incrustés (6 à 7), dans les six cas ; la webcam en a une toutes les 0,65 s au plus (son encodeur en place
  davantage de lui-même). L'app peut donc couper à 2 s près sans réencoder.
- **Incrustation** : 14 zones relues sur trois pages, 14 dans le gris des masques (ni blanches ni noires), alors
  que la vidéo d'origine y est claire dans les 14 cas.
- **Webcam** : enregistrée à part dans les six cas, même durée que la vidéo.
- Limites : faux flux d'onglet et fausse webcam ; seules les données visibles à l'écran pendant les 12 s sont
  suivies (trois pages n'en montraient pas dans leur premier écran) ; une page par site, sans se connecter.
