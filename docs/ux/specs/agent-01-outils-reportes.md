# AGENT-01 · Les 4 outils reportés : dessin et textes

Complète `agent-01-assistant-agent.md` (matrice §1.6) et `agent-01-confirmations.md`. La carte d'actions, les états et la règle des libellés (infinitif puis participe, décision C3) ne changent pas. Données fictives.

## 1. add_hotspot (M) : ajouter une bulle

**Périmètre (décision du 09/12)** : l'outil ne vise que ce que la démo connaît vraiment.
- Sur une **étape HTML**, un élément désigné par son sélecteur.
- Sur une **capture image**, seulement **l'élément cliqué à la capture**, dont la boîte est connue.
- Jamais une position devinée ou donnée en coordonnées.

Hors de ce périmètre, l'agent refuse avec `decline` (refus §2, « pas encore ») :
- phrase : « Je ne peux poser une bulle que sur un élément connu de la page, pas à une position devinée. » ;
- puis les étapes pour le faire soi-même : **Bulle** › **Ajouter une bulle**, puis glisser la bulle sur l'élément.

**Carte**
- Libellé : « Ajouter une bulle » (en attente), puis « Bulle ajoutée ». Cible : « Étape 3 · Bulle 4 ».
- Détails :
  - « Sur : bouton « Exporter » ». C'est le nom accessible ou le texte de l'élément. Pour l'élément cliqué d'une capture image : « Sur : l’élément cliqué à la capture ».
  - « Texte : … », le texte de la bulle, avec ses variables en pastille.
  - **Une vignette de l'étape** (240 px de large, rayon md), avec la bulle dessinée à sa place et l'élément entouré d'un trait de 2 px primaire. C'est l'aperçu avant « Appliquer ».
- **Aucun surlignage sur le canevas** : l'agent ne surligne aucune cible (§0). La vignette, dans la carte, suffit.
- Position inconnue : ligne « Échouée · Bulle non ajoutée », avec la phrase de refus (recette du 09/12).
- Page HTML : pas de vignette entourée dans ce lot, car la boîte n'est connue qu'à l'affichage. « Sur : « Exporter » » suffit, avec le libellé de l'élément sans son rôle.
- Le cadre de la vignette recouvre exactement la boîte de l'élément, à l'échelle de la vignette (±2 px).

## 2. replace_capture (M) : remplacer la capture d'une étape

- L'agent désigne l'image de la médiathèque **par son nom et sa date**, dans la réponse comme dans la carte : « ecran-export.png, importée le 3 déc. 2026 ». Il ne fait jamais de lien vers la médiathèque.
- Libellé : « Remplacer la capture » (en attente), puis « Capture remplacée ». Cible : « Étape 3 ».
- Détails : **deux vignettes côte à côte**, avant puis après (120 px de large chacune, flèche `arrow-right` entre les deux). Sous l'après, le nom du fichier en atténué.
- **Bulles, flous et zoom sont gardés**, jamais retirés d'office.
  - Si la nouvelle image n'a pas la même taille ou le même cadrage, la ligne ajoute une note attention (`triangle-alert`) : « 2 bulles et 1 zone floutée ne correspondent peut-être plus à la nouvelle image. Vérifiez l’étape 3. »
  - Le décompte nomme ce qui est concerné : bulles, zones floutées, zoom.
- « Annuler » remet l'ancienne capture, avec la place d'origine des bulles.

## 3. translate_texts (M) : traduire des textes

- La carte est celle de « Textes réécrits », avec la **langue cible dans le libellé** : « Traduire 12 textes en anglais » (en attente), puis « 12 textes traduits en anglais ». Cible : « Étapes 1 à 5 ».
- Détails : avant barré, puis après, pour les 3 premiers textes ; ensuite « et 9 autres ». Les variables restent en pastille et ne sont jamais traduites.
- **Pas de coût affiché.** La traduction de textes passe par le quota de l'assistant, comme toute réécriture. Il n'y a pas de crédits dans le produit.
- Le seuil des 25 s'applique (C5) : au-delà de 25 textes, la fenêtre « Modifier 26 textes ? » s'ouvre.
- La traduction **de toute la démo**, qui crée une version dans une autre langue, reste dans la fenêtre **Traduire**. L'agent l'explique en étapes ; il ne la lance pas.
- **Variable changée par la traduction** (traduite, ajoutée ou retirée) : toute la carte est bloquée, rien n'est modifié. Ligne « Échouée · 12 textes non traduits » (« Texte non traduit » pour un seul), puis : « Rien n'a été modifié : une variable avait changé dans la traduction. Les variables restent telles quelles. » (décision du 09/12).
- **Historique** : la ligne garde la langue, comme la carte : « 12 textes traduits en anglais ».
- Les boutons du lecteur (« Suivant »…) suivent la langue de la démo. Après une traduction de textes d'étapes, l'agent peut le rappeler : « Les boutons du lecteur suivent la langue de la démo : vous pouvez la changer dans Traduire. »

