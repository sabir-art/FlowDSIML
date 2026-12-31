import './spacePicker.css';
import { strings } from './i18n';
import { currentUser, memberWorkspaces, memberships } from './popupData';
import { isOne } from './plural';

/**
 * « Choisir un autre espace » à l'écran de vérification (docs/ux/specs/extension-echecs.md, D3) : les droits sur
 * l'espace visé ont été retirés pendant la capture, la démo peut être créée ailleurs. La liste ne montre que les
 * espaces où la personne peut créer une démo, avec le rendu du menu du popup (initiale, nom, membres et rôle).
 */
export type OtherSpace = { id: string; name: string; role: string; members: number };

const canCreate = (role: string) => role === 'editor' || role === 'admin' || role === 'owner';
const roleName = (role: string) =>
  role === 'owner' ? strings.roleOwner : role === 'admin' ? strings.roleAdmin : strings.roleEditor;

/** Espaces où la personne peut créer une démo, sauf `except` (celui qui vient de refuser). */
export async function otherSpaces(except: string): Promise<OtherSpace[]> {
  const user = await currentUser();
  if (!user) return [];
  const { rows } = await memberships(user.id);
  const list: OtherSpace[] = [];
  for (const m of rows) {
    const ws = m.workspace;
    if (ws && ws.id !== except && canCreate(m.role))
      list.push({ id: ws.id, name: ws.name, role: m.role, members: 0 });
  }
  if (list.length)
    for (const id of await memberWorkspaces(list.map((w) => w.id))) {
      const w = list.find((x) => x.id === id);
      if (w) w.members += 1;
    }
  return list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/**
 * Ouvre la liste sous `anchor`. Flèches haut et bas, Entrée ; Échap ou un clic ailleurs la ferme et rend le
 * focus au bouton. `onPick` reçoit l'espace choisi.
 */
export function openSpacePicker(
  anchor: HTMLElement,
  spaces: OtherSpace[],
  onPick: (space: OtherSpace) => void,
): void {
  document.querySelector('.spk')?.remove();
  const menu = document.createElement('div');
  menu.className = 'spk';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', strings.sendPickSpace);
  const close = (focus = true) => {
    menu.remove();
    document.removeEventListener('pointerdown', outside, true);
    anchor.setAttribute('aria-expanded', 'false');
    if (focus) anchor.focus();
  };
  const outside = (e: Event) => {
    if (!menu.contains(e.target as Node) && e.target !== anchor) close(false);
  };
  const items = spaces.map((w) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'spk-item';
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', 'false');
    b.tabIndex = -1;
    b.title = w.name;
    const tile = Object.assign(document.createElement('span'), {
      className: 'spk-tile',
      textContent: w.name.trim().charAt(0).toUpperCase(),
    });
    tile.setAttribute('aria-hidden', 'true');
    const two = document.createElement('span');
    two.className = 'spk-two';
    const meta = (isOne(w.members) ? strings.wsMembers_one : strings.wsMembers_other)
      .replace('{{n}}', String(Math.max(1, w.members)))
      .replace('{{role}}', roleName(w.role));
    two.append(
      Object.assign(document.createElement('span'), { textContent: w.name }),
      Object.assign(document.createElement('small'), { textContent: meta }),
    );
    b.append(tile, two);
    b.addEventListener('click', () => {
      close();
      onPick(w);
    });
    return b;
  });
  menu.append(...items);
  menu.addEventListener('keydown', (e) => {
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    items[(at + step + items.length) % items.length]?.focus();
  });
  // Sous le bouton, alignée sur son bord droit, sans sortir de la fenêtre
  const r = anchor.getBoundingClientRect();
  menu.style.top = `${r.bottom + window.scrollY + 6}px`;
  menu.style.left = `${Math.max(8, r.right + window.scrollX - 280)}px`;
  document.body.append(menu);
  anchor.setAttribute('aria-haspopup', 'menu');
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside, true);
  items[0]?.focus();
}
