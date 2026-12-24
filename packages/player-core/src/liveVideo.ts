/**
 * Page vivante : vidéos (spec docs/ux/specs/vivant-video.md). Isolé, le lecteur d'un service vidéo ne démarre pas (il
 * demande un stockage) : la page montre un encart, et « Lire la vidéo » ouvre la vidéo par-dessus, dans le lecteur.
 * De la page au lecteur ne passe qu'un identifiant, jamais une adresse : le lecteur reconstruit la sienne (videoSrc).
 * Essais avec les vrais services : docs/tech/vivant-scripts-et-cadres.md.
 */
import { VIDEO_MARK, embedFrame } from '@flowdsiml/core';

// ───────────────────────── Identifiant et adresse ─────────────────────────

/** Identifiant YouTube, relu par la règle commune. */
export const isVideoId = (v: unknown): v is string =>
  typeof v === 'string' && v !== '' && embedFrame(`https://www.youtube-nocookie.com/embed/${v}`)?.id === v;

/** Vidéos annoncées au lecteur par page, au plus. */
export const MAX_VIDEOS = 20;

/** Seule adresse du cadre vidéo du lecteur, lancée tout de suite (la personne vient de cliquer) ; null : refusée. */
export function videoSrc(id: unknown): string | null {
  return isVideoId(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
}

// ───────────────────────── Encarts ─────────────────────────

const svg = (paths: string, filled = false) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

/**
 * Encart avec bouton (spec §2) : seul script, le nôtre. Le clic part vers la garde de la page, qui y joint
 * l'identifiant ; à la fermeture, le lecteur demande le retour du focus.
 */
export const VIDEO_NOTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Vidéo YouTube : lire par-dessus la page</title>
<style>html,body{margin:0;height:100%}body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#1f2937;color:#f9fafb;font:13px/1.4 system-ui,sans-serif;text-align:center;overflow:hidden}
svg{flex:none;width:40px;height:40px}button{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 16px;border:0;border-radius:999px;background:#fff;color:#111827;font:600 14px/1 system-ui,sans-serif;cursor:pointer}
button svg{width:16px;height:16px}button:hover{background:#e5e7eb}button:focus-visible{outline:2px solid #fff;outline-offset:3px}
@media (max-width:239px),(max-height:134px){body>svg,p,button span{display:none}button{width:44px;padding:0}}p{margin:0}
@media (max-width:119px),(max-height:59px){body{display:none}html{background:transparent}}</style></head>
<body>${svg('<path d="M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z"/><circle cx="12" cy="12" r="10"/>')}<p>Vidéo YouTube</p><button type="button" aria-label="Lire la vidéo YouTube" title="Lire la vidéo YouTube">${svg('<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>', true)}<span>Lire la vidéo</span></button>
<script>(function(){var b=document.querySelector('button');b.onclick=function(){parent.postMessage({fd:1,t:'video'},'*')};addEventListener('message',function(e){if(e.source===parent&&e.data&&e.data.fd===1&&e.data.t==='video-focus')b.focus()})})()</script></body></html>`;

/** Encart sans bouton (spec §3) : même gabarit que « Contenu externe non affiché dans la démo ». */
export const VIDEO_OFF_NOTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Vidéo non disponible dans la démo</title>
<style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;gap:8px;background:#eceef1;color:#4b5563;font:13px/1.4 system-ui,sans-serif;text-align:center;padding:8px;box-sizing:border-box}
svg{flex:none;width:20px;height:20px}@media (max-width:239px){span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}
@media (max-width:119px),(max-height:59px){body{display:none}html{background:transparent}}</style></head>
<body>${svg('<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2"/><path d="m2 2 20 20"/>')}<span>Vidéo non disponible dans la démo</span></body></html>`;

// ───────────────────────── Copie fixe ─────────────────────────

const MARK = new RegExp(`<iframe ${VIDEO_MARK}(?:="")?((?: [a-z]+="[^"<>]*")*)></iframe>`, 'g');
const NOTE_SRCDOC = VIDEO_OFF_NOTE.replace(/&/g, '&amp;').replace(/'/g, '&#39;');

/**
 * Copie fixe (spec vivant-video §8) : le même encart sans bouton, à la place de chaque vidéo marquée au nettoyage. Le clic
 * le traverse : il va à l'élément de la page, comme sur une image.
 */
export function withVideoNotes(html: string): string {
  return html.replace(
    MARK,
    (_m, attrs: string) =>
      `<iframe ${VIDEO_MARK}=""${attrs} title="Vidéo non disponible dans la démo" sandbox="" tabindex="-1" srcdoc='${NOTE_SRCDOC}'></iframe>`,
  );
}
/** Sans la bordure en relief qu'un navigateur donne à un cadre, sauf si la page en dessine une. */
export const MARK_STYLE = `<style>:where(iframe[${VIDEO_MARK}]){border:0}iframe[${VIDEO_MARK}]{pointer-events:none!important}</style>`;
