/** EXT-02 §2 : chaînes de l'écran « Vérifier avant l'envoi » (capture HTML). FR par défaut. */
const fr = {
  title: 'Vérifier avant l’envoi',
  intro:
    'Votre démo est une copie fixe des pages, et la navigation est rejouée à partir de vos clics. Voici ce que TutoClick n’a pas copié ou a protégé. Vous n’avez rien à faire, sauf si vous voulez garder un élément.',
  name: 'Titre de la démo',
  nameDefault: 'Capture du {{date}}',
  nameMissing: 'Donnez un titre à la démo.',
  type: 'Type',
  guided: 'Démo guidée',
  sandbox: 'Sandbox',
  append: 'Pages ajoutées au Sandbox « {{name}} »',
  appendUnnamed: 'Pages ajoutées au Sandbox d’où vous avez lancé la capture',
  sumPages: 'Pages copiées',
  sumScripts: 'Scripts non copiés',
  sumProtected: 'Protégés',
  sumKept: 'Gardés par vous',
  note_one:
    '1 script n’est pas copié ({{page}} de la page, {{track}} de suivi)\u00a0: la démo n’en a pas besoin, la navigation est rejouée à partir de vos clics.',
  note_other:
    '{{n}} scripts ne sont pas copiés ({{page}} de la page, {{track}} de suivi)\u00a0: la démo n’en a pas besoin, la navigation est rejouée à partir de vos clics.',
  // Suivi UX du lot B : les éléments ajoutés par un script sont nommés à part, pas comptés comme scripts
  noteMix:
    '{{scripts}} et {{elements}} ne sont pas copiés ({{page}} de la page, {{track}} de suivi)\u00a0: la démo n’en a pas besoin, la navigation est rejouée à partir de vos clics.',
  noteScripts_one: '1 script',
  noteScripts_other: '{{n}} scripts',
  noteElements_one: '1 élément ajouté par un script',
  noteElements_other: '{{n}} éléments ajoutés par un script',
  // Sandbox v2 (étape 3) : la page est rejouée avec ses scripts, dans une boîte sans aucune sortie
  live: {
    replayed: 'Rejouées',
    responses: 'Réponses du site',
    responsesN_one: '1 réponse lue par la page, données personnelles remplacées',
    responsesN_other: '{{n}} réponses lues par la page, données personnelles remplacées',
    responsesWhy:
      'Les données que la page a lues pendant la capture sont rejouées dans la démo, avec les mêmes valeurs fictives que la copie. Rien n’est envoyé au site d’origine\u00a0: une écriture reçoit un succès fictif.',
    // D16 (spec sandbox-vivant-verification, introLive) : démo guidée et Sandbox
    intro:
      'Votre démo rejoue les pages avec leurs scripts et les données qu’elles ont lues\u00a0: menus, onglets et formulaires réagissent comme sur le site. Ce que la page envoie au site ne part pas\u00a0: elle reçoit un succès fictif. Voici ce que TutoClick a protégé. Vous n’avez rien à faire, sauf si vous voulez garder une donnée.',
    sumPlayed: 'Scripts rejoués',
    sumReplaced: 'Données remplacées',
    responsesState: 'Rejouées dans la démo, avec des valeurs fictives',
    responsesRead_one: '1 réponse lue par la page',
    responsesRead_other: '{{n}} réponses lues par la page',
    dataReplaced_one: '1 donnée remplacée',
    dataReplaced_other: '{{n}} données remplacées',
    noData: 'aucune donnée personnelle',
    piiState: 'Dans les pages et les réponses du site',
    formsState: 'Envoi simulé\u00a0: succès fictif, rien ne part vers le site',
    simulated: 'Simulé',
    whyForms:
      'Les formulaires réagissent comme sur le site, mais rien ne part\u00a0: la page reçoit un succès fictif, et aucune donnée saisie dans la démo n’est envoyée au site d’origine.',
    whyPii:
      'TutoClick a repéré ces données dans les pages et dans les réponses que la page a lues, et les a remplacées par des valeurs fictives. « Garder » rétablit le texte d’origine dans la démo.',
    framesState_one: '1 neutralisé',
    framesState_other: '{{n}} neutralisés',
    frameStatus: 'Neutralisé',
    whyFrames:
      'Un cadre intégré charge une autre page à l’intérieur de la vôtre. Il est neutralisé dans la démo\u00a0: il chargerait une page extérieure, hors de ce que vous avez capturé.',
    inResponses: 'Réponses du site',
  },
  group: {
    pages: 'Pages copiées',
    pageScripts: 'Scripts de la page',
    widgets: 'Éléments ajoutés par un script',
    trackingScripts: 'Scripts de suivi',
    frames: 'Cadres intégrés',
    forms: 'Formulaires',
    pii: 'Données personnelles remplacées',
    externalLinks: 'Liens externes',
  },
  state: {
    pageScripts: 'Non copiés\u00a0: la démo n’en a pas besoin',
    widgets: 'Retirés\u00a0: ils ne réagiraient pas aux clics',
    trackingScripts: 'Non copiés\u00a0: ils mesurent l’audience du site',
    forms: 'Affichés, sans envoi',
    pii: 'Remplacées par des valeurs fictives',
    externalLinks: 'Désactivés',
  },
  pagesReady: 'Prêtes à l’envoi',
  pagesHeavy_one: '1 page trop lourde',
  pagesHeavy_other: '{{n}} pages trop lourdes',
  framesRemoved_one: '1 retiré',
  framesRemoved_other: '{{n}} retirés',
  keptCount_one: '1 gardé',
  keptCount_other: '{{n}} gardés',
  why: 'Pourquoi ?',
  whyOf: 'Pourquoi ? {{name}}',
  show: 'Voir',
  hide: 'Masquer',
  showOf: 'Voir\u00a0: {{name}}',
  hideOf: 'Masquer\u00a0: {{name}}',
  keep: 'Garder',
  keepOf: 'Garder\u00a0: {{name}}',
  remove: 'Retirer',
  removeOf: 'Retirer\u00a0: {{name}}',
  more: 'Afficher 20 de plus',
  shown: '{{shown}} sur {{total}}',
  filter: 'Filtrer par nom ou par source',
  filterOf: 'Filtrer\u00a0: {{group}}',
  noMatch: 'Aucun élément ne correspond.',
  status: {
    notCopied: 'Non copié',
    removed: 'Retiré',
    replaced: 'Remplacé',
    disabled: 'Désactivé',
    kept: 'Gardé',
    ready: 'Prête',
    heavy: 'Trop lourde',
  },
  inPage: 'dans la page',
  fallback: {
    scriptInline: 'Script écrit dans la page',
    widget: 'Élément ajouté par un script',
    script: 'Script',
    frame: 'Cadre intégré',
    frameVideo: 'Vidéo intégrée',
    frameMap: 'Carte intégrée',
    form: 'Formulaire',
    link: 'Lien',
    pii: 'Donnée',
  },
  groupWhy: {
    live: 'Dans un Sandbox, la page est rejouée avec ses scripts et les données qu’elle a lues\u00a0: les menus, onglets et formulaires réagissent comme sur le site. Tout se passe dans une boîte sans aucune sortie réseau, et rien n’est enregistré.',
    pageScripts:
      'La démo est une copie fixe de la page. La navigation est rejouée à partir de vos clics, sans exécuter le code du site. Hors du site d’origine, ces scripts ne fonctionneraient pas de toute façon.',
    widgets:
      'Un script d’un autre site (discussion, cookies, aide) a ajouté ces éléments à la page. Dans la démo, ils ne réagiraient pas aux clics\u00a0: ils sont retirés. « Garder » les laisse affichés, sans effet.',
    trackingScripts:
      'Ces scripts mesurent l’audience du site d’origine. Dans une démo, ils enverraient des données sur vos visiteurs à des tiers\u00a0: ils ne sont jamais copiés.',
    frames:
      'Un cadre intégré charge une autre page à l’intérieur de la vôtre. Il est retiré, parce qu’il exécuterait du code extérieur dans la démo.',
    forms:
      'Les formulaires restent affichés, mais ils n’envoient rien\u00a0: aucune donnée saisie dans la démo ne part vers le site d’origine.',
    pii: 'TutoClick a repéré ces données sur la page et les a remplacées par des valeurs fictives avant de la copier. « Garder » rétablit le texte d’origine dans la démo.',
    externalLinks:
      'Un lien vers un autre site est désactivé pour que le visiteur reste dans la démo. « Garder » le réactive\u00a0: le visiteur verra d’abord « Vous quittez la démo ».',
  },
  reasonWhy: {
    scriptInline:
      'Code écrit dans la page. La démo est une copie fixe\u00a0: la navigation est rejouée à partir de vos clics, sans exécuter ce code.',
    scriptSameSite:
      'Script du site. La démo est une copie fixe\u00a0: la navigation est rejouée à partir de vos clics, sans exécuter ce script.',
    scriptThirdParty:
      'Script chargé depuis un autre site. Hors du site d’origine, il ne fonctionnerait pas, et la démo n’en a pas besoin.',
    widgetThirdParty:
      'Ajouté à la page par un script d’un autre site (discussion, cookies, aide). Dans la démo, il ne réagirait pas aux clics\u00a0: il est retiré. « Garder » le laisse affiché, sans effet.',
    scriptTracking:
      'Script de mesure d’audience. Dans une démo, il enverrait des données sur vos visiteurs à un tiers.',
    frameVideo:
      'Vidéo intégrée d’un fournisseur reconnu. Les vidéos intégrées ne sont pas encore reprises dans la démo\u00a0: le cadre est retiré.',
    frameMap:
      'Carte intégrée d’un fournisseur reconnu. Les cartes intégrées ne sont pas encore reprises dans la démo\u00a0: le cadre est retiré.',
    frameThirdParty:
      'Cadre qui charge une autre page à l’intérieur de la vôtre. Il exécuterait du code extérieur dans la démo\u00a0: il est retiré.',
    form: 'Le formulaire reste affiché, mais il n’envoie rien\u00a0: aucune donnée saisie dans la démo ne part vers le site d’origine.',
    pii: 'Donnée personnelle repérée sur la page, remplacée par une valeur fictive. « Garder » rétablit le texte d’origine dans la démo.',
    piiKept:
      'Vous gardez cette donnée\u00a0: le texte d’origine sera visible dans la démo. « Retirer » la remplace de nouveau.',
    linkExternal:
      'Lien vers un autre site, désactivé pour que le visiteur reste dans la démo. « Garder » le réactive\u00a0: le visiteur verra d’abord « Vous quittez la démo ».',
    linkKept:
      'Vous gardez ce lien\u00a0: dans la démo, le visiteur verra d’abord « Vous quittez la démo » et choisira de continuer ou non.',
    linkLocked:
      'Lien vers un autre site, désactivé. Il ne peut pas être gardé\u00a0: son adresse n’est pas sécurisée (http). Seuls les liens en https peuvent l’être.',
  },
  pageWhyReady: 'La page est copiée en entier. Elle pèse {{size}}, sous la limite de {{max}} par page.',
  pageWhyHeavy:
    '« {{title}} » pèse {{size}}, au-delà des {{max}} permis par page\u00a0: elle ne sera pas envoyée. Retirez-la, ou recapturez-la avec moins de contenu affiché.',
  // NUM-01 : espace insécable entre le nombre et l'unité
  size: '{{n}}\u00a0Mo',
  sizeKb: '{{n}}\u00a0Ko',
  pageN: '{{n}}. {{title}}',
  server: 'Le serveur applique les mêmes règles à l’envoi.',
  delete: 'Supprimer la capture',
  send: 'Envoyer',
  sending: 'Envoi… {{done}} sur {{total}}',
  sent: 'Envoyé. Ouverture de l’éditeur…',
  sendError: 'L’envoi a échoué. Réessayez.',
  nothing: 'Aucune page à vérifier.',
  noPageLeft: 'Il ne reste aucune page à envoyer.',
  cancel: 'Annuler',
  keepLinkTitle: 'Garder ce lien externe ?',
  keepLinkBody:
    '« {{label}} » mène à {{host}}. Dans la démo, le visiteur verra d’abord « Vous quittez la démo » et choisira de continuer ou non.',
  keepLinkOk: 'Garder le lien',
  deleteTitle: 'Supprimer la capture ?',
  deleteBody: 'Les pages seront effacées de ce navigateur. Rien n’a été envoyé.',
  deleteOk: 'Supprimer la capture',
  pageRemoved: '« {{title}} » est retirée de la démo.',
  undo: 'Annuler',
  srv_one: 'Démo envoyée. 1 élément gardé a été retiré par le serveur.',
  srv_other: 'Démo envoyée. {{n}} éléments gardés ont été retirés par le serveur.',
  srvLink: 'Lien « {{label}} » ({{host}})\u00a0: adresse signalée comme dangereuse.',
  openDemo: 'Ouvrir la démo',
};

export type VerifyStrings = typeof fr;
// D5 et D22 (16/12) : l'extension est en français seul, quelle que soit la langue du navigateur.
export const vs: VerifyStrings = fr;

/** Remplace {{clé}} par sa valeur. */
export const fmt = (t: string, v: Record<string, string | number> = {}) =>
  t.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k] ?? ''));

/** Pluriel : clé `_one` pour 1 (et 0 en français), `_other` sinon. */
export function plural(one: string, other: string, n: number, v: Record<string, string | number> = {}) {
  return fmt(n <= 1 ? one : other, { n, ...v });
}