## 4. create_share_link et revoke_share_link (C)

**Créer un lien**
- Fenêtre MODAL-01 :
  - tuile `link` ;
  - titre « Créer un lien de partage ? » ;
  - corps : « Toute personne qui a ce lien pourra voir la démo, selon l’accès actuel (« Toute personne avec le lien »). Vous pourrez le désactiver à tout moment dans Partager. » ;
  - bouton « Créer le lien ».
- Libellé : « Créer un lien de partage » (à confirmer), puis « Lien de partage créé ». Cible : « Partage ».
- **Le lien n'apparaît que dans la carte**, dans un champ en lecture seule (police mono, 13 px) suivi d'un bouton « Copier ». Celui-ci devient « Copié » avec `check` pendant 2 s, et l'annonce polie dit « Lien copié. ».
- Sous le champ, en atténué : « Nom : Équipe vente » quand la demande donne un nom ; rien sinon.
- Le client crée le lien. L'agent ne le reçoit pas, ne le lit pas et ne le répète jamais dans sa réponse. Il écrit seulement : « Le lien est dans la carte ci-dessus. »
- « Annuler » sur la carte désactive ce lien, avec la même fenêtre que ci-dessous.

**Désactiver un lien** (décision du 09/12 : on reprend l'action « Désactiver » de Partager, réversible ; l'agent ne supprime jamais un lien)
- L'agent lit les liens avec l'outil de lecture `list_share_links` : identifiant, nom, date de création, 4 derniers caractères, actif ou non, expiration. Jamais l'adresse entière ni le jeton.
- L'agent désigne le lien par son **nom ou sa date de création**, et par ses 4 derniers caractères : « Lien du 3 déc. 2026 (…k3f9) ». Jamais l'adresse entière. Si plusieurs liens correspondent, il demande lequel. Il ne propose pas de désactiver un lien déjà désactivé.
- Fenêtre MODAL-01 :
  - tuile `link-2-off`, ton neutre (l'action est réversible) ;
  - titre « Désactiver ce lien ? » ;
  - corps : « Lien du 3 déc. 2026 (…k3f9). Les personnes qui l’utilisent ne pourront plus ouvrir la démo. Les autres liens continuent de marcher. Vous pourrez le réactiver dans Partager, sans perdre ses statistiques. » ;
  - bouton principal « Désactiver le lien ».
- Libellé : « Désactiver le lien » (à confirmer), puis « Lien désactivé ». Cible : « Partage ».
- **« Tout annuler » le réactive**, avec ses statistiques, comme toute action réversible. La suppression d'un lien reste dans Partager, hors de l'agent.

## 5. Textes EN (britannique)

« Add a hotspot » / « Hotspot added » · « On: button “Export” » · « On: the element clicked during capture » · « I can only place a hotspot on a known element of the page, not at a guessed position. » · « Replace the capture » / « Capture replaced » · « 2 hotspots and 1 blur area may no longer match the new image. Check step 3. » · « Translate 12 texts into English » / « 12 texts translated into English » · « Create a share link? » · « Anyone with this link will be able to view the demo, according to the current access (“Anyone with the link”). You can deactivate it at any time in Share. » · « Create link » · « Share link created » · « Copy » / « Copied » · « Link copied. » · « The link is in the card above. » · « Deactivate this link? » · « People using it will no longer be able to open the demo. Other links keep working. You can reactivate it in Share without losing its statistics. » · « Deactivate link » / « Link deactivated »
