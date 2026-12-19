import {
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Files,
  Send,
  Shield,
  Square,
  X,
  type IconNode,
} from 'lucide';
import { barIcon } from './captureBar';
import { strings as s, tr } from './i18n';
import { PASS_MAX, reasonsOf, siteNameOf, titlesOf, type SitePage, type SiteSummary } from './linkedPages';
import { badgeOf, type Series } from './linkedSeries';
import type { RiskReason } from '@flowdsiml/core';
import { shadowControlsCss } from '@flowdsiml/ui/shadow';

/**
 * Pages liées, variante B « le résumé d'abord » (spec sandbox-v2-pages-liees du 30/11). Bouton « Autres
 * pages » de la barre du Sandbox, avec son badge, et son panneau au-dessus de la barre : Résumé, Choisir
 * les pages, Terminé, Arrêté, Erreur, Vide. Pendant une série, le bouton laisse la place à la
 * jauge « Page i sur n · titre » et à « Arrêter ». Les titres viennent du site capturé : tout le texte est
 * posé par textContent, jamais en HTML.
 */
export const LINKED_CSS = `
  .lk-btn .bdg{min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#a3195b;color:#fff;
    font:700 11px/18px system-ui,sans-serif;text-align:center;font-variant-numeric:tabular-nums}
  .lk-run{display:flex;align-items:center;gap:8px;min-width:0}
  .lk-run .g{width:96px;height:6px;flex:none;border-radius:999px;background:var(--fdb-pill);overflow:hidden}
  .lk-run .g i,.lk .g i{display:block;height:100%;border-radius:inherit;background:var(--fdb-fin-bg)}
  .lk-run .t{min-width:0;max-width:220px;overflow:hidden;text-overflow:ellipsis}
  .lk{position:absolute;bottom:56px;left:50%;transform:translateX(-50%);box-sizing:border-box;
    width:400px;max-width:calc(100vw - 32px);max-height:min(560px,calc(100vh - 96px));display:flex;flex-direction:column;
    border-radius:16px;background:var(--fdb-bg);color:var(--fdb-fg);box-shadow:var(--fdb-shadow);
    font:400 13.5px/1.45 system-ui,sans-serif;white-space:normal}
  .lk-h{display:flex;align-items:flex-start;gap:8px;padding:14px 12px 10px 16px}
  .lk-h div{flex:1;min-width:0}
  .lk-h h2{outline:none;margin:0;font-size:15px;font-weight:700;line-height:1.3}
  .lk-h p{margin:2px 0 0;color:var(--fdb-muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lk-b{flex:1;min-height:0;overflow:auto;padding:0 16px 12px;display:grid;gap:10px;align-content:start}
  .lk-f{display:grid;gap:8px;padding:12px 16px 14px;border-top:1px solid var(--fdb-line)}
  .lk p{margin:0}
  .lk b{font-weight:700}
  .lk button{box-sizing:border-box;font:inherit;color:inherit;cursor:pointer}
  ${shadowControlsCss('.lk')}
  .lk .x{width:32px;height:32px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:999px;
    background:var(--fdb-ctl)}
  .lk .x:hover{background:var(--fdb-ctl-hover)}
  .lk .pri,.lk .sec{height:40px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 16px;
    border:0;border-radius:999px;font-weight:600}
  .lk .pri{background:var(--fdb-fin-bg);color:var(--fdb-fin-fg)}
  .lk .pri:hover:enabled{background:var(--fdb-fin-hover)}
  .lk .sec{background:var(--fdb-ctl)}
  .lk .sec:hover{background:var(--fdb-ctl-hover)}
  .lk .lnk{justify-self:center;display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 8px;border:0;
    border-radius:8px;background:none;font-weight:600;text-decoration:underline}
  .lk .help{color:var(--fdb-muted);font-size:12.5px;text-align:center}
  .lk .row{display:flex;gap:8px}
  .lk .row > *{flex:1}
  .lk .ln{display:grid;gap:6px}
  .lk .ln > button{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:4px 6px;border:0;
    border-radius:8px;background:none;color:var(--fdb-muted);font-size:12.5px;text-align:left}
  .lk .ln > button:hover{background:var(--fdb-ctl)}
  .lk .ln > button span{flex:1}
  .lk .ln ul{margin:0 0 4px 30px;padding:0;color:var(--fdb-muted);font-size:12.5px}
  .lk .list-h{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700}
  .lk .list-h button{border:0;background:none;padding:4px 6px;border-radius:8px;font-weight:600;text-decoration:underline}
  .lk ul.pick{list-style:none;margin:0;padding:0;display:grid}
  .lk ul.pick label{display:flex;align-items:center;gap:10px;min-height:40px;padding:0 6px;border-radius:8px;cursor:pointer}
  .lk ul.pick label:hover{background:var(--fdb-ctl)}
  .lk ul.pick span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lk .g{height:6px;border-radius:999px;background:var(--fdb-pill);overflow:hidden}
  .lk .ok{color:#3fb26d}
  .lk .ko{color:#f0525a}
  .lk .st{display:flex;gap:10px;align-items:flex-start}
  .lk .st svg{margin-top:2px}
  /* Sous 600 px : la barre ne garde que le point, « Autres pages », Pause et Terminer */
  @media (max-width:599px){
    .bar .nm,.bar .pill,.bar .cap,.bar .tgt,.lk-run .t{display:none!important}
    .bar{padding-left:12px}
  }
`;

