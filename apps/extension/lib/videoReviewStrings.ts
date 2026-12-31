/** EXT-02 §4.4 : chaînes de l'écran « Vérifier la vidéo ». FR par défaut. */
const fr = {
  // Revue du 31/12 (X2-05) : même titre sur les trois écrans de vérification, la nature en sous-titre
  title: 'Vérifier avant l’envoi',
  nature: 'Vidéo',
  introNone:
    'Aucune donnée personnelle n’a été repérée. Regardez la vidéo\u00a0: vous pouvez masquer un oubli avant l’envoi.',
  intro_one:
    'TutoClick a repéré 1 donnée et la masque. Vérifiez la zone\u00a0: démasquez une erreur, masquez un oubli. Les masques sont appliqués à l’envoi, en pavés gris\u00a0: rien ne part sans eux.',
  intro_other:
    'TutoClick a repéré {{n}} données et les masque. Vérifiez chaque zone\u00a0: démasquez une erreur, masquez un oubli. Les masques sont appliqués à l’envoi, en pavés gris\u00a0: rien ne part sans eux.',
  introLive:
    'Les données repérées ont été masquées pendant l’enregistrement\u00a0: ces masques sont définitifs. Vous pouvez en ajouter avant l’envoi.',
  // 0.4.25 (P1-1) : vidéo sans voix, quelle qu'en soit la raison ; rien ne bloque l'envoi
  noVoiceTag: 'Sans voix',
  noVoice: 'Cette vidéo n’a pas de voix. Vous pourrez ajouter une voix off dans l’éditeur.',
  // 0.4.25 (P2-6) : la webcam a été enregistrée (elle n'est pas dans l'aperçu)
  webcamKept:
    'Webcam enregistrée\u00a0: elle s’affichera dans un coin de la vidéo. Vous pourrez la déplacer ou la masquer dans l’éditeur.',
  player: 'Vidéo enregistrée',
  play: 'Lire',
  pause: 'Mettre en pause',
  timeline: 'Chronologie des masques',
  timelineValue: '{{t}} sur {{total}}',
  zones: 'Zones masquées',
  count: '{{on}} sur {{total}}',
  add: 'Ajouter un masque',
  hint: 'Cliquez sur une zone pour aller à son passage. Glissez sur l’image pour masquer un oubli.',
  empty: 'Aucune zone pour l’instant.',
  manual: 'Masque ajouté',
  zone: 'Zone toujours masquée',
  goTo: 'Aller au passage\u00a0: {{name}}',
  status: { on: 'Masqué', off: 'Non masqué', live: 'En direct' },
  unmask: 'Démasquer',
  unmaskOf: 'Démasquer\u00a0: {{name}}',
  mask: 'Masquer',
  maskOf: 'Masquer\u00a0: {{name}}',
  remove: 'Retirer',
  removeOf: 'Retirer\u00a0: {{name}}',
  why: 'Pourquoi masqué ?',
  whyOf: 'Pourquoi masqué ? {{name}}',
  kind: {
    name: 'un nom de personne',
    nir: 'un numéro de sécurité sociale',
    phone: 'un numéro de téléphone',
    email: 'une adresse e-mail',
    address: 'une adresse postale',
    birthdate: 'une date de naissance',
    iban: 'un IBAN',
    identifier: 'un identifiant',
  },
  byField: 'Repéré comme {{kind}}\u00a0: c’est la valeur du champ «\u00a0{{label}}\u00a0».',
  byFieldNoLabel: 'Repéré comme {{kind}}\u00a0: c’est la valeur d’un champ de formulaire.',
  byLabel: 'Repéré comme {{kind}}\u00a0: le texte suit le libellé «\u00a0{{label}}\u00a0».',
  byPattern: 'Repéré comme {{kind}}\u00a0: le texte en a la forme.',
  byZone: 'Zone toujours masquée\u00a0: un mot de passe, ou une zone que le site demande de cacher.',
  byManual: 'Masque ajouté par vous, à cet endroit de l’image.',
  spanLabel: 'Passage du masque\u00a0: {{name}}, {{from}} à {{to}}',
  spanHelp: 'Flèches gauche et droite pour déplacer la fin d’une seconde, avec Maj pour le début.',
  whyOn: 'Si ce n’en est pas un, «\u00a0Démasquer\u00a0» rétablit l’image d’origine sur ce passage.',
  whyOff:
    'Vous l’avez démasqué\u00a0: cette donnée sera visible dans la démo. «\u00a0Masquer\u00a0» la couvre de nouveau.',
  whyLive: 'Masqué pendant l’enregistrement\u00a0: ce masque ne peut plus être retiré.',
  maskLabel: 'Masque\u00a0: {{name}}',
  maskHelp: 'Flèches pour déplacer, Maj + flèches pour redimensionner, Suppr pour retirer.',
  prep: 'Préparation de la vidéo… {{p}}\u00a0%',
  prepKeep: 'Gardez cet onglet visible pendant la préparation.',
  sending: 'Envoi… {{p}}\u00a0%',
  sent: 'Envoyé. Ouverture de l’éditeur…',
  prepError: 'La vidéo n’a pas pu être préparée. Réessayez.',
  delete: 'Supprimer l’enregistrement',
  send: 'Envoyer',
};

// D5 et D22 (16/12) : l'extension est en français seul, quelle que soit la langue du navigateur.
export const vr: typeof fr = fr;
