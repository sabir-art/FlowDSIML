# L11 : e-mail d'invitation à une démo, et champ « Message (facultatif) »

> Complète `l11-partage-securise.md` (modale « Inviter des personnes », accès sur invitation).
> Maquette : `docs/ux/maquettes/refonte/l11-email-invitation/l11-email-invitation.html`, captures `l11-email-invitation-clair.png` et `-sombre.png`. Sections : `#fr-avec-message`, `#fr-sans-message`, `#en-avec-message`, `#modale-avec-envoi`, `#modale-sans-envoi`.
> Charte des e-mails : `docs/ux/emails/README.md` (600 px, une colonne, polices système, bouton en table avec variante VML). Données fictives.

## 1. Le problème

L'e-mail actuel dit « Vous avez demandé à ouvrir la démo… ». C'est le texte de l'**accès demandé par le visiteur** (page de la démo, « Recevoir mon lien »). Quand un membre de l'espace **invite** quelqu'un, la personne n'a rien demandé : il faut une variante « invitation », avec l'invitant nommé.

Les deux e-mails restent distincts :

| Cas | Déclencheur | Objet |
|---|---|---|
| Accès demandé | Le visiteur saisit son adresse sur la page de la démo | « Votre lien d'accès à « {démo} » » (inchangé) |
| **Invitation** | Un membre invite depuis Partager › Accès | « {invitant} vous invite à voir « {démo} » » |

## 2. Textes

`{invitant}` : nom affiché du membre qui invite. S'il n'en a pas, le nom de l'espace remplace « {invitant} » partout, et la ligne « {invitant}, de l'espace {espace}, » devient « L'espace {espace} ». Le libellé du message devient « Message de l'espace {espace} » (EN : « Message from the {workspace} workspace »), pour éviter l'élision selon le nom. Jamais l'adresse e-mail de l'invitant (règle `emails-notifications-invitations.md` §1).

Espaces : U+202F dans « … » et avant `; ! ?`, U+00A0 avant `:` et dans les dates (règle de `microcopy.md`).

### 2.1 Français