export interface LinkedInfo {
  summary: SiteSummary;
  series: Series | null;
  pages: number;
  /** Titres des pages déjà copiées (nom du site). */
  titles: string[];
  /** Noms des pages déjà dans la démo (ligne repliable « déjà dans votre démo »). */
  captured?: string[];
}

type View = 'summary' | 'choose';
const REASON_NAMES = (): Record<RiskReason, string> => ({
  logout: s.lkReason_logout,
  delete: s.lkReason_delete,
  unsubscribe: s.lkReason_unsubscribe,
  external: s.lkReason_external,
  email: s.lkReason_email,
  file: s.lkReason_file,
});

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: Array<Node | string | null | false>
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) if (k) e.append(k);
  return e;
}
const icon = (n: IconNode, size = 16) => barIcon(n, size);
const bold = (t: string) => el('b', {}, t);

/** Nom du site de la page ouverte (ordre de `siteNameOf`), avec les titres des pages déjà copiées. */
export function siteName(titles: string[]): string {
  const meta = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content;
  return siteNameOf({
    og: meta('meta[property="og:site_name"]'),
    app: meta('meta[name="application-name"]'),
    titles,
    host: location.hostname,
  });
}

/**
 * Câble le bouton « Autres pages » (dans `slot`) et son panneau. `onReview` : même action que Terminer.
 */
