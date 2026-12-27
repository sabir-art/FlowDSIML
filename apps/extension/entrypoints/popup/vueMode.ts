import { DEBUGGER } from '@/lib/config';
import { strings } from '@/lib/i18n';

/**
 * Retours client 0.3.3 §2 (validé le 08/12, planche-2-vue-du-mode) : un clic sur un mode ouvre sa vue :
 * ← et le nom, la phrase et la page, la destination, les réglages utiles au mode, puis « Démarrer ».
 * Les réglages ne sont pas recopiés : les lignes des Réglages sont déplacées dans la vue le temps qu'elle est
 * ouverte, puis remises à leur place (mêmes interrupteurs, même mémorisation). Les aides qui ne faisaient que
 * nommer le mode (« Vidéo. », « Captures et HTML. ») disparaissent dans la vue.
 */
export type ModeKey = 'clicks' | 'html' | 'video' | 'sandbox';

/** Réglages de chaque mode, dans l'ordre de la planche (identifiants des contrôles des Réglages). */
export const MODE_ROWS: Record<ModeKey, string[]> = {
  clicks: ['auto-draft', 'size', 'follow', 'frame'],
  html: ['auto-draft', 'size', 'follow'],
  video: ['size', 'mic', 'webcam', 'live-mask'],
  sandbox: ['size', 'follow'],
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ligne d'un réglage : l'encadré de la rédaction automatique, sinon la ligne `.pr`. */
function rowOf(id: string): HTMLElement | null {
  const el = $(id);
  return el?.closest<HTMLElement>(id === 'auto-draft' ? '.ai-box' : '.pr') ?? null;
}

export interface ModeViewInfo {
  key: ModeKey;
  name: string;
  desc: string;
  icon: SVGElement;
  /** « Sur Page test · localhost:54400 », vide si la page n'a pas d'adresse. */
  page: string;
}

export function createModeView(opts: {
  /** Taille de l'onglet à repeindre (Mobile grisé hors captures d'écran). */
  onSizeContext: () => void;
  /** 0.4.25 : Chrome a bloqué le micro : la ligne Micro le dit avant le départ. */
  micBlocked: () => boolean;
}) {
  let current: ModeKey | null = null;
  /** Place d'origine de chaque ligne déplacée, et textes d'aide remplacés. */
  const homes = new Map<HTMLElement, Comment>();
  const helps = new Map<HTMLElement, { text: string; hidden: boolean }>();

  const setHelp = (id: string, text: string | null) => {
    const el = $(id);
    if (!el) return;
    if (!helps.has(el)) helps.set(el, { text: el.textContent ?? '', hidden: el.hidden });
    if (text === null) el.hidden = true;
    else el.textContent = text;
  };

  function restore() {
    for (const [row, mark] of homes) mark.replaceWith(row);
    homes.clear();
    for (const [el, h] of helps) {
      el.textContent = h.text;
      el.hidden = h.hidden;
      el.classList.remove('is-warn');
    }
    helps.clear();
  }

  function open(info: ModeViewInfo) {
    restore();
    current = info.key;
    $('mv-t').textContent = info.name;
    $('mv-desc').textContent = info.desc;
    $('mv-page').textContent = info.page;
    $('mv-page').hidden = !info.page;
    $('mv-icon').replaceChildren(info.icon);
    const ai = $('mv-ai');
    const prefs = $('mv-prefs');
    ai.replaceChildren();
    prefs.replaceChildren();
    for (const id of MODE_ROWS[info.key]) {
      const row = rowOf(id);
      if (!row) continue;
      const mark = document.createComment(`fd-row:${id}`);
      row.replaceWith(mark);
      homes.set(row, mark);
      (id === 'auto-draft' ? ai : prefs).append(row);
    }
    ai.hidden = !ai.children.length;
    // Aides propres à la vue : sans le nom du mode répété
    setHelp('follow-h', null);
    setHelp('webcam-h', null);
    setHelp('mic-h', opts.micBlocked() ? strings.micBlockedHelp : strings.micHelpMode);
    $('mic-h')?.classList.toggle('is-warn', opts.micBlocked());
    setHelp('live-mask-h', strings.blurHelpMode);
    // Captures d'écran : Mobile possible, pas d'aide (sans l'outil de débogage, l'aide de la fenêtre reste)
    if (info.key !== 'clicks') setHelp('size-h', strings.sizeHelpMobile);
    else if (DEBUGGER) setHelp('size-h', null);
    const video = info.key === 'video';
    $('mv-start-l').textContent = video ? strings.startVideo : strings.start;
    $('mv-start').classList.toggle('is-video', video);
    opts.onSizeContext();
  }

  function close() {
    restore();
    current = null;
    opts.onSizeContext();
  }

  return { open, close, current: () => current };
}
