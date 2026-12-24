import { browser } from 'wxt/browser';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Info,
  User,
  VideoOff,
  type IconNode,
} from 'lucide';
import { barIcon } from './captureBar';
import type { Strings } from './i18n';

/**
 * VIDEO-ZOOM-01 §1b : bouton et menu Webcam de la barre de capture vidéo (maquette
 * docs/ux/maquettes/refonte/video-zoom-01/webcam-barre.html). La vignette de 32 px est le bouton, suivie d'un chevron ;
 * le menu règle la position et la taille de la bulle, pris en compte tout de suite et gardés pour la personne
 * (`fd.webcamLook`). La vignette vient du document hors écran, qui a déjà la webcam : aucune autorisation de plus.
 */
import { readPref, writePref } from './pagePrefs';
import { CAM_LOOK_KEY, POS, SIZES, asCamLook, type CamLook, type CamPos, type CamSize } from './webcamLook';

export { CAM_LOOK_KEY, asCamLook };
export type { CamLook, CamPos, CamSize };

/** Case suivante d'un groupe radio au clavier : grille de 2 × 2 (coins) ou ligne (tailles). */
export function radioMove(i: number, key: string, count: number, cols: number): number | null {
  const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
  if (!(key in step)) return key === 'Home' ? 0 : key === 'End' ? count - 1 : null;
  return (i + step[key]! + count) % count;
}

/** Copie de la maquette (variables de la barre, BAR_VARS) ; la vignette porte l'image réelle de la webcam. */
export const CAM_CSS = `
  .bar button.cam{padding:0 8px 0 2px;gap:4px}
  .bar button.cam.on{background:var(--fdb-ctl-hover);box-shadow:inset 0 0 0 1.5px var(--fdb-fg)}
  .vig{position:relative;width:32px;height:32px;border-radius:50%;flex:none;display:grid;place-items:center;overflow:hidden;
    background:var(--fdb-thumb);color:var(--fdb-muted);box-shadow:0 0 0 2px var(--fdb-ring)}
  .vig img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .vig.has-img svg{display:none}
  .vig.off{background:var(--fdb-thumb);color:var(--fdb-muted);box-shadow:none}
  .menu{position:absolute;bottom:56px;box-sizing:border-box;width:264px;display:grid;gap:12px;
    padding:14px 16px;border-radius:16px;background:var(--fdb-bg);color:var(--fdb-fg);
    font:500 13px/1.35 system-ui,sans-serif;box-shadow:var(--fdb-shadow);white-space:normal;cursor:default}
  .menu .mh{display:flex;align-items:center;gap:10px}
  .menu .mh .vig{width:40px;height:40px}
  .menu .mh b{display:block;font-weight:600}
  .menu .mh small{font-size:12px;color:var(--fdb-muted)}
  .menu .grp{display:grid;gap:6px}
  .menu .lab{font-size:12px;color:var(--fdb-muted)}
  .menu button{box-sizing:border-box;height:32px;border:0;border-radius:8px;background:var(--fdb-ctl);color:var(--fdb-fg);
    font:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
  .menu button:hover{background:var(--fdb-ctl-hover)}
  .menu button.on{background:var(--fdb-seg-on-bg);color:var(--fdb-seg-on-fg)}
  .menu button:focus-visible,.bar button.cam:focus-visible{outline:2px solid var(--fdb-fg);outline-offset:2px}
  .corners{display:grid;grid-template-columns:repeat(2,52px);gap:4px}
  .seg{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
  .menu .foot{display:flex;gap:6px;align-items:flex-start;margin:0;font-size:12px;color:var(--fdb-muted)}
  .menu .foot svg{flex:none;margin-top:1px}
  .menu .why{margin:0;font-size:12px;color:var(--fdb-muted)}
`;

/** Bouton Webcam, à placer après « Son de l'onglet » (caché tant que la webcam n'est pas demandée). */
export const CAM_BUTTON = `<button type="button" class="cam" aria-haspopup="dialog" aria-expanded="false" hidden></button>`;

const CORNER_ICON: Record<CamPos, IconNode> = {
  tl: ArrowUpLeft,
  tr: ArrowUpRight,
  bl: ArrowDownLeft,
  br: ArrowDownRight,
};

export interface CamControl {
  /** P0 : webcam refusée ou absente (état « Webcam indisponible »). */
  setDenied(denied: boolean): void;
  stop(): void;
}

