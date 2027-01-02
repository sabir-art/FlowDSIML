import { isOne } from './plural';
/** EXT-02 §2 : chaînes de l'écran « Vérifier avant l'envoi » (capture HTML). FR par défaut. */
const fr = {
  title: 'Vérifier avant l’envoi',
  intro:
    'Votre démo est une copie fixe des pages, et la navigation est rejouée à partir de vos clics. Voici ce que TutoClick n’a pas copié ou a protégé. Vous n’avez rien à faire, sauf si vous voulez garder un élément.',
  name: 'Titre de la démo',
  nameDefault: 'Capture du {{date}}',
  nameMissing: 'Donnez un titre à la démo.',
  type: 'Type',
  // 0.4.26 : « Démo HTML » devient « Page interactive », avec une ligne d'aide par type
  guided: 'Page interactive',
  guidedHelp: 'Page interactive\u00a0: le visiteur suit vos étapes.',
  sandboxHelp: 'Sandbox\u00a0: le visiteur explore librement les pages capturées.',
  // Lot E (E10, docs/ux/specs/ext-lot-e §11) : la même capture, montrée de deux façons
  showAs: 'Montrer ces pages comme',
  showSandbox: 'Le visiteur explore librement',
  showGuided: 'Le visiteur suit vos étapes',
  showSame: 'Même capture dans les deux cas\u00a0: vous pouvez changer.',
  showFixed: 'Type de la démo',
  // 0.4.26 (P2-7) : les cartes techniques sont repliées derrière ce bouton ; ce qui est désactivé et peut être
  // gardé est dit au-dessus, pour que « Garder » ne soit pas caché sans le dire
  techDetails: 'Détails techniques',
  techLinks_one: '1 lien',
  techLinks_other: '{{n}} liens',
  techFrames_one: '1 contenu d’autres sites',
  techFrames_other: '{{n}} contenus d’autres sites',
  techOff_one: '{{what}} est désactivé. Vous pouvez le garder dans les détails techniques.',
  techOff_other: '{{what}} sont désactivés. Vous pouvez les garder dans les détails techniques.',
  techAnd: '{{a}} et {{b}}',
  // 0.4.30 (spec bulle-a-placer-0430 §2) : ce qui a été cliqué était caché sur la page copiée
  anchorNote_one:
    '1 étape sans bulle placée\u00a0: ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.',
  anchorNote_other:
    '{{n}} étapes sans bulle placée\u00a0: ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.',
  // 0.4.31 (spec extension-spa-0428-retours, texte de l'UX) : page trop lourde pour garder sa version rejouée
  liveHeavy_one:
    '1 page est trop lourde pour être rejouée (plus de 10\u00a0Mo)\u00a0: elle s’affichera telle qu’à la capture. Ses étapes restent cliquables.',
  liveHeavy_other:
    '{{n}} pages sont trop lourdes pour être rejouées (plus de 10\u00a0Mo)\u00a0: elles s’afficheront telles qu’à la capture. Leurs étapes restent cliquables.',
  // 0.4.31 (texte de l'UX, « Précisions 0.4.31 ») : page qui part sans version rejouée parce qu'une donnée masquée
  // resterait lisible dans le code du site, ou qu'une image floutée y resterait nette (règle du 25/12)
  liveMasked_one:
    '1 page ne sera pas rejouée\u00a0: une donnée masquée resterait lisible dans le code du site. Elle s’affichera telle qu’à la capture. Si la donnée est fictive, «\u00a0Garder\u00a0» permet de la rejouer.',
  liveMasked_other:
    '{{n}} pages ne seront pas rejouées\u00a0: des données masquées resteraient lisibles dans le code du site. Elles s’afficheront telles qu’à la capture. Si ces données sont fictives, «\u00a0Garder\u00a0» permet de les rejouer.',
  liveBlurred_one:
    '1 page ne sera pas rejouée\u00a0: une image floutée y resterait nette. Elle s’affichera telle qu’à la capture.',
  liveBlurred_other:
    '{{n}} pages ne seront pas rejouées\u00a0: des images floutées y resteraient nettes. Elles s’afficheront telles qu’à la capture.',
  // 0.4.34 (texte de l'UX) : images qui n'ont pas pu être copiées (serveur trop lent, refus)
  imagesMissing_one:
    '1 image n’a pas pu être copiée\u00a0: elle apparaîtra comme une zone grise. Recapturez la page si elle compte pour la démo.',
  imagesMissing_other:
    '{{n}} images n’ont pas pu être copiées\u00a0: elles apparaîtront comme des zones grises. Recapturez la page si elles comptent pour la démo.',
  // 0.4.29 : fichiers de code laissés hors de l'enregistrement vivant (limite de 200 par page, ou illisibles)
  codeLeft_one:
    '1 fichier de code du site n’est pas gardé\u00a0: au-delà de 200 par page, ils sont ignorés. Une partie de la page peut ne pas réagir.',
  codeLeft_other:
    '{{n}} fichiers de code du site ne sont pas gardés\u00a0: au-delà de 200 par page, ils sont ignorés. Une partie de la page peut ne pas réagir.',
  sandbox: 'Sandbox',
  // Ajout à une démo existante (décision UX du 19/12) : le mot « Sandbox » ne s'affiche que pour un Sandbox
  titleSteps: 'Vérifier les étapes',
  titlePages: 'Vérifier les pages',
  append: 'Destination\u00a0: pages ajoutées au Sandbox «\u00a0{{name}}\u00a0»',
  appendUnnamed: 'Destination\u00a0: pages ajoutées au Sandbox d’où vous avez lancé la capture',
  appendSteps: 'Destination\u00a0: ajout à «\u00a0{{name}}\u00a0», à la fin',
  appendStepsUnnamed: 'Destination\u00a0: ajout à la démo choisie, à la fin',
  addPages_one: 'Ajouter {{count}} page',
  addPages_other: 'Ajouter {{count}} pages',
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
    // r083 (spec ext-038-retours) : en mots simples, ce que voit le visiteur
    responsesWhy:
      'Pendant la capture, la page a demandé des informations au site (une liste, des résultats de recherche). Ces réponses sont rejouées dans la démo, avec des données fictives à la place des données personnelles. Rien n’est redemandé au site.',
    // D16 (spec sandbox-vivant-verification, introLive) : démo guidée et Sandbox
    intro:
      'Voici ce que contient votre démo, et ce que TutoClick a changé pour qu’elle se comporte comme le site sans rien publier de réel. Vous n’avez rien à faire, sauf si vous voulez garder un élément.',
    // r083 : bilan en trois cases, chiffre, nom simple, une ligne d'explication
    tilePages_one: 'page',
    tilePages_other: 'pages',
    tilePagesD_one: 'copiée telle que vous l’avez vue',
    tilePagesD_other: 'copiées telles que vous les avez vues',
    tileScripts_one: 'script',
    tileScripts_other: 'scripts',
    // 0.4.29 (spec extension-spa-0428-retours, P1-1) : l'extension ne sait pas si la page redémarrera dans le
    // lecteur ; le texte ne promet plus
    tileScriptsD_one:
      'gardé\u00a0: la démo essaiera de rejouer la page. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture.',
    tileScriptsD_other:
      'gardés\u00a0: la démo essaiera de rejouer la page. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture.',
    // Certaines pages partent sans version vivante (valeur masquée qui y resterait lisible) : texte UX du 25/12
    tileScriptsPartD_one:
      '{{kept}} pour 1 page sur {{n}}\u00a0: les autres s’afficheront telles qu’à la capture',
    tileScriptsPartD_other:
      '{{kept}} pour {{k}} pages sur {{n}}\u00a0: les autres s’afficheront telles qu’à la capture',
    // Accord avec le nombre de scripts : « 1 script gardé », « 3 scripts gardés »
    tileScriptsKept_one: 'gardé',
    tileScriptsKept_other: 'gardés',
    tileScriptsNoneD: 'les pages s’afficheront telles qu’à la capture',
    tilePii_one: 'donnée personnelle',
    tilePii_other: 'données personnelles',
    tilePiiD_one: 'remplacée par une donnée fictive, pour ne pas la publier',
    tilePiiD_other: 'remplacées par des données fictives, pour ne pas les publier',
    sumPlayed: 'Scripts rejoués',
    sumReplaced: 'Données remplacées',
    responsesState: 'Ce que le site a répondu pendant la capture (listes, résultats), rejoué dans la démo',
    responsesRead_one: '1 réponse lue par la page',
    responsesRead_other: '{{n}} réponses lues par la page',
    dataReplaced_one: '1 donnée remplacée',
    dataReplaced_other: '{{n}} données remplacées',
    noData: 'aucune donnée personnelle',
    // Lot 14 (décision UX du 20/12) : valeurs remplacées dans les données que la page a chargées, dites à part
    dataLoaded_one: 'Et 1 valeur dans les données chargées par la page, remplacée par précaution.',
    dataLoaded_other: 'Et {{n}} valeurs dans les données chargées par la page, remplacées par précaution.',
    piiState: 'Noms, e-mails, numéros… remplacés par des données fictives',
    formsState: 'Ils se remplissent comme sur le site\u202f; l’envoi est simulé, rien ne part',
    simulated: 'Simulé',
    whyForms:
      'Les formulaires réagissent comme sur le site, mais rien ne part\u00a0: la page reçoit un succès fictif, et aucune donnée saisie dans la démo n’est envoyée au site d’origine.',
    whyPii:
      'TutoClick a repéré ces données dans les pages et dans les réponses que la page a lues, et les a remplacées par des valeurs fictives. «\u00a0Garder\u00a0» rétablit le texte d’origine dans la démo.',
    framesTitle: 'Contenus d’autres sites',
    framesState: 'Vidéos, cartes, discussions intégrées\u00a0: un encadré les remplace dans la démo',
    frameStatus: 'Encadré',
    whyFrames:
      'Ces contenus viennent d’un autre site (une vidéo, une carte, une fenêtre de discussion). Dans la démo, un encadré les remplace\u00a0: ils ne se chargeraient pas hors du site d’origine.',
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
    externalLinks: 'Liens vers d’autres sites',
  },
  state: {
    pageScripts: 'Non copiés\u00a0: la démo n’en a pas besoin',
    widgets: 'Retirés\u00a0: ils ne réagiraient pas aux clics',
    trackingScripts: 'Non copiés\u00a0: ils mesurent l’audience du site',
    forms: 'Affichés, sans envoi',
    pii: 'Remplacées par des valeurs fictives',
    externalLinks: 'Visibles, mais ils ne s’ouvrent pas\u00a0: le visiteur reste dans la démo',
  },
  pagesReady: 'Prêtes à l’envoi',
  // Page quittée avant la fin de sa copie (docs/ux/specs/extension-page-non-copiee.md)
  pagesMissing_one: '1 page n’a pas été copiée',
  pagesMissing_other: '{{n}} pages n’ont pas été copiées',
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
  // Spec vivant-repli §6 et §10 : à partir de 21 valeurs d'une même colonne de tableau, une seule ligne
  columnRow: '{{n}} valeurs de la colonne «\u00a0{{column}}\u00a0»',
  columnRowNoHead: '{{n}} valeurs d’une même colonne de tableau',
  columnOnePage: 'sur cette page',
  columnPages: 'sur {{n}} pages',
  columnKeepAll: 'Tout garder',
  columnRemoveAll: 'Tout retirer',
  columnKeepAllOf: 'Tout garder\u00a0: {{name}}',
  columnRemoveAllOf: 'Tout retirer\u00a0: {{name}}',
  columnReplaced: 'Remplacées',
  columnKept: 'Gardées',
  columnPart_one: '{{k}} gardée sur {{n}}',
  columnPart_other: '{{k}} gardées sur {{n}}',
  columnWhy:
    'Ces valeurs viennent de la même colonne d’un tableau. TutoClick les remplace par des données fictives, par précaution. Gardez-les seulement si ce sont des données d’exemple.',
  columnSee: 'Voir les {{n}} valeurs',
  columnHide: 'Masquer les {{n}} valeurs',
  // Le filtre a trouvé des valeurs dans une colonne : elle se déplie et ne montre qu'elles
  columnFound_one: '{{k}} valeur trouvée sur {{n}}',
  columnFound_other: '{{k}} valeurs trouvées sur {{n}}',
  columnAskTitle: 'Garder les {{n}} valeurs\u00a0?',
  columnAskBody:
    'Elles seront envoyées et publiées telles quelles. Vérifiez qu’il s’agit de données d’exemple.',
  columnAskOk: 'Garder les {{n}} valeurs',
  // Fenêtre de confirmation (MODAL-01) : bouton Fermer de l'en-tête
  dialogClose: 'Fermer',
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
    disabled: 'Ne s’ouvre pas',
    kept: 'Gardé',
    ready: 'Prête',
    heavy: 'Trop lourde',
    missingBefore: 'Une page manque juste avant',
    // 0.4.30 (spec bulle-a-placer-0430 §2)
    anchor: 'Bulle à placer',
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
    // 0.4.29 (spec extension-spa-0428-retours, P1-1) : ne promet plus que la page réagira
    live: 'Les scripts des pages sont gardés\u00a0: dans la démo, menus, onglets et formulaires réagiront si la page redémarre. Sinon, elle s’affichera telle qu’à la capture.',
    pageScripts:
      'La démo est une copie fixe de la page. La navigation est rejouée à partir de vos clics, sans exécuter le code du site. Hors du site d’origine, ces scripts ne fonctionneraient pas de toute façon.',
    widgets:
      'Un script d’un autre site (discussion, cookies, aide) a ajouté ces éléments à la page. Dans la démo, ils ne réagiraient pas aux clics\u00a0: ils sont retirés. «\u00a0Garder\u00a0» les laisse affichés, sans effet.',
    trackingScripts:
      'Ces scripts mesurent l’audience du site d’origine. Dans une démo, ils enverraient des données sur vos visiteurs à des tiers\u00a0: ils ne sont jamais copiés.',
    frames:
      'Un cadre intégré charge une autre page à l’intérieur de la vôtre. Il est retiré, parce qu’il exécuterait du code extérieur dans la démo.',
    forms:
      'Les formulaires restent affichés, mais ils n’envoient rien\u00a0: aucune donnée saisie dans la démo ne part vers le site d’origine.',
    pii: 'TutoClick a repéré ces données sur la page et les a remplacées par des valeurs fictives avant de la copier. «\u00a0Garder\u00a0» rétablit le texte d’origine dans la démo.',
    externalLinks:
      'Ces liens mènent hors de votre démo. Ils restent visibles mais ne s’ouvrent pas, pour que le visiteur reste dans la démo. «\u00a0Garder\u00a0» les rend cliquables\u00a0: le visiteur verra d’abord «\u00a0Vous quittez la démo\u00a0».',
  },
  reasonWhy: {
    scriptInline:
      'Code écrit dans la page. La démo est une copie fixe\u00a0: la navigation est rejouée à partir de vos clics, sans exécuter ce code.',
    scriptSameSite:
      'Script du site. La démo est une copie fixe\u00a0: la navigation est rejouée à partir de vos clics, sans exécuter ce script.',
    scriptThirdParty:
      'Script chargé depuis un autre site. Hors du site d’origine, il ne fonctionnerait pas, et la démo n’en a pas besoin.',
    widgetThirdParty:
      'Ajouté à la page par un script d’un autre site (discussion, cookies, aide). Dans la démo, il ne réagirait pas aux clics\u00a0: il est retiré. «\u00a0Garder\u00a0» le laisse affiché, sans effet.',
    scriptTracking:
      'Script de mesure d’audience. Dans une démo, il enverrait des données sur vos visiteurs à un tiers.',
    frameVideo:
      'Vidéo intégrée d’un fournisseur reconnu. Les vidéos intégrées ne sont pas encore reprises dans la démo\u00a0: le cadre est retiré.',
    frameMap:
      'Carte intégrée d’un fournisseur reconnu. Les cartes intégrées ne sont pas encore reprises dans la démo\u00a0: le cadre est retiré.',
    frameThirdParty:
      'Cadre qui charge une autre page à l’intérieur de la vôtre. Il exécuterait du code extérieur dans la démo\u00a0: il est retiré.',
    form: 'Le formulaire reste affiché, mais il n’envoie rien\u00a0: aucune donnée saisie dans la démo ne part vers le site d’origine.',
    pii: 'Donnée personnelle repérée sur la page, remplacée par une valeur fictive. «\u00a0Garder\u00a0» rétablit le texte d’origine dans la démo.',
    piiKept:
      'Vous gardez cette donnée\u00a0: le texte d’origine sera visible dans la démo. «\u00a0Retirer\u00a0» la remplace de nouveau.',
    linkExternal:
      'Lien vers un autre site. Il reste visible mais ne s’ouvre pas, pour que le visiteur reste dans la démo. «\u00a0Garder\u00a0» le rend cliquable\u00a0: le visiteur verra d’abord «\u00a0Vous quittez la démo\u00a0».',
    linkKept:
      'Vous gardez ce lien\u00a0: dans la démo, le visiteur verra d’abord «\u00a0Vous quittez la démo\u00a0» et choisira de continuer ou non.',
    linkLocked:
      'Lien vers un autre site, qui ne s’ouvre pas dans la démo. Il ne peut pas être gardé\u00a0: son adresse n’est pas sécurisée (http). Seuls les liens en https peuvent l’être.',
  },
  pageWhyReady: 'La page est copiée en entier. Elle pèse {{size}}, sous la limite de {{max}} par page.',
  pageWhyMissingBefore:
    'La page ouverte juste avant celle-ci n’a pas été copiée, car le clic a eu lieu avant la fin de la copie. Pour l’ajouter, refaites ce passage et attendez la fin de la copie.',
  pageMissingAddress: 'Page manquante\u00a0: {{address}}',
  pageWhyHeavy:
    '«\u00a0{{title}}\u00a0» pèse {{size}}, au-delà des {{max}} permis par page\u00a0: elle ne sera pas envoyée. Retirez-la, ou recapturez-la avec moins de contenu affiché.',
  // NUM-01 : espace insécable entre le nombre et l'unité
  size: '{{n}}\u00a0Mo',
  sizeKb: '{{n}}\u00a0Ko',
  pageN: '{{n}}. {{title}}',
  server: 'Le serveur applique les mêmes règles à l’envoi.',
  delete: 'Supprimer la capture',
  send: 'Envoyer',
  // r082 : « Envoyer » répond dès le clic, avant le premier fichier.
  // 0.4.25 (P2-8) : un seul texte, dans le bouton : « Préparation… » puis « Envoi 1 sur 3… » (le compte commence à 1)
  preparing: 'Préparation…',
  sendingN: 'Envoi {{n}} sur {{total}}…',
  // Lecteurs d'écran : seulement les changements d'étape, pas chaque chiffre
  livePreparing: 'Préparation',
  liveSending: 'Envoi des pages',
  liveSent: 'Envoi terminé',
  // Lot E (docs/ux/specs/ext-lot-e §4.4)
  sent: 'Envoyé',
  gaugeLabel: 'Envoi de la démo',
  loading: 'Chargement de la capture',
  pickSpaceBar: 'Choisissez un autre espace pour cette démo.',
  pickSpaceSee: 'Voir',
  nothing: 'Aucune page à vérifier.',
  noPageLeft: 'Il ne reste aucune page à envoyer.',
  cancel: 'Annuler',
  keepLinkTitle: 'Garder ce lien externe ?',
  keepLinkBody:
    '«\u00a0{{label}}\u00a0» mène à {{host}}. Dans la démo, le visiteur verra d’abord «\u00a0Vous quittez la démo\u00a0» et choisira de continuer ou non.',
  keepLinkOk: 'Garder le lien',
  deleteTitle: 'Supprimer la capture ?',
  deleteBody: 'Les pages seront effacées de ce navigateur. Rien n’a été envoyé.',
  deleteOk: 'Supprimer la capture',
  pageRemoved: '«\u00a0{{title}}\u00a0» est retirée de la démo.',
  undo: 'Annuler',
  srv_one: 'Démo envoyée. 1 élément gardé a été retiré par le serveur.',
  srv_other: 'Démo envoyée. {{n}} éléments gardés ont été retirés par le serveur.',
  srvLink: 'Lien «\u00a0{{label}}\u00a0» ({{host}})\u00a0: adresse signalée comme dangereuse.',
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
  return fmt(isOne(n) ? one : other, { n, ...v });
}
