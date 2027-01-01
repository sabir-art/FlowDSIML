import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import type { OtherUnsent, Unsent } from '@/lib/unsent';
import { isOne } from '@/lib/plural';
import { shortDay } from '@/lib/dates';

/**
 * Carte « Une capture n'a pas été envoyée » de l'accueil du popup (défaut 2 de docs/tech/
 * capture-en-direct.md ; textes et présentation : docs/ux/specs/capture-en-direct.md §5).
 * Tant qu'elle est là, les modes sont masqués : on choisit d'abord. « Vérifier et envoyer » rouvre la
 * vérification (« Reprendre l'envoi » si l'envoi a été coupé en cours) ; « Supprimer » demande une
 * confirmation dans la carte, puis efface. Jamais d'effacement silencieux.
 * Capture d'un autre compte (une seule place par navigateur) : la carte dit seulement qu'elle attend, sans
 * rien en montrer. Elle propose « Changer de compte » (issue neutre : déconnecte et rouvre la connexion, pour
 * envoyer la capture avec le compte qui l'a faite) puis « Supprimer ».
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const send = <T>(type: string) => browser.runtime.sendMessage({ type }) as Promise<T>;
const fill = (text: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((t, [k, v]) => t.replace(`{{${k}}}`, String(v)), text);
const two = (n: number) => String(n).padStart(2, '0');

export function createUnsentCard(opts: {
  /** Nom d'un espace d'après son identifiant (le popup connaît les espaces de la personne). */
  spaceName: (id: string | null) => string;
  onGone: () => void;
  /** « Changer de compte » : la déconnexion ordinaire du popup, qui ramène à l'écran de connexion. */
  onSwitch: () => void;
}) {
  /** Plus rien de visible n'a le focus (élément masqué ou retiré : le navigateur le rend au corps de la page). */
  const focusLost = () => {
    const a = document.activeElement;
    return !(a instanceof HTMLElement) || a === document.body || a.getClientRects().length === 0;
  };
  /** Premier bouton de la carte : l'action principale, ou l'issue neutre pour la capture d'un autre compte. */
  const first = () => ($('unsent-switch').hidden ? $('unsent-resume') : $('unsent-switch'));
  /**
   * Le focus de la carte est garanti : si elle est à l'écran et que plus rien de visible n'a le focus (un autre
   * rendu de l'accueil a pu le faire perdre), il revient sur son premier bouton. Jamais pendant la confirmation.
   */
  function keepFocus() {
    if ($('unsent').hidden || $('setup').hidden || !$('unsent-ask').hidden) return;
    if (focusLost()) first().focus();
  }
  const ask = (on: boolean) => {
    $('unsent-ask').hidden = !on;
    $('unsent-main').hidden = on;
  };
  function paint(u: Unsent | OtherUnsent | null) {
    // Carte déjà à l'écran : le focus n'est pas déplacé s'il est sur un élément visible
    const was = !$('unsent').hidden && !focusLost();
    $('unsent').hidden = !u;
    $('setup').classList.toggle('has-unsent', !!u);
    if (!u) return;
    ask(false);
    // Capture d'un autre compte : on dit seulement qu'elle attend ; la seule action est de la supprimer
    const other = 'other' in u;
    $('unsent-l1').parentElement!.hidden = other;
    $('unsent-resume').hidden = other;
    $('unsent-switch').hidden = !other;
    $('unsent-yes').textContent = strings.unsentYes;
    if (other) {
      $('unsent-t').textContent = strings.unsentOther;
      $('unsent-hint').textContent = strings.unsentOtherHint;
      $('unsent-lost').textContent = strings.unsentOtherLost;
      // À l'ouverture : focus sur l'issue neutre, jamais sur « Supprimer »
      if (!was) $('unsent-switch').focus();
      keepFocus();
      return;
    }
    const video = u.kind === 'video';
    // Envoi coupé en cours : on dit où il s'est arrêté ; sinon l'envoi n'a pas commencé
    const stopped = !video && u.sent > 0 && u.sent < u.count;
    const left = u.count - u.sent;
    const demo =
      u.newDemo && (!u.title || u.title === strings.unsentNewDemo) ? strings.unsentNewDemo : u.title;
    const name = opts.spaceName(u.workspaceId);
    const space = name ? fill(strings.unsentSpace, { name }) : '';
    $('unsent-t').textContent = stopped
      ? fill(strings.unsentStopped, { done: u.sent, n: u.count })
      : strings.unsentTitle;
    const started = u.startedAt ? new Date(u.startedAt) : null;
    const when = started
      ? fill(strings.unsentStarted, {
          // Revue du 31/12 (X1-06) : date courte en toutes lettres (« 24 déc. »), par la fonction commune (« 1er janv. » le premier du mois)
          date: shortDay(started),
          time: `${two(started.getHours())}:${two(started.getMinutes())}`,
        })
      : '';
    $('unsent-l1').textContent = stopped
      ? [demo, space].filter(Boolean).join(' · ')
      : fill(
          video ? strings.unsentVideo : isOne(u.count) ? strings.unsentSteps_one : strings.unsentSteps_other,
          {
            n: u.count,
            demo,
          },
        );
    $('unsent-l2').textContent = stopped
      ? fill(isOne(u.sent) ? strings.unsentAlready_one : strings.unsentAlready_other, { done: u.sent })
      : [when, space].filter(Boolean).join(' · ');
    $('unsent-l2').hidden = !$('unsent-l2').textContent;
    $('unsent-hint').textContent = stopped ? strings.unsentHintRest : strings.unsentHint;
    $('unsent-resume').textContent = stopped ? strings.unsentResume : strings.unsentCheck;
    // Confirmation : ce qui sera perdu, et ce qui reste dans la démo si l'envoi avait commencé
    $('unsent-lost').textContent = video
      ? strings.unsentLostVideo
      : stopped
        ? `${fill(isOne(left) ? strings.unsentLostRest_one : strings.unsentLostRest_other, { n: left })} ${fill(
            isOne(u.sent) ? strings.unsentKept_one : strings.unsentKept_other,
            { done: u.sent },
          )}`
        : fill(isOne(u.count) ? strings.unsentLost_one : strings.unsentLost_other, { n: u.count });
    // À l'ouverture : focus sur le bouton principal (le titre est lu par aria-labelledby)
    if (!was) $('unsent-resume').focus();
    keepFocus();
  }
  // La carte dépend du compte connecté : une réponse demandée avant une déconnexion ou un autre rendu ne doit
  // jamais être affichée après coup. Chaque demande et chaque effacement prennent un numéro ; seul le dernier compte.
  let turn = 0;
  /** À appeler quand le popup montre l'accueil : vrai si une capture attend. */
  async function sync(): Promise<boolean> {
    const mine = ++turn;
    const u = await send<Unsent | OtherUnsent | null>('fd:unsent').catch(() => null);
    if (mine !== turn) return !$('unsent').hidden;
    paint(u);
    return !!u;
  }
  /**
   * Hors session : la carte est retirée. Sinon celle du compte précédent resterait à l'écran jusqu'au rendu
   * suivant, et le compte qui se connecte verrait un instant une carte qui n'est pas la sienne.
   */
  function clear() {
    turn++;
    paint(null);
  }
  $('unsent-resume').addEventListener('click', async () => {
    await send('fd:unsent-resume');
    window.close();
  });
  $('unsent-switch').addEventListener('click', () => opts.onSwitch());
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
  return { sync, keepFocus, clear };
}
