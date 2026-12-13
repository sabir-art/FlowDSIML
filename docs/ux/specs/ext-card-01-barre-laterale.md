# EXT-CARD-01 : carte « Installez l’extension » dans la barre latérale

12/12/2026 · UX · demande du propriétaire, transmise par le chef.
Maquette faite dans l’app locale (main e4c41b9d, faux backend, données fictives) :
`docs/ux/maquettes/refonte/ext-card-01/` (`carte-{light,dark}-{1440,detail,rail,390}.png`, script `maquette-injection.cjs`).

## 0. Révision du 13/12 : variante compacte retenue (remplace §2, §3 en partie, §4.6 et §6)

**Le problème.** La carte de 168 px demandait environ 925 px de haut pour la barre d’un propriétaire. Or la carte n’est jamais rendue si la barre devait défiler. À 1440 × 900, elle ne s’affichait donc pas.

**La variante compacte : une seule ligne qui prend la place de l’entrée « Extension ».** Les deux mènent à `/extension` : quand la carte est là, l’entrée est en double. Elle est donc **masquée** tant que la carte s’affiche, et elle revient à sa place quand la carte part.
- Maquettes : `ext-card-01/compacte-{light,dark}-{900,800}.png` et `…-detail.png`, au survol avec l’infobulle. Script : `maquette-compacte.cjs`. axe vert.

**Anatomie**
- 48 px de haut, rayon 10 px, fond `--fd-color-primary-soft`, marges de 4 px en haut et en bas. Pas de bordure.
- Un **lien** sur toute la ligne, vers `/extension`. Il contient :
  - une tuile de 28 px de rayon 8 (`--fd-color-primary`), avec l’icône `Puzzle` de 16 px en `--fd-color-on-primary` ;
  - le libellé **« Installer l’extension »**, 14/20, graisse 600, `--fd-color-text`.
- Survol : un voile de `--fd-color-primary` à 8 %.
- L’infobulle du lien reprend la phrase retirée : « Chaque clic dans votre logiciel devient une étape de démo. »
- **Fermer** : `X` de 16 px, dans une cible de 28 px, à 6 px du bord droit et centré verticalement. C’est un bouton **frère** du lien, jamais imbriqué dedans. Nom accessible et infobulle : « Masquer cette suggestion ».
- Ordre au clavier : le lien, puis Fermer.
- Le titre `h2` et la phrase visible disparaissent. Le conteneur n’est plus une `section` : un simple `div`.

**Hauteurs mesurées** (propriétaire, barre épinglée, interrupteur « Thème sombre » de BAS-01 présent) :
- barre avec la carte compacte : **749 px** ;
- à 1440 × 900 : 152 px de marge, la carte s’affiche ;
- à 1440 × 800 : 52 px de marge, la carte s’affiche.

**Seuil retenu.**
- On garde la règle du dev : la carte se mesure avant de s’afficher, et n’apparaît jamais si la barre devait défiler.
- Le seuil nominal (§4.6) est une fenêtre d’au moins **760 px** de haut.
- Avec la variante compacte, la carte coûte au plus 12 px de plus que l’entrée qu’elle remplace. Elle tient donc partout où la barre tient sans défiler.

**Ce qui change ailleurs**
- **§3, textes** : `extension.card.title` et `extension.card.body` (texte visible) disparaissent.
  - `extension.card.cta` = « Installer l’extension » sert de libellé.
  - La phrase devient `extension.card.tip`.
- **§5, fermeture** : après « Masquer », l’entrée « Extension » revient à la même place et **reçoit le focus**.
  - Toast : « Suggestion masquée. L’extension reste dans « Extension ». »
- **§6, rail** : inchangé. L’entrée « Extension » est mise en avant, avec l’infobulle « Installer l’extension ». C’est cohérent : la ligne compacte occupe la place de cette même entrée.
- **§7, 390 px** : la même ligne dans le tiroir, avec des cibles de 44 px (Fermer élargi).
- Les maquettes `carte-*` de la première version servent d’archives.

## 1. Ce que c’est

Une carte d’invitation en bas de la barre latérale, sur le modèle « Téléchargez notre app mobile ».
Elle sert à faire installer l’extension Chrome TutoClick à un membre qui ne l’a pas encore.
Une seule carte de ce type dans la barre : aucune autre promotion à cet endroit.