| Élément | Texte |
|---|---|
| Expéditeur affiché | `{invitant} via TutoClick` |
| Objet | `{invitant} vous invite à voir « {démo} »` |
| Titre | `{invitant} vous invite à voir « {démo} »` |
| Introduction | `{invitant}, de l'espace {espace}, vous a donné accès à cette démo interactive. Elle s'ouvre dans votre navigateur, sans rien installer.` |
| Libellé du message | `Message de {invitant}` |
| Bouton | `Ouvrir la démo` |
| Lien en clair | `Ou copiez ce lien : {url}` |
| Validité | `Ce lien est personnel et valable {durée}. Ne transférez pas cet e-mail : le lien ouvre la démo avec votre adresse.` (aujourd'hui « valable 1 heure ») |
| Pied | `Envoyé par TutoClick pour {espace}, à la demande de {invitant}. Vous recevez cet e-mail parce qu'on vous a invité à voir cette démo ; vous ne recevrez rien d'autre. Si vous ne connaissez pas cette personne, ignorez cet e-mail.` |

`{durée}` : décision du chef du 02/12, pour la sécurité. L'e-mail garde le lien d'Auth actuel, **à usage unique, valable 1 heure**. La durée est lue depuis la configuration (`otp_expiry`), jamais écrite en dur. Une fois le lien expiré, l'invité redemande un lien sur la page de la démo (« Recevoir mon lien »).

### 2.2 English (UK)

| Element | Text |
|---|---|
| Sender name | `{inviter} via TutoClick` |
| Subject | `{inviter} has invited you to view "{demo}"` (curly quotes “ ”) |
| Heading | `{inviter} has invited you to view “{demo}”` |
| Introduction | `{inviter}, from the {workspace} workspace, has given you access to this interactive demo. It opens in your browser; there is nothing to install.` |
| Message label | `Message from {inviter}` |
| Button | `Open the demo` |
| Plain link | `Or copy this link: {url}` |
| Validity | `This link is personal and valid for {duration}. Please do not forward this email: the link opens the demo with your address.` (today “valid for 1 hour”) |
| Footer | `Sent by TutoClick for {workspace}, on behalf of {inviter}. You are receiving this email because you were invited to view this demo; you will not receive anything else. If you do not know this person, please ignore this email.` |

La langue de l'e-mail est celle du profil de l'invitant, sinon le français (décision du chef du 02/12 : il n'existe pas encore de réglage de langue de la démo).

## 3. Le message de l'invitant

- **Place** : entre l'introduction et le bouton. Sans message, le bloc n'existe pas, et rien d'autre ne change (maquette B).
- **Forme** : bloc cité neutre.
  - Filet gauche de 3 px `#CBD3DD`, fond `#F6F8FA`, rayon 0 8 8 0, marge intérieure 12 × 16 px ; en sombre, fond `#1C2128` et filet `#3A424D`.
  - Au-dessus, en 12 px gris : « Message de {invitant} ».
  - Texte en 15 px, interligne 1,5, retours à la ligne conservés (`white-space: pre-wrap`, ou `<br>` en sortie).
  - Couleur neutre volontaire : la couleur de marque est réservée à ce qui vient de TutoClick (bouton). Le message vient d'une personne.
- **Texte brut seulement** : on échappe tout le HTML. Aucun lien n'est rendu cliquable, même une adresse web écrite dans le message (protection contre l'hameçonnage). Pas de mise en forme, pas de variable.
- **Longueur** : 500 caractères au plus et 10 lignes au plus. Dans la modale, compteur « {n} / 500 » sous le champ, à droite. Au-delà, la saisie s'arrête et le compteur passe en `danger`.
- **Aide** sous le champ, à gauche du compteur : « Ajouté tel quel à l'e-mail, sous votre nom. »
- **Un seul message pour tous** les destinataires d'un même envoi. « Renvoyer l'invitation » renvoie le même message.
- Le message est stocké avec l'invitation et n'apparaît nulle part ailleurs (ni dans le lecteur, ni dans Analytics).

## 4. Sans service d'envoi (pas de clé Brevo)

L'invitation part alors par le gabarit de Supabase Auth, qui ne peut pas porter de message. Choix : **le champ reste visible mais inactif, avec une aide**. On ne le cache pas : un champ qui apparaît ou disparaît selon un réglage que la personne ne voit pas est déroutant.

- Champ en `aria-disabled="true"`, fond `surface-sunken`, texte indicatif « Ajouter un message… » en gris ; il ne prend pas le focus de saisie mais reste lisible par le lecteur d'écran avec son aide (`aria-describedby`).
- Aide, avec l'icône `info` (Lucide) : « Pas de message possible pour l'instant : l'envoi d'e-mails personnalisés n'est pas configuré pour cet espace. L'invitation part quand même. »
- EN : « A message cannot be added for now: custom email sending is not set up for this workspace. The invitation will still be sent. »
- Pas de compteur dans cet état.
- Si le service d'envoi est configuré mais que le budget du jour est atteint (`email_budget`), même chose que les invitations d'équipe : l'invitation est créée, le message est gardé, et la confirmation dit « L'e-mail n'a pas pu partir. Copiez le lien et envoyez-le vous-même. »

## 5. Clés i18n

| Clé | FR | EN |
|---|---|---|
| `share.invite.messageLabel` | Message (facultatif) | Message (optional) |
| `share.invite.messagePlaceholder` | Ajouter un message… | Add a message… |
| `share.invite.messageHelp` | Ajouté tel quel à l'e-mail, sous votre nom. | Added as is to the email, under your name. |
| `share.invite.messageCount` | {{count}} / 500 | {{count}} / 500 |
| `share.invite.messageUnavailable` | Pas de message possible pour l'instant : l'envoi d'e-mails personnalisés n'est pas configuré pour cet espace. L'invitation part quand même. | A message cannot be added for now: custom email sending is not set up for this workspace. The invitation will still be sent. |

## 6. Recette

1. Inviter `lea.durand@example.com` avec un message de 2 lignes (faux transport) : l'objet, le titre et le pied nomment l'invitant ; le bloc cité garde les 2 lignes ; aucune phrase « Vous avez demandé ».
2. Même chose sans message : pas de bloc, pas d'espace vide à sa place.
3. Message contenant `<b>x</b>` et `https://example.com` : rendu en texte, rien en gras, aucun lien cliquable.
4. 501e caractère refusé ; compteur en `danger` à 500.
5. Invitant au profil en anglais : e-mail en anglais (britannique), avec « “ ” » ; profil sans langue : français.
6. Sans `BREVO_API_KEY` : champ inactif avec l'aide du §4, invitation envoyée par le gabarit d'Auth, sans message.
7. Membre sans nom affiché : le nom de l'espace remplace l'invitant ; aucune adresse e-mail de l'invitant dans l'e-mail.
8. Clair et sombre, Gmail et Outlook (inversion des couleurs) : bloc cité et bouton lisibles.
