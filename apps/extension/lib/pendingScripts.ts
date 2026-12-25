/**
 * Fichiers de code encore en route (banc du 25 décembre, application de gestion réelle) : une application peut
 * demander son gros fichier de code une fois la page chargée. Tant qu'il n'est pas arrivé, la page n'a que son
 * gabarit brut ; une copie prise à ce moment serait vide. La capture attend donc aussi ces fichiers.
 *
 * Un script compte comme « en route » s'il a une adresse, que le navigateur n'a pas encore noté la fin de son
 * chargement (liste `performance`), qu'il n'a signalé ni arrivée ni échec, et qu'on le voit depuis moins de
 * `WAIT_MS` (le plafond d'attente de la capture) : un fichier bloqué ou perdu ne la retient jamais plus longtemps.
 */
const WAIT_MS = 5000;

export function watchScripts(
  doc: Document,
  perf: Pick<Performance, 'getEntriesByName'> = performance,
  now: () => number = Date.now,
): () => boolean {
  const done = new WeakSet<Element>();
  const seen = new WeakMap<Element, number>();
  // « load » et « error » d'un script ne remontent pas, mais se captent à la descente
  const settle = (e: Event) => {
    if (e.target instanceof Element && e.target.localName === 'script') done.add(e.target);
  };
  doc.addEventListener('load', settle, true);
  doc.addEventListener('error', settle, true);
  return () => {
    const t = now();
    for (const el of doc.querySelectorAll<HTMLScriptElement>('script[src]')) {
      if (done.has(el)) continue;
      const src = el.src;
      if (!/^https?:/i.test(src) || perf.getEntriesByName(src).length) {
        done.add(el);
        continue;
      }
      const first = seen.get(el) ?? t;
      seen.set(el, first);
      if (t - first < WAIT_MS) return true;
      done.add(el);
    }
    return false;
  };
}

/**
 * Page encore vide : son application n'a rien affiché (gabarit brut). Aucun texte lisible et presque aucun élément
 * affiché, hors l'interface de l'extension. Une page vraiment vide retient la capture jusqu'au plafond d'attente,
 * pas plus.
 */
export function pageEmpty(doc: Document): boolean {
  const body = doc.body;
  if (!body) return true;
  let text = 0;
  let boxes = 0;
  const walker = doc.createTreeWalker(body, 1 /* NodeFilter.SHOW_ELEMENT */);
  for (let el = walker.nextNode() as Element | null; el; el = walker.nextNode() as Element | null) {
    if (el.closest('[data-fd-ui]') || /^(script|style|noscript|template|link|meta)$/.test(el.localName))
      continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) boxes++;
    for (const n of el.childNodes) if (n.nodeType === 3) text += (n.nodeValue ?? '').trim().length;
    if (text >= 20 || boxes >= 12) return false;
  }
  return true;
}