## 2. Place et anatomie

- Entre l’espaceur et la navigation utilitaire (Extension, Centre d’aide, Paramètres), au-dessus du bloc du compte.
- Fond `--fd-color-primary-soft`, rayon 12 px, marge intérieure 12 px, marge de 8 px au-dessus et de 6 px au-dessous. Pas de bordure ni d’ombre.
- **Icône** : `Puzzle` (Lucide, la même que l’entrée « Extension »). Elle est en 18 px, dans une tuile de 32 px de rayon 8, sur fond `--fd-color-primary`, en `--fd-color-on-primary`.
- **Titre** : 14/20, graisse 600, `--fd-color-text`, balise `h2` reliée à la section par `aria-labelledby`. Une seule ligne à 248 px de large.
- **Phrase** : 13/18, `--fd-color-text-muted`, deux lignes au plus.
- **Bouton** : `fd-btn--primary fd-btn--sm`, pleine largeur. C’est un **lien** (`<a>`) vers `/extension`, dans le même onglet.
- **Fermer** : `fd-btn--ghost fd-btn--icon fd-btn--sm`, icône `X` en 16 px. Placé en absolu à 8 px du haut et de la droite. Cible de 28 px, élargie à 44 px sous 1 024 px.
- Sombre : les mêmes jetons, sans valeur propre au mode sombre (voir `carte-dark-*`). Contrastes AA vérifiés dans les deux thèmes : le titre, la phrase et le libellé du bouton sur leurs fonds.

## 3. Textes (FR)

| Clé | Texte |
|---|---|
| `extension.card.title` | Installez l’extension |
| `extension.card.body` | Chaque clic dans votre logiciel devient une étape de démo. |
| `extension.card.cta` | Installer l’extension |
| `extension.card.dismiss` | Masquer cette suggestion |
| `extension.card.dismissed` (toast) | Suggestion masquée. L’extension reste dans « Extension », en bas du menu. |
| `extension.card.railTip` | Installer l’extension |

Ces textes n’ont pas d’anglais : l’outil est 100 % français (D5 révisée).

## 4. Quand l’afficher

La carte s’affiche si **toutes** les conditions suivantes sont vraies :

1. **Le navigateur peut installer l’extension** : Chrome ou Edge sur ordinateur.
   - Rien sur Firefox, sur Safari, ni sur un téléphone ou une tablette (`navigator.userAgentData?.mobile`, ou à défaut `pointer: coarse` sans souris).
   - On ne propose pas ce qui ne peut pas s’installer.
2. **Extension non détectée dans ce navigateur** : `pingExtension()` (`lib/extensionLink.ts`) renvoie `null`.
   - La carte n’apparaît qu’après la réponse, ou après 1,5 s sans réponse. Jamais pendant la vérification, pour éviter qu’elle s’affiche puis disparaisse.
   - Le test se refait quand l’onglet redevient visible (`visibilitychange`). Après l’installation, la carte disparaît sans message.
   - `profile.extension_seen_at` ne suffit pas à masquer la carte : il dit que l’extension a servi un jour sur ce compte, pas qu’elle est dans ce navigateur. Exemple : un deuxième ordinateur.
   - Si `EXTENSION_ID` n’est pas configuré, la détection est impossible : la carte ne s’affiche pas.
3. **La personne peut créer des démos dans l’espace courant** : propriétaire, administrateur ou éditeur. Un lecteur ne peut pas capturer, donc pas de carte.
4. **Elle n’a pas fermé la carte** (§5).
5. **Ce n’est pas la page `/extension`**, qui dit déjà tout.
6. **La barre a la place** : barre épinglée et fenêtre d’au moins 760 px de haut (720 px avant l’ajout de « Thème sombre », BAS-01).
   - En dessous, la carte n’est pas rendue : la barre ne doit jamais défiler pour elle.
   - Dans le tiroir mobile, la carte reste visible et le tiroir défile, comme aujourd’hui.

## 5. Fermeture mémorisée

