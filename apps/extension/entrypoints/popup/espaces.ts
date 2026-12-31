import { browser } from 'wxt/browser';
import { Building2, Check } from 'lucide';
import { strings } from '@/lib/i18n';
import { currentUser, memberWorkspaces, memberships, reportExtension } from '@/lib/popupData';
import { rememberSpaces } from '@/lib/sendRecover';
import { $, show } from './base';
import { createSelect, icon, type Option } from './ui';
import { error, problem } from './bandeau';
import { syncHtmlRule } from './modes';
import { syncAi } from './reglagesCapture';
import { loadDest, loadFills, syncDest } from './destination';
import { view } from './vues';
import { toggleMenu } from './menuPlus';
import { isOne } from '@/lib/plural';

/** Espaces de la personne : celui de la capture (liste ou nom seul) et la liste du menu ⋯. */

// ===== Espace : liste seulement s'il y en a plusieurs, sinon le nom seul =====
export let workspace!: ReturnType<typeof createSelect>;
export async function loadWorkspaces() {
  const user = await currentUser();
  reportExtension(browser.runtime.getManifest().version);
  const { rows, error: err } = await memberships(user!.id);
  if (err) return error(err, 'load');
  $('logout-mail').textContent = user?.email ?? '';
  // Liste montée à part, posée d'un coup à la fin : deux chargements qui se chevauchent (à la connexion, le
  // popup se redessine deux fois) ne comptent plus les membres dans la même liste (« 2 membres » pour un seul)
  const next: Space[] = [];
  for (const m of rows) {
    const ws = m.workspace;
    if (ws) next.push({ id: ws.id, name: ws.name, role: m.role, members: 0 });
  }
  // Nombre de membres de chaque espace (« 6 membres · Éditeur »)
  if (next.length) {
    for (const id of await memberWorkspaces(next.map((w) => w.id))) {
      const w = next.find((x) => x.id === id);
      if (w) w.members += 1;
    }
  }
  spaces = next;
  // D3 : nom des espaces gardé pour les écrans de vérification (droits retirés : la base ne le rend plus)
  void rememberSpaces(next);
  const opts: Option[] = spaces
    .filter((w) => canCapture(w.role))
    .map((w) => ({ value: w.id, label: w.name }));
  workspace.setOptions(opts);
  if (!opts.length) problem({ text: strings.noWorkspace, blocking: true });
  const saved = (await browser.storage.local.get('fd.lastWorkspace'))['fd.lastWorkspace'] as
    string | undefined;
  if (saved) workspace.set(saved);
  $('workspace-one').querySelector('span')!.textContent = opts[0]?.label ?? '';
  renderSpaces();
}

// ===== L64 §1 : espaces dans le menu ⋯ (menuitemradio, espace courant coché, lecteur grisé) =====
type Space = { id: string; name: string; role: string; members: number };
export let spaces: Space[] = [];
export const canCapture = (role: string) => role === 'editor' || role === 'admin' || role === 'owner';
const roleName = (role: string) =>
  role === 'owner'
    ? strings.roleOwner
    : role === 'admin'
      ? strings.roleAdmin
      : role === 'editor'
        ? strings.roleEditor
        : strings.roleViewer;
export function renderSpaces() {
  show('ws-sec', spaces.length > 0 && $('login').hidden);
  // A2 : avec plusieurs espaces, l'accueil dit dans lequel la capture ira
  const current = spaces.find((w) => w.id === workspace.value);
  show('ws-line', spaces.length >= 2 && !!current);
  if (current) {
    $('ws-line').querySelector('span')!.textContent = strings.wsLine.replace('{{name}}', current.name);
    $('ws-line').title = current.name;
    $('ws-line').setAttribute('aria-label', strings.wsLineLabel.replace('{{name}}', current.name));
  }
  $('ws-items').replaceChildren(
    ...spaces.map((w) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.tabIndex = -1;
      b.dataset.ws = w.id;
      // A3 : le nom tient sur une ligne ; entier dans l'infobulle (et dans le nom accessible, lu du texte)
      b.title = w.name;
      const on = w.id === workspace.value;
      b.setAttribute('aria-checked', String(on));
      const ok = canCapture(w.role);
      if (!ok) b.setAttribute('aria-disabled', 'true');
      const tile = Object.assign(document.createElement('span'), {
        className: 'wt',
        textContent: w.name.trim().charAt(0).toUpperCase(),
      });
      tile.setAttribute('aria-hidden', 'true');
      const two = document.createElement('span');
      two.className = 'two';
      const meta = ok
        ? (isOne(w.members) ? strings.wsMembers_one : strings.wsMembers_other)
            .replace('{{n}}', String(Math.max(1, w.members)))
            .replace('{{role}}', roleName(w.role))
        : strings.wsViewer;
      two.append(
        Object.assign(document.createElement('span'), { textContent: w.name }),
        Object.assign(document.createElement('small'), { textContent: meta }),
      );
      b.append(tile, two);
      if (on) {
        const tick = icon(Check, 16);
        tick.classList.add('tick');
        b.append(tick);
      }
      return b;
    }),
  );
}

// ===== Mise en place : liste des espaces, choix dans le menu ⋯ =====
export function initSpaces() {
  workspace = createSelect($<HTMLButtonElement>('workspace'), {
    options: [],
    value: '',
    lead: Building2,
    onChange: () => {
      void loadFills();
      void syncHtmlRule();
      void loadDest();
      void syncAi();
      syncDest();
    },
  });
  // A2 : la ligne « Espace : … » ouvre le menu sur l'espace actif (le clic ne doit pas le refermer aussitôt)
  $('ws-line').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu(true);
    $('ws-items').querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  });
  $('ws-items').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ws]');
    if (!b || b.getAttribute('aria-disabled') === 'true') return e.stopPropagation();
    // Changer d'espace met à jour la destination et revient aux modes
    workspace.set(b.dataset.ws!, true);
    void browser.storage.local.set({ 'fd.lastWorkspace': b.dataset.ws });
    renderSpaces();
    if ($('recording').hidden && $('login').hidden) view('setup');
  });
}
