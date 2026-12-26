import { strings } from '@/lib/i18n';
import { pending, type PendingCapture } from '@/lib/pending';

/**
 * « Retirer » une capture à l'écran de vérification (docs/ux/specs/extension-echecs.md, « Retirer une capture »).
 * Sans confirmation : la capture part tout de suite du navigateur, les suivantes sont renumérotées, et un message
 * « Capture 3 retirée » propose « Annuler » pendant 6 s. La dernière capture ne se retire pas (« Annuler la
 * capture » efface tout). L'écran fournit sa liste et se redessine ; ce fichier ne connaît que le retrait.
 */

const TOAST_MS = 6000;

export interface Remover {
  /** Bouton « Retirer » d'une ligne de la liste « Captures · n ». */
  button(c: PendingCapture): HTMLButtonElement;
  /** Le message « Capture n retirée » est retiré (envoi lancé : plus d'annulation possible). */
  dismiss(): void;
}

export function createRemover(o: {
  /** Captures gardées, dans n'importe quel ordre (leur rang est `order`). */
  list: () => PendingCapture[];
  /** Nouvelle liste après un retrait ou son annulation : l'écran la prend et se redessine. */
  set: (list: PendingCapture[]) => void;
  /** Raison pour laquelle cette capture ne se retire pas maintenant (envoi en cours, étape déjà partie), ou null. */
  blocked: (c: PendingCapture) => string | null;
  toast: HTMLElement;
  rows: HTMLElement;
}): Remover {
  const text = o.toast.querySelector('span')!;
  const undo = o.toast.querySelector('button')!;
  undo.textContent = strings.capUndo;
  let last: PendingCapture | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const dismiss = () => {
    clearTimeout(timer);
    last = null;
    o.toast.hidden = true;
  };
  /** Focus sur le « Retirer » de la capture de ce rang, ou de la précédente s'il n'y en a plus. */
  const focusRow = (order: number) => {
    const all = [...o.rows.querySelectorAll<HTMLButtonElement>('[data-remove]')];
    (all.find((b) => Number(b.dataset.order) === order) ?? all[all.length - 1])?.focus();
  };

  async function remove(c: PendingCapture) {
    const rest = o.list().filter((x) => x.id !== c.id);
    if (!rest.length || o.blocked(c)) return;
    const n = c.order + 1;
    await pending.remove(c.id);
    for (const x of rest)
      if (x.order > c.order) {
        x.order -= 1;
        await pending.put(x);
      }
    o.set(rest);
    clearTimeout(timer);
    last = c;
    text.textContent = strings.capRemoved.replace('{{n}}', String(n));
    o.toast.hidden = false;
    timer = setTimeout(dismiss, TOAST_MS);
    focusRow(c.order);
  }

  undo.addEventListener('click', () => {
    const c = last;
    if (!c) return;
    dismiss();
    void (async () => {
      const rest = o.list();
      // La capture reprend son rang : celles qui avaient avancé reculent d'un cran
      for (const x of rest)
        if (x.order >= c.order) {
          x.order += 1;
          await pending.put(x);
        }
      await pending.put(c);
      o.set([...rest, c]);
      focusRow(c.order);
    })();
  });

  return {
    button(c) {
      const n = c.order + 1;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm rv-cap__rm';
      b.textContent = strings.capRemove;
      b.dataset.remove = c.id;
      b.dataset.order = String(c.order);
      b.setAttribute('aria-label', strings.capRemoveLabel.replace('{{n}}', String(n)));
      // Dernière capture, ou retrait impossible maintenant : inactif, avec la raison (lue et en infobulle)
      const why = o.list().length <= 1 ? strings.capLastReason : o.blocked(c);
      if (why) {
        b.setAttribute('aria-disabled', 'true');
        b.title = why;
        const reason = document.createElement('span');
        reason.id = `rm-why-${c.id}`;
        reason.className = 'sr-only';
        reason.textContent = why;
        b.setAttribute('aria-describedby', reason.id);
        b.append(reason);
      } else b.addEventListener('click', () => void remove(c));
      return b;
    },
    dismiss,
  };
}
