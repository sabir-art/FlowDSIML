import { isOne } from './plural';
/** Chaînes de l'écran de vérification (clés extension.piiCheck.* de docs/ux/i18n, plus IBAN et identifiant). */
const fr = {
  // Revue du 31/12 (X2-05) : même titre sur les trois écrans de vérification
  pageTitle: 'Vérifier avant l’envoi',
  subtitle_one: '{{demo}} · {{count}} capture · rien n’a encore quitté votre navigateur',
  subtitle_other: '{{demo}} · {{count}} captures · rien n’a encore quitté votre navigateur',
  analyzing: 'Analyse des captures…',
  done: 'Analyse terminée',
  // Recette UX du lot 15 (24/12) : le bandeau suit l'état des détections, comme le bouton d'envoi.
  // « 2 détections · 1 sera floutée », « 2 détections · aucune ne sera floutée »
  summaryState: '{{detections}} · {{blurred}}',
  willBlur_one: '{{count}} sera masquée',
  willBlur_other: '{{count}} seront masquées',
  willBlurNone: 'aucune ne sera masquée',
  // 0.4.33 (spec ext-verification-une-capture, ajout du 28/12) : le bandeau rappelle de relire l'image ; la
  // consigne sur le décochage passe sous la liste des détections
  summaryHelp:
    'Regardez aussi l’image\u00a0: chaque cadre doit couvrir sa donnée. Glissez sur la capture pour masquer ce qui reste visible.',
  // 0.4.33 : zone agrandie parce que la page bougeait entre le clic et l'image ; l'auteur peut la réduire
  zoneGrown: 'Zone agrandie\u00a0: la page bougeait pendant la capture.',
  zoneGrownTarget: 'Elle couvre l’élément cliqué\u00a0: réduisez-la si besoin.',
  zoneReduced: 'Zone réduite à la main\u00a0: vérifiez que la donnée reste couverte.',
  zoneWiden: 'Rétablir la zone agrandie',
  zoneWidenName: 'Rétablir la zone agrandie\u00a0: {{type}}',
  // Aide de l'aperçu, quand une zone agrandie existe (texte validé par l'UX le 28/12)
  resizeHint:
    'Zone agrandie\u00a0: sélectionnez-la dans la liste, puis tirez un coin pour la réduire. Au clavier\u00a0: Maj + flèches resserre la zone dans le sens de la flèche, Maj + Alt + flèches va plus vite.',
  uncheckHint:
    'Décochez une détection seulement si ce n’est pas une donnée réelle (exemple fictif, libellé).',
  summaryHelpNone: 'Vérifiez qu’il s’agit bien de données fictives.',
  // 0.4.25 : rien ne part seul ; sans donnée repérée, la page le dit et attend « Envoyer »
  none: 'Aucune donnée repérée. Vérifiez vos captures, puis envoyez-les.',
  captureCount_one: '{{count}} détection',
  captureCount_other: '{{count}} détections',
  captureNone: 'Aucune détection',
  // Lot 15 (P7) : pastille d'une vignette
  blurredCount_one: '{{count}} zone masquée',
  blurredCount_other: '{{count}} zones masquées',
  captureN: 'Capture {{n}}',
  // 0.4.30 (spec bulle-a-placer-0430 §2) : ce qui a été cliqué était caché, la bulle sera placée dans l'éditeur
  anchorNote_one:
    '1 étape sans bulle placée\u00a0: ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.',
  anchorNote_other:
    '{{count}} étapes sans bulle placée\u00a0: ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.',
  anchorBadge: 'Bulle à placer',
  anchorThumb: 'Étape {{n}}, bulle à placer',
  capturesCount_one: '{{count}} capture',
  capturesCount_other: '{{count}} captures',
  captures: 'Captures',
  toggle: 'Masquer : {{type}}',
  blurAll: 'Tout masquer sur cette capture',
  addZone: 'Glissez sur la capture pour ajouter une zone.',
  legendBlur: 'Sera masquée',
  legendDetected: 'Détectée, non masquée',
  legendSelected: 'Sélectionnée',
  zoneBlurred: '{{type}}, masquée',
  zoneNotBlurred: '{{type}}, non masquée',
  notBlurredWarning_one:
    'Cette détection ne sera {{not}} masquée : {{types}}. Vérifiez qu’il s’agit bien d’une donnée fictive.',
  notBlurredWarning_other:
    'Ces détections ne seront {{not}} masquées : {{types}}. Vérifiez qu’il s’agit bien de données fictives.',
  not: 'pas',
  privacy: 'Détection faite dans votre navigateur : aucune image n’est envoyée avant votre validation.',
  cancel: 'Supprimer la capture',
  cancelConfirm: 'Supprimer la capture ? Les captures seront effacées de ce navigateur.',
  cancelYes: 'Effacer les captures',
  back: 'Revenir',
  send_one: 'Masquer et envoyer {{count}} capture',
  send_other: 'Masquer et envoyer {{count}} captures',
  // Lot 15 (P1) : rien à flouter, le bouton ne promet pas de floutage
  sendWait: 'Envoyer',
  sendPlain_one: 'Envoyer {{count}} capture',
  sendPlain_other: 'Envoyer {{count}} captures',
  // Revue des parcours (PX-01) : dit dès le clic, tant qu'aucune capture n'est partie
  preparing: 'Préparation de l’envoi…',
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
  const plural = typeof vars.count === 'number' ? (isOne(vars.count) ? '_one' : '_other') : '';
  const k = plural && `${key}${plural}` in rs ? `${key}${plural}` : key;
  const raw = (rs as unknown as Record<string, string>)[k] ?? key;
  return raw.replace(/{{(\w+)}}/g, (_, v: string) => String(vars[v] ?? ''));
}
