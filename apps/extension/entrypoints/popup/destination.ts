import { browser } from 'wxt/browser';
import { Check, Folder } from 'lucide';
import type { FillTarget } from '@/lib/messages';
import { strings } from '@/lib/i18n';
import { demosOf, foldersOf, stepsToFill, type DemoRow, type FolderRow } from '@/lib/popupData';
import { $, show } from './base';
import { icon } from './ui';
import { toggleMenu } from './menuPlus';
import { renderModes } from './modes';
import { workspace } from './espaces';
import { view } from './vues';
import { isOne } from '@/lib/plural';

/**
 * Destination de la capture : nouvelle démo (dans un dossier) ou démo existante où ajouter les étapes, dont
 * les démos à compléter (capture guidée). Ligne « Dans … » de l'accueil et vue Destination.
 */

// ===== Démos à compléter, ligne « Dans Acme · Nouvelle démo » =====
// L26-04 : démos de l'espace qui ont des étapes « À capturer » (capture guidée). Recette UX lot E : elles
// se choisissent dans « Ajouter à une démo », en tête, avec la pastille « n étapes à capturer »
export let fills: FillTarget[] = [];
export const fillOf = (id: string | null | undefined) =>
  id ? fills.find((f) => f.demoId === id) : undefined;
export async function loadFills() {
  const ws = workspace.value;
  fills = [];
  if (ws) {
    const byDemo = new Map<string, FillTarget>();
    for (const r of await stepsToFill(ws)) {
      const f = byDemo.get(r.demo_id) ?? { demoId: r.demo_id, title: r.demos?.title ?? '', steps: [] };
      f.steps.push({ id: r.id, title: r.title });
      byDemo.set(r.demo_id, f);
    }
    fills = [...byDemo.values()];
  }
  renderDest();
}
/** « Dans Acme · Nouvelle démo » : espace et démo de destination, en une ligne. */
let addingTitle = '';
/** Titre de la démo visée par un ajout depuis l'éditeur (posé à l'ouverture du popup). */
export const setAddingTitle = (t: string) => (addingTitle = t);
export function syncDest() {
  const ws = workspace.options().find((o) => o.value === workspace.value)?.label ?? '';
  // « Dans Acme · Ventes · Nouvelle démo », ou la démo où ajouter les étapes
  const demo =
    addingTitle ||
    (destKind === 'append' && appendDemo
      ? appendDemo.title
      : [folderId ? folderName(folderId) : '', strings.fillNew].filter(Boolean).join(' · '));
  const t = $('dest-text');
  t.replaceChildren(
    `${strings.destIn} `,
    Object.assign(document.createElement('b'), { textContent: ws }),
    ` · ${demo}`,
  );
  t.title = `${strings.destIn} ${ws} · ${demo}`;
  $('dest-ws-tile').textContent = ws.trim().charAt(0).toUpperCase();
}

// ===== L64 §2 : vue Destination (dossier d'une nouvelle démo, ou démo où ajouter à la fin) =====
export let destKind: 'new' | 'append' = 'new';
export let folderId: string | null = null;
export let appendDemo: { id: string; title: string } | null = null;
let folders: FolderRow[] = [];
let demosList: DemoRow[] = [];
const foldText = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name ?? '';

export async function loadDest() {
  const ws = workspace.value;
  if (!ws) return;
  const [f, d, saved] = await Promise.all([
    foldersOf(ws),
    demosOf(ws),
    browser.storage.local.get(['fd.destKind', `fd.folder.${ws}`, `fd.appendDemo.${ws}`]),
  ]);
  folders = f;
  demosList = d;
  destKind = saved['fd.destKind'] === 'append' ? 'append' : 'new';
  const sf = saved[`fd.folder.${ws}`] as string | undefined;
  folderId = sf && folders.some((x) => x.id === sf) ? sf : null;
  const sa = saved[`fd.appendDemo.${ws}`] as { id: string; title: string } | undefined;
  appendDemo = sa && (demosList.some((x) => x.id === sa.id) || fillOf(sa.id)) ? sa : null;
  renderDest();
}