export function wireCam(
  root: ShadowRoot,
  host: HTMLElement,
  s: Strings,
  /** Recette UX : un seul message à la fois (le message rouge de la barre se cache pendant que le menu est ouvert). */
  onMenu: (open: boolean) => void = () => {},
): CamControl {
  const btn = root.querySelector('.cam') as HTMLButtonElement;
  const posName: Record<CamPos, string> = { tl: s.camPosTl, tr: s.camPosTr, bl: s.camPosBl, br: s.camPosBr };
  const sizeName: Record<CamSize, string> = { s: s.camSizeS, m: s.camSizeM, l: s.camSizeL };
  let look: CamLook = { pos: 'br', size: 'm' };
  let denied = false;
  let img: string | null = null;
  let menu: HTMLDivElement | null = null;

  const vig = () => {
    const v = document.createElement('span');
    v.className = `vig${denied ? ' off' : ''}${!denied && img ? ' has-img' : ''}`;
    if (denied) v.append(barIcon(VideoOff, 16));
    else {
      v.append(barIcon(User, 18));
      if (img) {
        const i = document.createElement('img');
        i.alt = '';
        i.src = img;
        v.append(i);
      }
    }
    return v;
  };
  const paintButton = () => {
    btn.replaceChildren(vig(), barIcon(menu ? ChevronUp : ChevronDown, 14));
    btn.classList.toggle('on', !!menu);
    btn.setAttribute('aria-expanded', String(!!menu));
    btn.setAttribute(
      'aria-label',
      denied
        ? s.camUnavailable
        : s.camBtnLabel
            .replace('{{pos}}', posName[look.pos].toLocaleLowerCase())
            .replace('{{size}}', sizeName[look.size].toLocaleLowerCase()),
    );
  };

  /** Groupe radio : un seul arrêt de tabulation (la case choisie), flèches du clavier, effet immédiat. */
  function radios<T extends string>(
    values: T[],
    current: T,
    label: (v: T) => string,
    icon: ((v: T) => IconNode) | null,
    cols: number,
    pick: (v: T) => void,
  ) {
    const buttons = values.map((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      const on = v === current;
      b.setAttribute('aria-checked', String(on));
      b.className = on ? 'on' : '';
      b.tabIndex = on ? 0 : -1;
      if (icon) {
        b.setAttribute('aria-label', label(v));
        b.title = label(v);
        b.append(barIcon(icon(v), 16));
      } else b.textContent = label(v);
      b.onclick = () => pick(v);
      b.onkeydown = (e) => {
        const n = radioMove(values.indexOf(v), e.key, values.length, cols);
        if (n === null) return;
        e.preventDefault();
        pick(values[n]!);
        (menu?.querySelector(`[data-group="${cols}"] [aria-checked=true]`) as HTMLElement | null)?.focus();
      };
      return b;
    });
    return buttons;
  }

  function renderMenu() {
    if (!menu) return;
    const head = document.createElement('div');
    head.className = 'mh';
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = s.camTitle;
    const sm = document.createElement('small');
    sm.textContent = denied ? s.camUnavailable : s.camVisible;
    t.append(b, sm);
    head.append(vig(), t);
    if (denied) {
      // P0 : le menu dit pourquoi au lieu des réglages
      const why = document.createElement('p');
      why.className = 'why';
      why.textContent = s.camDenied;
      menu.replaceChildren(head, why);
      return;
    }
    const group = (id: string, title: string, cls: string, cols: number, kids: HTMLButtonElement[]) => {
      const g = document.createElement('div');
      g.className = 'grp';
      const l = document.createElement('span');
      l.className = 'lab';
      l.id = id;
      l.textContent = title;
      const r = document.createElement('div');
      r.className = cls;
      r.dataset.group = String(cols);
      r.setAttribute('role', 'radiogroup');
      r.setAttribute('aria-labelledby', id);
      r.append(...kids);
      g.append(l, r);
      return g;
    };
    const set = (patch: Partial<CamLook>) => {
      look = { ...look, ...patch };
      writePref(CAM_LOOK_KEY, look);
      paintButton();
      renderMenu();
    };
    const foot = document.createElement('p');
    foot.className = 'foot';
    foot.append(barIcon(Info, 14), s.camFoot);
    menu.replaceChildren(
      head,
      group(
        'fd-cam-pos',
        s.camPosition,
        'corners',
        2,
        radios(
          POS,
          look.pos,
          (v) => posName[v],
          (v) => CORNER_ICON[v],
          2,
          (pos) => set({ pos }),
        ),
      ),
      group(
        'fd-cam-size',
        s.camSize,
        'seg',
        3,
        radios(
          SIZES,
          look.size,
          (v) => sizeName[v],
          null,
          3,
          (size) => set({ size }),
        ),
      ),
      foot,
    );
  }

  /** Centré sur le bouton, au-dessus de la barre, sans sortir de l'écran. */
  function place() {
    if (!menu) return;
    const h = host.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const want = b.left + b.width / 2 - 132;
    const left = Math.max(8, Math.min(window.innerWidth - 8 - 264, want));
    menu.style.left = `${left - h.left}px`;
  }
  function open() {
    menu = document.createElement('div');
    menu.className = 'menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', s.camTitle);
    root.append(menu);
    renderMenu();
    place();
    paintButton();
    onMenu(true);
    (menu.querySelector('[aria-checked=true]') as HTMLElement | null)?.focus();
  }
  function close(focus: boolean) {
    if (!menu) return;
    menu.remove();
    menu = null;
    onMenu(false);
    paintButton();
    if (focus) btn.focus();
  }
  btn.onclick = () => (menu ? close(true) : open());
  root.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Escape' && menu) {
      e.stopPropagation();
      close(true);
    }
  });
  const outside = (e: PointerEvent) => {
    if (!menu) return;
    const path = e.composedPath();
    if (!path.includes(menu) && !path.includes(btn)) close(false);
  };
  document.addEventListener('pointerdown', outside, true);

  void readPref<CamLook>(CAM_LOOK_KEY).then((v) => {
    look = asCamLook(v);
    paintButton();
  });
  // Vignette : quatre images par seconde, demandées au document hors écran (fd:rec-…, ignoré par le service)
  const poll = setInterval(() => {
    void browser.runtime
      .sendMessage({ type: 'fd:rec-cam-thumb' })
      .then((r: unknown) => {
        const t = (r ?? { on: false, img: null }) as { on: boolean; img: string | null };
        btn.hidden = !t.on;
        if (t.img === img) return;
        img = t.img;
        if (!denied) {
          paintButton();
          if (menu) {
            const v = menu.querySelector('.mh .vig');
            v?.replaceWith(vig());
          }
        }
      })
      .catch(() => undefined);
  }, 250);
  paintButton();

  return {
    setDenied(d) {
      if (d === denied) return;
      denied = d;
      paintButton();
      renderMenu();
    },
    stop() {
      clearInterval(poll);
      document.removeEventListener('pointerdown', outside, true);
      close(false);
    },
  };
}
