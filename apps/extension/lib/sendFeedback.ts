/**
 * Retour visuel de l'envoi sur les pages de vérification (docs/ux/specs/ext-lot-e, E13 et E14) : la jauge sur le
 * bord haut de la barre du bas, la durée minimale de l'état d'envoi, le message d'échec à gauche du bouton, et
 * les libellés « Réessayer » et « Envoyé ». La page garde la main sur son bouton (texte, état occupé).
 */
import './sendFeedback.css';
import { Check, CircleAlert, RotateCcw } from 'lucide';
import { h, icon } from './dom';

/** Durée minimale de l'état d'envoi : une réponse plus rapide attend, pour que le clic se voie. */
export const SEND_MIN_MS = 800;
/** La jauge d'un échec reste rouge 2 s, puis s'efface. */
const ERR_GAUGE_MS = 2000;
/** « Envoyé » reste affiché avant l'ouverture de la démo. */
const SENT_MS = 400;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

export interface SendFeedback {
  /** Début de l'envoi : jauge indéterminée, message d'échec retiré, début de la durée minimale. */
  begin(): void;
  /** Pages (ou part) arrivées : la jauge devient déterminée. */
  progress(done: number, total: number): void;
  /** Attend la fin de la durée minimale ; à appeler avant d'afficher le résultat. */
  settle(): Promise<void>;
  /** Échec : la jauge s'arrête où elle est, en rouge, puis s'efface. */
  failed(): void;
  /** Réussite : jauge pleine, puis le temps de lire « Envoyé ». */
  sent(): Promise<void>;
  /** Message d'échec à gauche du bouton, avec son action éventuelle ; null le retire. */
  error(text: string | null, act?: { label: string; run: () => void }): void;
  /** Contenu du bouton après un échec (icône et texte) et après une réussite. */
  retryLabel(text: string): HTMLElement;
  sentLabel(text: string): HTMLElement;
}

// ───────────────────────── Jauge ─────────────────────────

function gaugeIn(bar: HTMLElement, label: string): HTMLElement {
  const gauge = h(
    'div',
    {
      class: 'send-gauge',
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': '100',
    },
    h('i', {}),
  );
  gauge.hidden = true;
  bar.prepend(gauge);
  return gauge;
}

// ───────────────────────── Ensemble ─────────────────────────

/**
 * `bar` : la barre du bas (la jauge se pose sur son bord haut) ; `err` : l'élément `#send-err` de la page ;
 * `send` : le bouton d'envoi ; `actClass` : classes du bouton d'action de la page (« Se reconnecter »…).
 */
export function sendFeedback(o: {
  bar: HTMLElement;
  err: HTMLElement;
  send: HTMLButtonElement;
  gaugeLabel: string;
  actClass: string;
  /** Faux : la page montre déjà l'avancement dans sa barre (vidéo) ; la jauge n'est pas posée. */
  gauge?: boolean;
}): SendFeedback {
  const gauge = gaugeIn(o.gauge === false ? document.createElement('div') : o.bar, o.gaugeLabel);
  const fill = gauge.firstElementChild as HTMLElement;
  let started = 0;
  let out: ReturnType<typeof setTimeout> | undefined;
  const error: SendFeedback['error'] = (text, act) => {
    o.err.replaceChildren();
    o.err.hidden = !text;
    if (!text) {
      if (o.send.getAttribute('aria-describedby') === o.err.id) o.send.removeAttribute('aria-describedby');
      return;
    }
    o.err.append(icon(CircleAlert), h('span', {}, text));
    if (act) {
      const b = h('button', { type: 'button', class: `${o.actClass} send-err__act` }, act.label);
      b.addEventListener('click', act.run);
      o.err.append(b);
    }
    o.send.setAttribute('aria-describedby', o.err.id);
  };
  return {
    begin() {
      started = performance.now();
      clearTimeout(out);
      error(null);
      gauge.classList.remove('is-err', 'is-out');
      gauge.classList.add('is-indet');
      gauge.removeAttribute('aria-valuenow');
      fill.style.width = '';
      gauge.hidden = false;
    },
    progress(done, total) {
      const pct = total > 0 ? Math.round((Math.min(done, total) / total) * 100) : 0;
      gauge.classList.remove('is-indet');
      fill.style.width = `${pct}%`;
      gauge.setAttribute('aria-valuenow', String(pct));
    },
    settle: () => wait(SEND_MIN_MS - (performance.now() - started)),
    failed() {
      // Arrêtée où elle était : une jauge encore indéterminée garde son segment de 30 %
      if (gauge.classList.contains('is-indet')) {
        gauge.classList.remove('is-indet');
        fill.style.width = '30%';
      }
      gauge.classList.add('is-err');
      out = setTimeout(() => {
        gauge.classList.add('is-out');
        out = setTimeout(() => (gauge.hidden = true), 300);
      }, ERR_GAUGE_MS);
    },
    async sent() {
      gauge.classList.remove('is-indet');
      fill.style.width = '100%';
      gauge.setAttribute('aria-valuenow', '100');
      await wait(SENT_MS);
    },
    error,
    retryLabel: (text) => h('span', { class: 'send-lbl' }, icon(RotateCcw), text),
    sentLabel: (text) => h('span', { class: 'send-lbl' }, icon(Check), text),
  };
}
