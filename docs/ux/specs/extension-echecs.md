# Extension : textes d'échec (passage « tout va mal », 0.4.8 → 0.4.9)

Date : 2026-12-25. Source : le passage du dev extension, demandé par le chef.

Règle : jamais de perte silencieuse. Chaque message dit ce qui s'est passé, ce qui est gardé, et ce qu'il faut faire. « Réessayez » n'est proposé que si réessayer peut marcher.

Les cas qui vont déjà bien ne changent pas : onglet fermé, veille de Chrome, réseau coupé pendant la capture ou pendant l'envoi.

## D1 — La capture s'arrête après une mise à jour de l'extension

La barre ne peut plus rien ouvrir. Une carte d'erreur prend sa place :
- **icône :** Lucide `circle-alert`, en couleur d'avertissement, seule (règle CB) ;
- **titre :** « La capture s'est arrêtée » ;
- **texte :** « TutoClick vient d'être mis à jour. Vos 4 étapes sont gardées : cliquez sur l'icône TutoClick, dans la barre d'outils du navigateur, pour les vérifier et les envoyer. » (« Votre étape est gardée » au singulier, et « Aucune étape n'a été prise. » s'il n'y en a pas) ;
- **bouton :** « Fermer ».

La carte n'est pas fermée automatiquement. Elle est annoncée avec role=alert.

## D2 — Session expirée à l'envoi

Le même texte sur les deux écrans (captures d'écran et copie HTML) :
- **texte :** « Votre session a expiré. Vos captures restent dans ce navigateur : reconnectez-vous, puis reprenez l'envoi. » ;
- **bouton principal du bandeau :** « Se reconnecter ». Oui, on le veut : il ouvre la connexion de l'extension dans un onglet ;
- **au retour sur l'écran, une fois connecté :** le bandeau devient « Vous êtes reconnecté. » et le bouton d'envoi dit « Reprendre l'envoi ».

## D3 — Espace supprimé ou droits retirés pendant la capture

- **Texte :** « Vous ne pouvez plus créer de démo dans l'espace « Acme ». Rien n'a été envoyé : vos captures restent dans ce navigateur. Demandez l'accès à un administrateur de l'espace, puis renvoyez. »
- **Pour l'ajout à une démo existante :** « Vous ne pouvez plus modifier la démo « Démo CRM ». Rien n'a été envoyé… », avec la même suite.
- **Bouton d'envoi :** inactif tant que rien n'a changé. Il porte la raison en aria-describedby, et redevient actif au retour sur l'écran pour retenter.
- **Changement d'espace à cet endroit :** oui, c'est la vraie solution. C'est une fonction nouvelle, à chiffrer à part et à faire décider par le chef. En attendant, le texte ci-dessus suffit.

## D4 — Limite d'étapes de l'offre atteinte

- **Texte :** « Limite d'étapes par démo atteinte : 40 étapes sur 52 sont dans la démo. Les 12 autres restent dans ce navigateur. »
- **Bouton principal :** « Ouvrir la démo », qui ouvre la démo créée dans l'app.
- **Bouton secondaire :** « Supprimer les 12 étapes restantes ». Il demande une confirmation MODAL-01, avec le texte « Elles seront effacées de ce navigateur. La démo ne change pas. ».
- **Plus tard :** « Envoyer le reste dans une nouvelle démo » serait la suite naturelle. C'est une fonction nouvelle, à chiffrer et à faire décider par le chef.

## D5 — Envoi trop lourd

- **Texte :** « L'étape 3 est trop lourde pour être envoyée (12 Mo, 10 Mo au plus). Supprimez-la, puis renvoyez : les autres étapes restent dans ce navigateur. » Si la taille n'est pas connue, on n'affiche pas la parenthèse.
- **Lien :** « Aller à l'étape 3 », qui fait défiler jusqu'à l'étape et y met le focus.
- **Condition :** il faut qu'une étape puisse être retirée dans les deux modes. Si ce n'est pas le cas dans l'un d'eux, le dev le dit à l'UX avant de coder.

## D6 — Serveur en panne

- **Texte :** « L'envoi a échoué. Vos captures restent dans ce navigateur : réessayez dans un instant. »
- **Bouton :** « Réessayer ».

## Recette

- Une image par cas, en clair et en sombre, dans un banc.
- Aucun message ne dit « Réessayez » quand réessayer ne peut pas marcher.
