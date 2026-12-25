/**
 * Lecture vivante : un geste du visiteur attend un script du site absent de la capture (menu, écran chargé à la demande),
 * ou l'application n'a pas démarré, faute de l'un d'eux, et ses boutons ne font rien. Ces scripts ne sont jamais demandés
 * au site (liveShell.ts) : l'écran resterait figé. La page le dit, le lecteur montre la copie fixe de l'étape.
 */

/** Le script est demandé à la suite d'un geste : au plus ce délai après lui (ms). */
export const LIVE_GESTURE = 3000;
/** Délai laissé à la page pour réagir en changeant d'adresse, avant de la dire figée (ms). */
export const LIVE_STUCK_DELAY = 1500;

/**
 * Fonction (texte ES5, écrite dans LIVE_SHIM). Reçoit la lecture d'une adresse, les adresses des scripts capturés, l'origine
 * du site et le signalement ; rend { touch, leave, own }, à appeler à chaque geste, à chaque départ vers une autre
 * adresse et pour chaque script de la page.
 *  - script du site : même origine que la page, ou même dossier qu'un script capturé (application servie par un autre
 *    domaine). Celui d'un tiers (mesure d'audience, publicité) ne compte pas : la page marche sans lui ;
 *  - lien de préchargement, script gardé dans la capture : ne comptent pas, la page n'en attend rien ;
 *  - deux signes, car les navigateurs ne les donnent pas tous : refus de la règle de la coque, et « error » d'une balise ;
 *  - bouton sans effet : jugé seulement s'il manque un script du site. Sans effet : ni changement du document, ni texte
 *    affiché différent, depuis l'appui.
 */
export const LIVE_STUCK = `function (abs, urls, origin, tell) {
  var dirs = {}, kept = {}, at = 0, waits = 0, idle = 0, absent = false, moved = false, before = '', seen = null;
  function own(u) { var x = abs(u); if (x && /^https?:$/.test(x.protocol)) { kept[x.href] = 1; dirs[x.origin + x.pathname.replace(/[^/]*$/, '')] = 1; } }
  urls.forEach(own);
  function missing(u) {
    var x = u && abs(u);
    if (!x || !/^https?:$/.test(x.protocol) || kept[x.href]) return;
    if (x.origin !== origin && !dirs[x.origin + x.pathname.replace(/[^/]*$/, '')]) return;
    absent = true;
    if (!at || Date.now() - at > ${LIVE_GESTURE} || waits) return;
    waits = setTimeout(tell, ${LIVE_STUCK_DELAY});
  }
  document.addEventListener('securitypolicyviolation', function (e) {
    if (!/^script-src/.test(e.effectiveDirective || e.violatedDirective)) return;
    if (e.target && e.target.nodeName === 'LINK') return;
    missing(e.blockedURI);
  }, true);
  window.addEventListener('error', function (e) {
    if (e.target && e.target.nodeName === 'SCRIPT') missing(e.target.src);
  }, true);
  function shown() { return document.body ? document.body.innerText : ''; }
  function touch() {
    at = Date.now();
    if (!absent || idle) return;
    moved = false; before = shown();
    if (!seen) { seen = new MutationObserver(function () { moved = true; }); seen.observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); }
  }
  window.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button, [role=button], [role=tab], [role=menuitem], [aria-haspopup], [aria-expanded]');
    if (!b || !seen || idle) return;
    idle = setTimeout(function () { idle = 0; if (!moved && shown() === before) tell(); }, ${LIVE_STUCK_DELAY});
  }, true);
  return { touch: touch, leave: function () { clearTimeout(waits); clearTimeout(idle); waits = idle = at = 0; }, own: own };
}`;