export function renderDest(focus?: string) {
  for (const b of $('dest-kind').querySelectorAll<HTMLButtonElement>('button')) {
    const on = b.dataset.value === destKind;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  show('folder-field', destKind === 'new');
  show('append-field', destKind === 'append');
  // Une démo à compléter : chaque clic remplit son étape « À capturer » suivante
  $('demos-h').textContent = fillOf(appendDemo?.id) ? strings.fillHelp : strings.appendHelp;
  // L'ajout à une démo existante ne vaut pas pour la vidéo : la ligne Vidéo le dit (grisée)
  renderModes();
  // Arbre des dossiers : « Toutes les démos », puis les dossiers et sous-dossiers (décalés de 24 px)
  const items: HTMLElement[] = [];
  const node = (id: string | null, name: string, count: number, level: number) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-level', String(level));
    li.setAttribute('aria-selected', String(id === folderId));
    li.tabIndex = id === folderId ? 0 : -1;
    li.dataset.folder = id ?? '';
    li.style.paddingLeft = `${10 + (level - 1) * 24}px`;
    li.append(
      icon(Folder, 16),
      Object.assign(document.createElement('span'), { className: 'nm', textContent: name }),
      Object.assign(document.createElement('span'), { className: 'ct', textContent: String(count) }),
    );
    items.push(li);
  };
  node(null, strings.folderAll, demosList.length, 1);
  const walk = (parent: string | null, level: number) => {
    for (const f of folders.filter((x) => x.parent_id === parent)) {
      node(f.id, f.name, demosList.filter((x) => x.folder_id === f.id).length, level);
      walk(f.id, level + 1);
    }
  };
  walk(null, 2);
  $('folders').replaceChildren(...items);
  // Démos modifiables, filtrées par la recherche (sans tenir compte des accents)
  const q = foldText($<HTMLInputElement>('demo-q').value.trim());
  // Démos à compléter en tête (même absentes des 200 plus récentes), puis les autres
  const all = [
    ...fills.map(
      (f) =>
        demosList.find((x) => x.id === f.demoId) ?? {
          id: f.demoId,
          title: f.title,
          folder_id: null,
          steps: f.steps.length,
        },
    ),
    ...demosList.filter((x) => !fillOf(x.id)),
  ];
  const shown = all.filter((x) => !q || foldText(x.title).includes(q));
  $('demos').replaceChildren(
    ...(shown.length
      ? shown.map((x) => {
          const li = document.createElement('li');
          li.setAttribute('role', 'option');
          const on = x.id === appendDemo?.id;
          li.setAttribute('aria-selected', String(on));
          li.tabIndex = on || (!appendDemo && x === shown[0]) ? 0 : -1;
          li.dataset.demo = x.id;
          const two = document.createElement('span');
          two.className = 'two';
          two.append(
            Object.assign(document.createElement('span'), { textContent: x.title }),
            Object.assign(document.createElement('small'), {
              textContent: (isOne(x.steps) ? strings.demoMeta_one : strings.demoMeta_other)
                .replace('{{folder}}', folderName(x.folder_id) || strings.folderAll)
                .replace('{{n}}', String(x.steps)),
            }),
          );
          li.append(two);
          const todo = fillOf(x.id)?.steps.length ?? 0;
          if (todo)
            li.append(
              Object.assign(document.createElement('span'), {
                className: 'todo',
                textContent: (isOne(todo) ? strings.toCapture_one : strings.toCapture_other).replace(
                  '{{n}}',
                  String(todo),
                ),
              }),
            );
          if (on) li.append(icon(Check, 16));
          return li;
        })
      : [Object.assign(document.createElement('li'), { className: 'none', textContent: strings.demoNone })]),
  );
  syncDest();
  if (focus) document.querySelector<HTMLElement>(focus)?.focus();
}
const saveDest = () => {
  const ws = workspace.value;
  void browser.storage.local.set({
    'fd.destKind': destKind,
    [`fd.folder.${ws}`]: folderId,
    [`fd.appendDemo.${ws}`]: appendDemo,
  });
};
/**
 * Retours client 0.3.3 : choisir un dossier ou une démo ramène à la vue précédente, la destination à jour
 * (avant : une simple coche, puis « Retour » à la main). Le focus revient sur « Changer ».
 */
const backFromDest = () => {
  view('setup');
  $('dest-change').focus();
  // La ligne destination à jour est surlignée 1,2 s (fond et bord primaires)
  const row = $('dest-row');
  row.classList.remove('is-flash');
  void row.offsetWidth;
  row.classList.add('is-flash');
  setTimeout(() => row.classList.remove('is-flash'), 1200);
};
const pickFolder = (li: HTMLElement) => {
  folderId = li.dataset.folder || null;
  saveDest();
  renderDest();
  backFromDest();
};
const pickDemo = (li: HTMLElement) => {
  const d = demosList.find((x) => x.id === li.dataset.demo);
  const f = fillOf(li.dataset.demo);
  if (!d && !f) return;
  appendDemo = d ? { id: d.id, title: d.title } : { id: f!.demoId, title: f!.title };
  saveDest();
  renderDest();
  backFromDest();
};

// ===== Mise en place : libellés, choix du type, des dossiers et des démos, ouverture et retour =====
export function initDestination() {
  $('dest-kind').setAttribute('aria-label', strings.destKindLabel);
  $<HTMLInputElement>('demo-q').placeholder = strings.demoSearch;
  $('demo-q').setAttribute('aria-label', strings.demoSearch);
  $('demos').setAttribute('aria-label', strings.demoSearch);
  $('dest-kind').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    destKind = b.dataset.value === 'append' ? 'append' : 'new';
    saveDest();
    renderDest(`#dest-kind [data-value="${destKind}"]`);
  });
  $('dest-kind').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    destKind = destKind === 'new' ? 'append' : 'new';
    saveDest();
    renderDest(`#dest-kind [data-value="${destKind}"]`);
  });
  $('folders').addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[role=treeitem]');
    if (li) pickFolder(li);
  });
  $('demos').addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[role=option]');
    if (li) pickDemo(li);
  });
  // Clavier : flèches haut et bas d'une ligne à l'autre, Entrée ou Espace choisit
  for (const [id, sel, pick] of [
    ['folders', '[role=treeitem]', pickFolder],
    ['demos', '[role=option]', pickDemo],
  ] as const)
    $(id).addEventListener('keydown', (e) => {
      const all = [...$(id).querySelectorAll<HTMLElement>(sel)];
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        return pick(all[i]!);
      }
      const to = e.key === 'ArrowDown' ? all[i + 1] : e.key === 'ArrowUp' ? all[i - 1] : null;
      if (!to) return;
      e.preventDefault();
      all[i]!.tabIndex = -1;
      to.tabIndex = 0;
      to.focus();
    });
  $('demo-q').addEventListener('input', () => renderDest());
  // « Changer » de la ligne Espace : la liste des espaces du menu ⋯
  $('dest-ws-change').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu(true);
  });
  $('dest-back').setAttribute('aria-label', strings.back);
  $('dest-change').setAttribute('aria-label', strings.destChangeLabel);
  $('dest-change').addEventListener('click', () => {
    view('dest');
    $('dest-back').focus();
  });
  $('dest-back').addEventListener('click', () => {
    view('setup');
    $('dest-change').focus();
  });
}
