/**
 * Formes que la vraie base accepte pour une démo Sandbox et une page capturée, rejouées par les faux serveurs des tests :
 *  - `sandboxOk` : fonction SQL `sandbox_ok` (contrainte `demos_sandbox_check`) ;
 *  - `htmlMetaOk` : fonction SQL `html_meta_ok` (contrainte `steps_html_ok`).
 * Sans cela, une clé nouvelle passait tous les e2e et l'envoi échouait chez les utilisateurs.
 *
 * Les deux versions ne peuvent pas diverger en silence : `scripts/build-extension-html-meta.mjs` passe les mêmes cas limites
 * à ces fonctions et, par le test pgTAP qu'il écrit, à la base. Une règle changée en SQL se change aussi ici.
 * Une seule différence : les données fictives ont des identifiants courts (« s1 »), la base veut des UUID (`uuid: true`).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const objet = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const cles = (v, permises) => Object.keys(v).every((k) => permises.includes(k));
const absent = (v) => v === undefined;
/** Longueur en caractères, comme `char_length` (un emoji compte pour un). */
const long = (s) => [...s].length;
const texte = (v, max) => typeof v === 'string' && long(v) <= max;
const nombre = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
const liste = (v, max, ok) => Array.isArray(v) && v.length <= max && v.every(ok);

// ===== demos.sandbox =====
function sandboxOk(v, { uuid = false } = {}) {
  if (v === null || absent(v)) return true;
  if (!objet(v)) return false;
  const id = (x) => typeof x === 'string' && (uuid ? UUID.test(x) : x !== '');
  const adresse = (x, max) => texte(x, max) && /^https?:\/\/\S+$/.test(x);
  const page = (x) =>
    objet(x) &&
    cles(x, ['url', 'title', 'reason']) &&
    adresse(x.url, 2000) &&
    texte(x.title, 200) &&
    ['unchecked', '404', 'timeout'].includes(x.reason);
  const bool = (k) => absent(v[k]) || typeof v[k] === 'boolean';
  return (
    cles(v, [
      'start',
      'autoLink',
      'unlinked',
      'guide',
      'keyPages',
      'ignoredLinks',
      'guideSteps',
      'live',
      'skipped',
    ]) &&
    (absent(v.start) || v.start === null || id(v.start)) &&
    bool('autoLink') &&
    bool('guide') &&
    bool('live') &&
    (absent(v.unlinked) || v.unlinked === null || ['toast', 'none', 'highlight'].includes(v.unlinked)) &&
    (absent(v.keyPages) || liste(v.keyPages, 200, id)) &&
    (absent(v.ignoredLinks) ||
      liste(
        v.ignoredLinks,
        500,
        (x) => objet(x) && cles(x, ['url', 'from']) && adresse(x.url, 2048) && id(x.from),
      )) &&
    (absent(v.guideSteps) ||
      liste(
        v.guideSteps,
        30,
        (x) =>
          objet(x) &&
          cles(x, ['page', 'hotspot', 'advance']) &&
          id(x.page) &&
          id(x.hotspot) &&
          (absent(x.advance) || x.advance === null || ['click', 'next'].includes(x.advance)),
      )) &&
    (absent(v.skipped) || liste(v.skipped, 200, page))
  );
}

// ===== steps.html_meta =====
const COMPTEURS = [
  'scripts',
  'handlers',
  'frames',
  'forms',
  'externalLinks',
  'piiReplaced',
  'other',
  'dangerousLinks',
];
const securiteOk = (v) =>
  objet(v) &&
  Object.entries(v).every(([k, x]) =>
    COMPTEURS.includes(k)
      ? Number.isInteger(x) && x >= 0
      : k === 'analyzedAt'
        ? texte(x, 40)
        : k === 'safeBrowsing' && ['ok', 'unavailable'].includes(x),
  );
const scriptOk = (s) =>
  objet(s) &&
  cles(s, ['id', 'source', 'category', 'keep', 'bytes']) &&
  /^s[0-9]{1,4}$/.test(s.id ?? '') &&
  typeof s.keep === 'boolean' &&
  ['page', 'third', 'tracking'].includes(s.category) &&
  (absent(s.source) || texte(s.source, 200)) &&
  (absent(s.bytes) || nombre(s.bytes, 0, 3145728));
const vivantOk = (v) =>
  objet(v) &&
  cles(v, ['scripts', 'responses', 'unreplayed']) &&
  (absent(v.responses) || nombre(v.responses, 0, 300)) &&
  (absent(v.unreplayed) || nombre(v.unreplayed, 0, 100000)) &&
  (absent(v.scripts) || liste(v.scripts, 200, scriptOk));
const lienOk = (l) =>
  objet(l) &&
  cles(l, ['sel', 'href', 'label']) &&
  texte(l.sel, 500) &&
  l.sel !== '' &&
  texte(l.href, 2000) &&
  /^(https?:\/\/|mailto:$)/.test(l.href) &&
  (absent(l.label) || texte(l.label, 120));

function htmlMetaOk(v) {
  return (
    objet(v) &&
    cles(v, [
      'title',
      'url',
      'bytes',
      'viewport',
      'links',
      'blurred',
      'canvases',
      'security',
      'live',
      'liveSkip',
      'scroll',
    ]) &&
    (absent(v.title) || texte(v.title, 200)) &&
    (absent(v.url) || texte(v.url, 2000)) &&
    (absent(v.bytes) || nombre(v.bytes, 0, 10485760)) &&
    (absent(v.blurred) || typeof v.blurred === 'number') &&
    (absent(v.canvases) || typeof v.canvases === 'number') &&
    (absent(v.viewport) ||
      (objet(v.viewport) &&
        cles(v.viewport, ['w', 'h']) &&
        typeof v.viewport.w === 'number' &&
        typeof v.viewport.h === 'number')) &&
    (absent(v.links) || liste(v.links, 300, lienOk)) &&
    (absent(v.security) || securiteOk(v.security)) &&
    (absent(v.live) || vivantOk(v.live)) &&
    (absent(v.liveSkip) || v.liveSkip === 'masked') &&
    (absent(v.scroll) ||
      (objet(v.scroll) &&
        cles(v.scroll, ['x', 'y']) &&
        nombre(v.scroll.x, 0, 9999999) &&
        nombre(v.scroll.y, 0, 9999999)))
  );
}

/** Refus de la base (corps de la réponse 400), ou null si la ligne écrite est acceptée. */
function refusDeForme(table, ligne) {
  const contrainte =
    table === 'demos' && !sandboxOk(ligne.sandbox)
      ? 'demos_sandbox_check'
      : table === 'steps' && 'html_meta' in ligne && !htmlMetaOk(ligne.html_meta)
        ? 'steps_html_ok'
        : null;
  return (
    contrainte && {
      code: '23514',
      message: `new row for relation "${table}" violates check constraint "${contrainte}"`,
      details: null,
      hint: null,
    }
  );
}

module.exports = { sandboxOk, htmlMetaOk, refusDeForme };
