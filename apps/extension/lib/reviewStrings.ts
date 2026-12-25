/** Chaînes de l'écran de vérification (clés extension.piiCheck.* de docs/ux/i18n, plus IBAN et identifiant). */
const fr = {
  pageTitle: 'Vérifier les données avant l’envoi',
  subtitle_one: '{{demo}} · {{count}} capture · rien n’a encore quitté votre navigateur',
  subtitle_other: '{{demo}} · {{count}} captures · rien n’a encore quitté votre navigateur',
  // A4 : envoi automatique (aucune donnée repérée) : plus de « rien n'a encore quitté… », l'envoi a commencé
  subtitleAuto_one: '{{demo}} · {{count}} capture',
  subtitleAuto_other: '{{demo}} · {{count}} captures',
  autoSending: 'Aucune donnée personnelle repérée\u00a0: l’envoi a commencé.',
  // A4, envoi automatique arrêté par une erreur : le bandeau ne dit plus « l'envoi a commencé »
  autoStopped: 'L’envoi s’est arrêté. Rien d’autre n’a été envoyé après l’erreur.',
  autoStoppedAfter_one: 'L’envoi s’est arrêté après {{count}} image sur {{total}}.',
  autoStoppedAfter_other: 'L’envoi s’est arrêté après {{count}} images sur {{total}}.',
  autoRetry: 'Réessayer',
  // A4-b : pendant l'envoi automatique, les captures ne se modifient plus ici ; l'auteur peut arrêter l'envoi
  sendLocked:
    'L’envoi est en cours\u00a0: les captures ne peuvent plus être modifiées ici. Vous pourrez les reprendre dans l’éditeur.',
  stopSend: 'Arrêter l’envoi',
  resumeSend: 'Reprendre l’envoi',
  stoppedByYou: 'Vous avez arrêté l’envoi. Rien n’a été envoyé.',
  stoppedByYouAfter_one: 'Vous avez arrêté l’envoi après {{count}} image sur {{total}}.',
  stoppedByYouAfter_other: 'Vous avez arrêté l’envoi après {{count}} images sur {{total}}.',
  analyzing: 'Analyse des captures…',
  done: 'Analyse terminée',
  // Recette UX du lot 15 (24/12) : le bandeau suit l'état des détections, comme le bouton d'envoi.
  // « 2 détections · 1 sera floutée », « 2 détections · aucune ne sera floutée »
  summaryState: '{{detections}} · {{blurred}}',
  willBlur_one: '{{count}} sera floutée',
  willBlur_other: '{{count}} seront floutées',
  willBlurNone: 'aucune ne sera floutée',
  summaryHelp:
    'Décochez une détection seulement si ce n’est pas une donnée réelle (exemple fictif, libellé).',
  summaryHelpNone: 'Vérifiez qu’il s’agit bien de données fictives.',
  none: 'Aucune donnée personnelle détectée. Relisez quand même vos captures : la détection ne voit pas tout.',
  captureCount_one: '{{count}} détection',
  captureCount_other: '{{count}} détections',
  captureNone: 'Aucune détection',
  // Lot 15 (P7) : pastille d'une vignette
  blurredCount_one: '{{count}} zone floutée',
  blurredCount_other: '{{count}} zones floutées',
  captureN: 'Capture {{n}}',
  capturesCount_one: '{{count}} capture',
  capturesCount_other: '{{count}} captures',
  captures: 'Captures',
  toggle: 'Flouter : {{type}}',
  blurAll: 'Tout flouter sur cette capture',
  addZone: 'Glissez sur la capture pour ajouter une zone.',
  legendBlur: 'Sera floutée',
  legendDetected: 'Détectée, non floutée',
  legendSelected: 'Sélectionnée',
  zoneBlurred: '{{type}}, floutée',
  zoneNotBlurred: '{{type}}, non floutée',
  notBlurredWarning_one:
    'Cette détection ne sera {{not}} floutée : {{types}}. Vérifiez qu’il s’agit bien d’une donnée fictive.',
  notBlurredWarning_other:
    'Ces détections ne seront {{not}} floutées : {{types}}. Vérifiez qu’il s’agit bien de données fictives.',
  not: 'pas',
  privacy: 'Détection faite dans votre navigateur : aucune image n’est envoyée avant votre validation.',
  cancel: 'Annuler la capture',
  cancelConfirm: 'Annuler la capture ? Les captures seront effacées de ce navigateur.',
  cancelYes: 'Effacer les captures',
  back: 'Revenir',
  send_one: 'Flouter et envoyer {{count}} capture',
  send_other: 'Flouter et envoyer {{count}} captures',
  // Lot 15 (P1) : rien à flouter, le bouton ne promet pas de floutage
  sendPlain_one: 'Envoyer {{count}} capture',
  sendPlain_other: 'Envoyer {{count}} captures',
  sending: 'Envoi {{done}} sur {{total}}…',
  removeZone: 'Retirer la zone',
  empty: 'Aucune capture à vérifier.',
  types: {
    name: 'Nom',
    nir: 'N° de sécurité sociale',
    phone: 'Téléphone',
    email: 'E-mail',
    address: 'Adresse',
    birthdate: 'Date de naissance',
    iban: 'IBAN',
    identifier: 'Identifiant',
    zone: 'Zone masquée',
  },
};

// D5 et D22 (16/12) : l'extension est en français seul, quelle que soit la langue du navigateur.
export const rs = fr;

/** Interpolation {{x}} et pluriel _one / _other. */
export function tr(key: string, vars: Record<string, string | number> = {}): string {
  const plural = typeof vars.count === 'number' ? (vars.count === 1 ? '_one' : '_other') : '';
  const k = plural && `${key}${plural}` in rs ? `${key}${plural}` : key;
  const raw = (rs as unknown as Record<string, string>)[k] ?? key;
  return raw.replace(/{{(\w+)}}/g, (_, v: string) => String(vars[v] ?? ''));
}
