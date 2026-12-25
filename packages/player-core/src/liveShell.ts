/**
 * Lecture vivante : coque de la page rejouée et garde de ses cadres enfants (D16, lot A du 24/12, conception
 * docs/tech/vivant-scripts-et-cadres.md §4). Aucun script n'est bloqué. Règle tenue ici : un document ne s'ouvre
 * dans la démo que s'il porte la couche de compatibilité (LIVE_SHIM), ou s'il vient d'un lecteur vidéo ou d'une
 * carte admis.
 *  - la coque (buildLiveHost) : document intermédiaire, sans autre rôle, qui porte les règles « frame-src » et
 *    « object-src » (les navigateurs ne rangent pas tous les documents imbriqués sous la première), et
 *    « default-src » : données, styles, images, polices et médias viennent de la capture (blob:, data:), jamais du
 *    site d'origine (décisions du 25/12). Tous les scripts de la capture s'exécutent (D16) ; un script absent n'est pas
 *    demandé au site (à la suite d'un geste, la copie fixe prend la place : liveStuck.ts). Elle vaut pour la page
 *    vivante elle-même et, par héritage, pour les cadres qu'elle crée ;
 *  - la garde (LIVE_FRAMES), exécutée dans la couche : un cadre dont la page écrit le contenu (srcdoc) reçoit la
 *    couche en tête ; un cadre vers une adresse non admise reste vide, sans message d'erreur du navigateur.
 */
import { buildLiveSrcdoc, type LivePage } from './liveFrame';
import { FRAME_SANDBOX } from './htmlFrame';
import { FRAME_SOURCES } from './liveFrames';

// ───────────────────────── Coque ─────────────────────────

/**
 * Relais des messages entre la page vivante (son seul cadre) et le lecteur (son parent). Si la page quitte son
 * document, la règle l'arrête : le lecteur est prévenu ({ t: 'gone' }) et montre la copie
 * fixe (le navigateur ne dit pas vers quelle page elle allait).
 */
const HOST_SCRIPT = `(function () {
  var P = window.parent;
  addEventListener('message', function (e) {
    var page = window.frames[0];
    if (e.source === page) P.postMessage(e.data, '*');
    else if (e.source === P && page) page.postMessage(e.data, '*');
  });
  document.addEventListener('securitypolicyviolation', function (e) {
    if (e.effectiveDirective === 'frame-src') P.postMessage({ fd: 1, t: 'gone' }, '*');
  });
})();`;

/** Ressources permises à la page rejouée : celles de la capture, scripts compris. Les cadres vidéo et cartes admis gardent leur règle. */
export const LIVE_CSP =
  "default-src 'unsafe-inline' blob: data:; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; " +
  "connect-src blob: data:; object-src 'none'; " +
  `frame-src ${FRAME_SOURCES.join(' ')}`;

/** Valeur d'attribut entre apostrophes : le document contient surtout des guillemets (données en JSON). */
const attr = (v: string) => v.replace(/&/g, '&amp;').replace(/'/g, '&#39;');

/** Titre de la page (nom du cadre pour un lecteur d'écran), à défaut son adresse. */
function titleOf(page: LivePage): string {
  const raw = /<title[^>]*>([^<]*)<\/title/i.exec(page.html)?.[1]?.trim();
  if (raw) return raw.replace(/'/g, '&#39;');
  return attr(page.url);
}

/** Document à donner à l'iframe du lecteur (sandbox FRAME_SANDBOX) pour rejouer une page vivante. */
export async function buildLiveHost(page: LivePage): Promise<string> {
  const doc = await buildLiveSrcdoc(page);
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${LIVE_CSP}">` +
    '<meta http-equiv="x-dns-prefetch-control" content="off">' +
    '<meta name="referrer" content="no-referrer">' +
    '<style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style>' +
    `<script>${HOST_SCRIPT}</script></head><body>` +
    `<iframe sandbox="${FRAME_SANDBOX}" referrerpolicy="no-referrer" title='${titleOf(page)}' srcdoc='${attr(doc)}'></iframe>` +
    '</body></html>'
  );
}
