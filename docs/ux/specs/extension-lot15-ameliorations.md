# Extension, lot 15 : améliorations UI/UX tranchées (24/12)

Le dev extension a fait 8 propositions avant de coder (constats sur 11 sites publics). Voici les arbitrages de l'UX, pour la version 0.4.1.

| N° | Décision | Spec |
| --- | --- | --- |
| P1 | **Oui** | Le bouton de la vérification des captures dit ce qui va se passer. **Rien de détecté ni de masqué à la main :** « Envoyer n captures ». En ajout à une démo : « Ajouter n étapes ». **Au moins une zone détectée ou masquée :** texte actuel (« Flouter et envoyer n captures », « Flouter et ajouter n étapes »). Le bouton change dès qu'on masque ou démasque une zone. |
| P2 | **Oui, avec une bulle unique** | La note de la barre HTML et Sandbox devient « Chaque nouvel écran devient une étape ». La **première fois** qu'un clic ne crée pas de page, une bulle d'information s'affiche au-dessus de la barre, pendant 6 s, une fois par capture : icône `info`, « Même écran : rien de nouveau à copier. » / « Utilisez « Ajouter cette page » pour garder cet état. ». Le compteur ne pulse pas : on reste sobre. Avec `aria-live="polite"`. |
| P3 | **Autre format** | Le nom d'une étape HTML suit trois règles, dans l'ordre. <ol><li>**Titre nettoyé :** on retire le nom du site après « - », « \| », « · » ou « — » s'il est le même sur toutes les pages, puis on coupe à 40 caractères avec « … ».</li><li>**Titre en double** avec une étape précédente : on prend le libellé du clic qui a mené à la page, s'il fait 30 caractères au plus. Un libellé tout en capitales passe en casse de phrase : « SIGN IN » devient « Sign in ».</li><li>**Dernier recours :** « Titre (2) ».</li></ol> On n'écrit jamais « · après « … » ». |
| P4 | **Oui** | Ordre de recherche du nom : `aria-label`, texte visible, `title`, `alt` de l'image contenue (corrigé le 24/12, ordre L63). Sans aucun nom, le texte de repli dépend de l'élément : « Cliquez sur ce bouton », « Cliquez sur ce lien », « Cliquez dans ce champ », « Cliquez sur cette icône » (svg ou image seule), sinon « Cliquez ici ». |
| P5 | **Oui : « Clic n »** | Un repère vidéo sans nom s'appelle « Clic 3 », numéroté dans l'ordre des repères. Jamais de ligne vide. |
| P6 | **Oui, bouton « Réduire » seulement** (pas de glisser) | Un bouton `chevron-down` en fin de barre, `aria-label="Réduire la barre"`. Une fois réduite, la barre devient une **pastille** de 44 px en bas à droite (16 px des bords) : point rouge d'enregistrement (fixe si mouvement réduit) et compteur (« 4 »), `aria-label="Capture en cours, 4 étapes. Afficher la barre"`. Un clic ou Entrée sur la pastille rouvre la barre. **La capture continue** pendant la réduction, et les clics sur la pastille ne sont jamais capturés. L'état réduit est gardé pendant la capture (y compris au changement de page) et oublié à la fin. Les cartes d'information (étape capturée, étape manquée, cadre) s'affichent au-dessus de la pastille, en plus petit. Aucune nouvelle permission. |
| P7 | **Oui** | La pastille d'une vignette est masquée à 0. À partir de 1, elle porte `title` et `aria-label` « n zones floutées » (« 1 zone floutée »). |
| P9 | **Oui** | En vidéo, comme en captures d'écran, les clics dans un **cadre du même site** deviennent des repères de chapitre, avec la même règle de nom (P4, P5), et sans annonce. Pour un **cadre d'un autre site**, l'annonce « Les clics dans ce cadre ne sont pas repérés. » est inchangée. Aucune nouvelle permission. Dans le test des cadres, l'annonce vidéo se vérifie désormais sur le cadre de l'autre site, et on ajoute un contrôle : un clic dans le cadre du même site donne un repère nommé. |
| P8 | **Pour le dev principal** (signalé au chef) | Dans « Liens externes », quand l'élément a un texte visible, on ne lui ajoute pas le `title` de l'icône : « GitHub », pas « GitHub GitHub ». |

## Recette

- **P1 :** une capture sans donnée donne « Envoyer 4 captures ». Masquer une zone à la main fait passer le bouton à « Flouter et envoyer 4 captures ».
- **P2 :** 5 clics sur des onglets d'une même page font apparaître la bulle une seule fois, et le compteur reste à « 1 page ».
- **P3 :** sur l'admin de démonstration, « Sign in » remplace « Posters Galore Administration · après « SIGN IN » ».
- **P4 et P5 :** un bouton à icône seule, ou un champ sans libellé, donne un texte non vide.
- **P6 :**
  - réduire, cliquer 3 fois dans la page : le compteur de la pastille passe à +3 ;
  - changer de page : la barre reste réduite ;
  - rouvrir : la barre est entière ;
  - au clavier : Tab atteint la pastille, et Entrée la rouvre ;
  - à 360 px de large : la pastille ne recouvre rien d'important.
- **P7 :** aucune pastille « 0 ».
- **P9 :** en vidéo, sur une page avec un cadre du même site (liste triable), chaque clic dans le cadre donne un repère nommé. Avec un cadre d'un autre site, l'annonce s'affiche une fois.
