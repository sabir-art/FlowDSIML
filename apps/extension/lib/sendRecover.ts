import { browser } from 'wxt/browser';
import { ownsCaptures } from './unsent';
import { sessionAlive } from './popupData';

/**
 * Reprise après un envoi refusé (docs/ux/specs/extension-echecs.md), commune aux écrans de vérification.
 * Session expirée (D2) : « Se reconnecter » ouvre la connexion de l'extension dans un onglet ; au retour,
 * l'écran sait que la personne est reconnectée et propose de reprendre l'envoi. Les captures ne bougent pas.
 * Droits retirés sur l'espace (D3) : tant que la démo n'est pas créée, la capture gardée peut viser un autre
 * espace (`canMove`, `moveCapture`). Rien d'autre ne change : mêmes étapes, même démo à créer.
 * Nom des espaces (D3) : gardé à chaque ouverture du popup, pour dire « l'espace « Acme » » même quand la
 * personne n'y a plus accès (la base ne rend alors plus son nom).
 */

/** Ouvre la connexion de l'extension dans un onglet : le popup y montre le formulaire si la session est finie. */
export async function openReconnect(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL('/popup.html') });
}

/**
 * Appelle `onBack` une fois, quand la personne qui a fait la capture est de nouveau connectée (une autre ne
 * reprend pas cet envoi). Rend de quoi arrêter l'écoute.
 */
export function watchReconnect(onBack: () => void): () => void {
  let done = false;
  const check = async () => {
    if (done || !(await ownsCaptures()) || !(await sessionAlive())) return;
    stop();
    onBack();
  };
  const onStore = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local') return;
    if (Object.keys(changes).some((k) => /^sb-.*-auth-token$/.test(k) && changes[k]?.newValue)) void check();
  };
  const stop = () => {
    done = true;
    browser.storage.onChanged.removeListener(onStore);
  };
  browser.storage.onChanged.addListener(onStore);
  return stop;
}

const NAMES_KEY = 'fd.spaceNames';

/** Garde le nom des espaces de la personne (appelé par le popup quand il les charge). */
export async function rememberSpaces(list: Array<{ id: string; name: string }>): Promise<void> {
  if (!list.length) return;
  const known = ((await browser.storage.local.get(NAMES_KEY))[NAMES_KEY] as Record<string, string>) ?? {};
  for (const w of list) known[w.id] = w.name;
  await browser.storage.local.set({ [NAMES_KEY]: known });
}

/** Nom gardé d'un espace, ou null s'il n'a jamais été vu sur ce navigateur. */
export async function spaceName(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const known = (await browser.storage.local.get(NAMES_KEY))[NAMES_KEY] as Record<string, string> | undefined;
  return known?.[id] ?? null;
}

const TARGET_KEY = { clicks: 'fd.review', html: 'fd.htmlReview' } as const;
const PLAN_KEY = { clicks: 'fd.sendPlan', html: 'fd.htmlSendPlan' } as const;

/**
 * La capture gardée peut-elle encore changer d'espace ? Oui tant que sa démo n'a pas été créée : rien n'est
 * arrivé sur le serveur. Une démo déjà créée (envoi coupé en cours) garde son espace.
 */
export async function canMove(kind: 'clicks' | 'html'): Promise<boolean> {
  const plan = (await browser.storage.local.get(PLAN_KEY[kind]))[PLAN_KEY[kind]] as
    { newDemo?: boolean } | undefined;
  return !plan || plan.newDemo === true;
}

/** La capture gardée vise un autre espace. Le dossier choisi au départ, propre à l'ancien espace, est oublié. */
export async function moveCapture(kind: 'clicks' | 'html', workspaceId: string): Promise<void> {
  const key = TARGET_KEY[kind];
  const target = (await browser.storage.local.get(key))[key] as Record<string, unknown> | undefined;
  if (!target) return;
  await browser.storage.local.set({ [key]: { ...target, workspaceId, folderId: null } });
}
