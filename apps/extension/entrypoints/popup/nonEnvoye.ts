import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import type { Unsent } from '@/lib/unsent';

/**
 * Carte « Une capture n'a pas été envoyée » de l'accueil du popup (défaut 2 de docs/tech/
 * capture-en-direct.md). Tant qu'elle est là, on ne démarre pas d'autre capture : « Reprendre l'envoi »
 * rouvre la vérification, « Supprimer » demande une confirmation puis efface. Jamais d'effacement silencieux.
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const send = <T>(type: string) => browser.runtime.sendMessage({ type }) as Promise<T>;

export function createUnsentCard(opts: { onGone: () => void }) {
  const ask = (on: boolean) => {
    $('unsent-ask').hidden = !on;
    $('unsent-actions').hidden = on;
  };
  function paint(u: Unsent | null) {
    $('unsent').hidden = !u;
    $('setup').classList.toggle('has-unsent', !!u);
    if (!u) return;
    ask(false);
    $('unsent-line').textContent =
      u.kind === 'video'
        ? strings.unsentLineVideo
        : (u.count === 1 ? strings.unsentLine_one : strings.unsentLine_other)
            .replace('{{n}}', String(u.count))
            .replace('{{title}}', u.title || strings.fillNew);
  }
  /** À appeler quand le popup montre l'accueil : vrai si une capture attend. */
  async function sync(): Promise<boolean> {
    const u = await send<Unsent | null>('fd:unsent').catch(() => null);
    paint(u);
    return !!u;
  }
  $('unsent-resume').addEventListener('click', async () => {
    await send('fd:unsent-resume');
    window.close();
  });
  $('unsent-delete').addEventListener('click', () => {
    ask(true);
    $('unsent-keep').focus();
  });
  $('unsent-keep').addEventListener('click', () => {
    ask(false);
    $('unsent-delete').focus();
  });
  $('unsent-yes').addEventListener('click', async () => {
    await send('fd:unsent-discard');
    paint(null);
    opts.onGone();
  });
  return { sync };
}