export function wireLinked(
  root: ShadowRoot,
  o: {
    slot: HTMLElement;
    send: <T>(m: { type: string; [k: string]: unknown }) => Promise<T | null>;
    onReview: () => void;
  },
) {
  let info: LinkedInfo | null = null;
  let view: View = 'summary';
  let open = false;
  /** Pages décochées dans « Choisir les pages » (par adresse), gardées tant que la page est ouverte. */
  const off = new Set<string>();
  const openCats = new Set<string>();

  const btn = el('button', { type: 'button', class: 'lk-btn', 'aria-expanded': 'false' });
  const bdg = el('span', { class: 'bdg' });
  // Libellé dans un span : la barre le masque à l'œil en fenêtre étroite, le nom accessible reste
  btn.title = s.lkButton;
  // L'espace sépare le libellé du compteur dans le nom accessible (« Autres pages 3 »)
  btn.append(icon(Files), el('span', { class: 'lb' }, s.lkButton), ' ', bdg);
  // Série en cours : jauge, « Page i sur n · titre », Arrêter (annoncé une fois par page)
  const run = el('span', { class: 'lk-run' });
  const gauge = el('span', { class: 'g', role: 'progressbar', 'aria-valuemin': '0' }, el('i'));
  const runT = el('span', { class: 't', role: 'status' });
  const stop = el('button', { type: 'button', class: 'lk-stop' });
  stop.append(icon(Square, 14), s.lkStop);
  run.append(gauge, runT, stop);
  o.slot.replaceChildren(btn, run);

  const panel = el('div', { class: 'lk', role: 'dialog', 'aria-label': s.lkTitle, hidden: '' });
  root.append(panel);

  const todo = () => info?.summary.todo ?? [];
  const checked = () => todo().filter((p) => !off.has(p.url));
  const unchecked = () => todo().filter((p) => off.has(p.url));

  let acknowledged = false;
  function close(focus = true) {
    // Fermé sur l'état Terminé : la fois suivante, le panneau rouvre sur le résumé (nouvelles pages)
    if (info?.series?.status === 'done') acknowledged = true;
    open = false;
    paintBar();
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focus) btn.focus();
  }
  /** `title` : ouverture automatique (fin de série), le focus va sur le titre, sans anneau. */
  function show(to: 'x' | 'title' = 'x') {
    open = true;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    render();
    panel.querySelector<HTMLElement>(to === 'title' ? 'h2' : '.x')?.focus();
  }
  btn.onclick = () => (open ? close() : show());
  stop.onclick = async () => {
    const st = await o.send<{ series?: Series | null }>({ type: 'fd:linked-stop' });
    if (info && st) info.series = st.series ?? null;
    paintBar();
    show();
  };
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });

  async function act(type: string, extra: Record<string, unknown> = {}) {
    const st = await o.send<{ series?: Series | null }>({ type, ...extra });
    if (info && st) info.series = st.series ?? null;
    paintBar();
    if (info?.series?.status === 'running') close(false);
    else render();
  }

  function paintBar() {
    const sr = info?.series;
    const running = sr?.status === 'running';
    btn.hidden = running;
    run.hidden = !running;
    if (running && sr) {
      const cur = sr.queue[sr.i];
      const t = tr('lkBar', { i: sr.i + 1, n: sr.queue.length, title: cur?.title ?? '' });
      runT.textContent = t;
      runT.title = t;
      gauge.setAttribute('aria-valuemax', String(sr.queue.length));
      gauge.setAttribute('aria-valuenow', String(sr.i));
      (gauge.firstElementChild as HTMLElement).style.width = `${Math.round((sr.i / sr.queue.length) * 100)}%`;
    }
    // Terminé (pas encore refermé) : compteur de pages à jour, pas de badge (spec §2.3)
    const n = sr?.status === 'done' && sr.queue.length && !acknowledged ? 0 : badgeOf(sr, checked().length);
    bdg.textContent = String(n);
    bdg.hidden = !n || running;
    // Pas d'aria-label : le nom vient du contenu (« Autres pages », puis le compteur s'il est affiché), donc
    // il contient toujours le texte visible (axe label-content-name-mismatch)
  }

  // ----- Panneau -----
  function head() {
    const h = el('div', { class: 'lk-h' });
    const x = el('button', { type: 'button', class: 'x', 'aria-label': s.lkClose, title: s.lkClose });
    x.append(icon(X));
    x.onclick = () => close();
    h.append(
      el('div', {}, el('h2', { tabindex: '-1' }, s.lkTitle), el('p', {}, siteName(info?.titles ?? []))),
      x,
    );
    return h;
  }
  function primary(label: string, onClick: () => void, ic: IconNode = Files) {
    const b = el('button', { type: 'button', class: 'pri' });
    b.append(icon(ic), label);
    b.onclick = onClick;
    return b;
  }
  function secondary(label: string, onClick: () => void) {
    const b = el('button', { type: 'button', class: 'sec' }, label);
    b.onclick = onClick;
    return b;
  }
  /** Ligne repliable (pages déjà dans la démo, liens ignorés) : elle liste ses pages, sans autre action. */
  function fold(key: string, ic: IconNode, text: string, items: string[]) {
    const wrap = el('div', { class: 'ln' });
    const b = el('button', { type: 'button', 'aria-expanded': String(openCats.has(key)) });
    b.append(icon(ic, 14), el('span', {}, text), icon(openCats.has(key) ? ChevronUp : ChevronDown, 14));
    b.onclick = () => {
      if (openCats.has(key)) openCats.delete(key);
      else openCats.add(key);
      render();
      panel.querySelector<HTMLElement>(`[data-k="${key}"] > button`)?.focus();
    };
    wrap.dataset.k = key;
    wrap.append(b);
    if (openCats.has(key)) wrap.append(el('ul', {}, ...items.map((t) => el('li', {}, t))));
    return wrap;
  }
  function captureButton() {
    const n = Math.min(PASS_MAX, checked().length);
    const b = primary(
      tr('lkCapture', { n }, n),
      () => void act('fd:linked-start', { checked: checked(), unchecked: unchecked() }),
    );
    b.classList.add('go');
    if (!n) b.disabled = true;
    return b;
  }
  function limitLine() {
    const r = checked().length - PASS_MAX;
    return r > 0 ? el('p', { class: 'help lim' }, tr('lkLimit', { r })) : null;
  }

  function render() {
    if (!open || !info) return;
    const sum = info.summary;
    const sr = info.series;
    const body = el('div', { class: 'lk-b' });
    const foot = el('div', { class: 'lk-f' });
    const already = sum.already
      ? fold('already', CircleCheck, tr('lkAlready', { n: sum.already }, sum.already), info.captured ?? [])
      : null;
    const ignored = sum.ignored.length
      ? fold(
          'ignored',
          Shield,
          tr(
            'lkIgnored',
            { n: sum.ignored.length, reasons: reasonsOf(sum.ignored, REASON_NAMES()) },
            sum.ignored.length,
          ),
          sum.ignored.map((i) => `${i.title} · ${REASON_NAMES()[i.reason]}`),
        )
      : null;

    // Pas d'état « En cours » : le panneau se ferme au départ de la série (recette dd65b68)
    if (sr?.status === 'done' && sr.queue.length && !acknowledged) {
      body.append(
        el(
          'div',
          { class: 'st' },
          icon(CircleCheck, 18),
          el(
            'div',
            {},
            el('p', {}, bold(tr('lkDone', { k: sr.passAdded }, sr.passAdded))),
            el('p', { class: 'help' }, tr('lkDoneHelp', { t: info.pages }, info.pages)),
          ),
        ),
      );
      (body.querySelector('.st svg') as SVGElement).classList.add('ok');
      if (sr.rest.length)
        foot.append(
          secondary(tr('lkNext', { r: sr.rest.length }, sr.rest.length), () => void act('fd:linked-next')),
        );
      foot.append(primary(s.lkReview, o.onReview, Send));
    } else if (sr?.status === 'stopped') {
      const r = sr.queue.length - sr.i;
      body.append(
        el('p', {}, bold(tr('lkStopped', { k: sr.passAdded }, sr.passAdded))),
        el('p', { class: 'help' }, tr('lkStoppedHelp', { r }, r)),
      );
      foot.append(
        el(
          'div',
          { class: 'row' },
          secondary(s.lkResume, () => void act('fd:linked-resume')),
          primary(s.lkReview, o.onReview, Send),
        ),
      );
    } else if (sr?.status === 'error') {
      const e = sr.failed.length;
      const f = sr.failed[0]!;
      const msg =
        e === 1
          ? tr('lkError_one', {
              title: f.title,
              reason: f.reason === '404' ? s.lkReason404 : s.lkReasonTimeout,
            })
          : tr('lkError_other', { e });
      const st = el(
        'div',
        { class: 'st' },
        icon(CircleAlert, 18),
        el('p', {}, bold(tr('lkErrorAdded', { k: sr.passAdded }, sr.passAdded)), ' ', msg),
      );
      (st.firstChild as SVGElement).classList.add('ko');
      body.append(st);
      if (e > 1)
        body.append(
          fold(
            'failed',
            CircleAlert,
            s.lkChoose,
            sr.failed.map((x) => `${x.title} · ${x.reason === '404' ? s.lkReason404 : s.lkReasonTimeout}`),
          ),
        );
      foot.append(
        el(
          'div',
          { class: 'row' },
          secondary(s.lkRetry, () => void act('fd:linked-retry')),
          primary(s.lkReview, o.onReview, Send),
        ),
      );
    } else if (!sum.todo.length) {
      body.append(
        el('p', {}, bold(s.lkEmpty)),
        el('p', { class: 'help', style: 'text-align:left' }, s.lkEmptyHelp),
      );
      if (already) body.append(already);
      if (ignored) body.append(ignored);
    } else if (view === 'summary') {
      const n = sum.todo.length;
      const titles = titlesOf(
        sum.todo.map((p) => p.title),
        s.lkAnd,
        (list, k) => tr('lkAndMore', { list, k }, k),
      );
      body.append(el('p', { class: 'sum' }, bold(tr('lkFound', { n }, n)), `\u202f: ${titles}.`));
      if (already) body.append(already);
      if (ignored) body.append(ignored);
      const choose = el('button', { type: 'button', class: 'lnk' }, s.lkChoose);
      choose.onclick = () => {
        view = 'choose';
        render();
        panel.querySelector<HTMLElement>('ul.pick input')?.focus();
      };
      foot.append(
        captureButton(),
        ...([limitLine()].filter(Boolean) as Node[]),
        choose,
        el('p', { class: 'help' }, s.lkHelp),
      );
    } else {
      const all = todo();
      const none = all.every((p) => off.has(p.url));
      const toggle = el('button', { type: 'button' }, off.size ? s.lkCheckAll : s.lkUncheckAll);
      toggle.onclick = () => {
        if (off.size) off.clear();
        else for (const p of all) off.add(p.url);
        paintBar();
        render();
        panel.querySelector<HTMLElement>('.list-h button')?.focus();
      };
      const list = el(
        'ul',
        { class: 'pick' },
        ...all.map((p: SitePage) => {
          const cb = el('input', { type: 'checkbox' });
          cb.checked = !off.has(p.url);
          cb.onchange = () => {
            if (cb.checked) off.delete(p.url);
            else off.add(p.url);
            paintBar();
            const go = panel.querySelector<HTMLButtonElement>('.go');
            const fresh = captureButton();
            go?.replaceWith(fresh);
            const need = panel.querySelector<HTMLElement>('.need');
            if (need) need.hidden = checked().length > 0;
            const lim = panel.querySelector('.lim');
            const nl = limitLine();
            if (lim && nl) lim.replaceWith(nl);
            else if (lim) lim.remove();
            else if (nl) fresh.after(nl);
            toggle.textContent = off.size ? s.lkCheckAll : s.lkUncheckAll;
          };
          return el('li', {}, el('label', {}, cb, el('span', { title: p.title }, p.title)));
        }),
      );
      body.append(el('div', { class: 'list-h' }, el('span', {}, s.lkChoose), toggle), list);
      const back = el('button', { type: 'button', class: 'lnk' });
      back.append(icon(ChevronUp, 14), s.lkBack);
      back.onclick = () => {
        view = 'summary';
        render();
        panel.querySelector<HTMLElement>('.lnk')?.focus();
      };
      const need = el('p', { class: 'help need' }, s.lkNeedOne);
      need.hidden = !none;
      foot.append(captureButton(), need, ...([limitLine()].filter(Boolean) as Node[]), back);
    }
    panel.replaceChildren(head(), body, ...(foot.childNodes.length ? [foot] : []));
  }

  async function refresh(): Promise<LinkedInfo | null> {
    info = await o.send<LinkedInfo>({ type: 'fd:linked-info' });
    // Une adresse décochée qui n'est plus proposée (capturée depuis) sort de la sélection
    for (const u of [...off]) if (!todo().some((p) => p.url === u)) off.delete(u);
    paintBar();
    // Fin d'une série (terminée, arrêtée, en erreur) : le panneau s'ouvre sur son état
    const st = info?.series?.status;
    if ((st === 'done' && info?.series?.queue.length) || st === 'error' || st === 'stopped') {
      if (!open && !panel.dataset.shown) {
        panel.dataset.shown = '1';
        show('title');
      }
    } else render();
    return info;
  }
  paintBar();
  return { refresh };
}