- « Masquer cette suggestion » retire la carte tout de suite et affiche le toast `extension.card.dismissed`. La carte part sans animation de hauteur (MOTION-01 : la barre ne bouge pas en douceur). Le focus passe sur l’entrée « Extension ».
- Le choix est gardé **dans le profil**, avec `profiles.prefs.extensionCardDismissedAt` (date ISO).
  - Il vaut pour tous les navigateurs et tous les espaces de la personne.
  - Il faut ajouter la clé à `readPrefs` et `prefsJson` (`lib/profilePrefs.ts`), et à la contrainte `profile_prefs_ok`.
  - Une copie dans `localStorage` (`fd.extCard = 'dismissed'`) évite un retour de la carte avant que le profil soit chargé.
- La carte ne revient pas, même à une nouvelle version : une personne qui a dit non ne revoit pas la même invitation.
- Cliquer sur « Installer l’extension » ne ferme **pas** la carte. Elle disparaît d’elle-même quand l’extension est détectée (§4.2).

## 6. Barre réduite (rail de 64 px)

- La carte ne tient pas dans 64 px : elle n’est pas rendue.
- À sa place, l’entrée « Extension » de la navigation utilitaire est mise en avant (`carte-*-rail.png`) :
  - fond `--fd-color-primary-soft` ;
  - icône en `--fd-color-primary` ;
  - infobulle « Installer l’extension » au lieu de « Extension ».
- Pas de pastille : la pastille signale une nouveauté non lue, pas une invitation.
- La mise en avant suit les mêmes conditions que la carte (§4 et §5) : elle disparaît après la fermeture ou après l’installation.
  - Dans le rail, on ne peut pas fermer : il faut déplier la barre pour fermer la carte.
- Si la personne déplie la barre, la carte apparaît sans animation, au même rythme que les libellés de la barre.

## 7. 390 px (tiroir)

- Dans le tiroir mobile, la carte se place au même endroit, sur 280 px de large, avec une phrase sur deux lignes (`carte-*-390.png`).
- Dans la pratique, elle n’apparaît à 390 px que dans une fenêtre étroite de Chrome ou d’Edge sur ordinateur. Sur un vrai téléphone, la règle §4.1 la masque.
- Le piège de focus du tiroir inclut le lien et le bouton Fermer, dans l’ordre du DOM.

## 8. Lien : pas de Chrome Web Store avant 0.3.7

- Le bouton mène toujours à la page **`/extension`** de l’app. C’est la page d’installation qui existe : bénéfices, installation, « Déjà installée ? Rechargez cette page ».
  - Il n’existe pas d’article d’aide sur l’installation. `creer-demo-extension` explique la capture, une fois l’extension installée.
- La carte n’a jamais de lien direct vers le Store. Quand la 0.3.7 sera publiée, seule la page `/extension` changera ; la carte, elle, ne bouge pas.
- **Tranché par le chef le 12/12 :** `VITE_EXTENSION_URL` reste. La version publiée sur le Store fonctionne et se mettra à jour seule. La carte s’affiche donc dès la livraison.

## 9. Accessibilité

- `<section aria-labelledby>` avec un titre `h2`, placée hors des deux `<nav>`.
- Lien, puis bouton Fermer, dans l’ordre de lecture : titre, phrase, lien, Fermer.
- Le bouton Fermer a un `aria-label` et une infobulle « Masquer cette suggestion ».
- Pas d’annonce `aria-live` à l’apparition : la carte n’est pas une alerte.

## 10. Recette

1. Chrome sur ordinateur, extension absente, éditeur : la carte s’affiche. Sur `/extension`, elle disparaît.
2. Lecteur : pas de carte. Sur Firefox : pas de carte. Sur un téléphone : pas de carte.
3. Extension présente (le ping répond) : pas de carte, et pas d’apparition fugace au chargement.
4. Installer l’extension, puis revenir dans l’onglet : la carte disparaît sans message.
5. Fermer : toast, focus sur « Extension ». Après rechargement, dans un autre navigateur connecté au même compte, ou dans un autre espace : toujours fermée.
6. Rail : l’entrée « Extension » est mise en avant, avec l’infobulle « Installer l’extension ». Après la fermeture, plus de mise en avant.
7. Fenêtre de 1 440 × 740 : pas de carte, et la barre ne défile pas.
8. Clair et sombre, 1 440 et 390 : axe vert, contrastes AA.
