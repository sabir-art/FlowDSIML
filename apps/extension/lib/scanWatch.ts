import type { PxRect } from './geometry';
import { dedupe, visible, walk, type Detection, type Hit } from './scan';
import { maskExcerpt } from './pii';
import { mergeTouching } from './zoneMerge';

/**
 * Repérage tenu à jour jusqu'à l'image : la page peut défiler, se décaler ou changer entre le clic et la prise de l'image.
 * Chaque donnée repérée est suivie image par image, et sa zone couvre toutes ses places. Page immobile : mêmes zones que
 * `scanPage`.
 */

/** Une relecture complète pendant l'attente ne doit pas ralentir la page ; au-delà, elle attend la fin. */
const FAST_MS = 8;

interface Track {
  hit: Hit;
  /** Places vues, une liste par image d'affichage (une boîte par ligne de texte). */
  seen: PxRect[][];
}

const box = (r: DOMRect): PxRect => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** Place d'une donnée à cet instant ; vide si elle n'est plus dans la page. */
function placesOf(hit: Hit): PxRect[] {
  if ('el' in hit) return hit.el.isConnected ? [box(hit.el.getBoundingClientRect())] : [];
  if (!hit.node.isConnected || hit.node.length < hit.end) return [];
  const r = document.createRange();
  r.setStart(hit.node, hit.start);
  r.setEnd(hit.node, hit.end);
  return Array.from(r.getClientRects(), box);
}

/** Boîte qui couvre toutes les autres. */
export function cover(list: readonly PxRect[]): PxRect {
  const left = Math.min(...list.map((r) => r.left));
  const top = Math.min(...list.map((r) => r.top));
  return {
    left,
    top,
    width: Math.max(...list.map((r) => r.left + r.width)) - left,
    height: Math.max(...list.map((r) => r.top + r.height)) - top,
  };
}

/** Zones d'une donnée : une par ligne de texte, étendue à toutes ses places. */
export function zonesOf(seen: readonly PxRect[][]): PxRect[] {
  const shown = seen.filter((s) => s.length > 0);
  const first = shown[0];
  if (!first) return [];
  // Retour à la ligne changé en route : une seule zone, sur l'ensemble
  if (shown.some((s) => s.length !== first.length)) return [cover(shown.flat())];
  return first.map((_, i) => cover(shown.map((s) => s[i]!)));
}

/** Écart au-delà duquel une donnée est dite déplacée, en pixels CSS. */
const MOVED_PX = 2;
/**
 * 0.4.33 : la donnée a-t-elle bougé entre l'appui et l'image ? Une valeur par zone de `zonesOf`. La zone couvre
 * alors plus que la donnée, et l'écran de vérification le dit. Où était la donnée au moment exact de l'image, on ne
 * le devine pas : c'est l'auteur qui réduit la zone, en regardant l'image.
 */
export function movedOf(seen: readonly PxRect[][]): boolean[] {
  const shown = seen.filter((s) => s.length > 0);
  const first = shown[0];
  if (!first) return [];
  if (shown.some((s) => s.length !== first.length)) return [true];
  const far = (a: PxRect, b: PxRect) =>
    Math.abs(a.left - b.left) > MOVED_PX ||
    Math.abs(a.top - b.top) > MOVED_PX ||
    Math.abs(a.width - b.width) > MOVED_PX ||
    Math.abs(a.height - b.height) > MOVED_PX;
  return first.map((place, i) => shown.some((s) => far(s[i]!, place)));
}

const same = (a: Hit, b: Hit) =>
  'el' in a
    ? 'el' in b && a.el === b.el
    : 'node' in b && a.node === b.node && a.start === b.start && a.end === b.end;

/** Commence le suivi ; `stop` rend les zones de la fenêtre, une fois l'image prise. */
export function watchPage(root: ParentNode = document.body): { stop: () => Detection[] } {
  const tracks: Track[] = [];
  let cost = 0;
  let changed = false;
  let frame = 0;
  /** Une hauteur de fenêtre de marge : ce qui peut entrer à l'écran pendant l'attente. */
  const near = (r: PxRect) => r.top < innerHeight * 2 && r.top + r.height > -innerHeight;
  const search = () => {
    const from = performance.now();
    const known = new Map<Node, Track[]>();
    for (const t of tracks) {
      const key = 'el' in t.hit ? t.hit.el : t.hit.node;
      known.set(key, [...(known.get(key) ?? []), t]);
    }
    walk(root, false, (hit) => {
      if (known.get('el' in hit ? hit.el : hit.node)?.some((t) => same(t.hit, hit))) return;
      if (placesOf(hit).some(near)) tracks.push({ hit, seen: [] });
    });
    changed = false;
    cost = performance.now() - from;
  };
  const look = () => {
    for (const t of tracks) t.seen.push(placesOf(t.hit));
  };
  const watcher = new MutationObserver(() => (changed = true));
  watcher.observe(document, { subtree: true, childList: true, characterData: true });
  const tick = () => {
    if (changed && cost < FAST_MS) search();
    look();
    frame = requestAnimationFrame(tick);
  };
  search();
  look();
  frame = requestAnimationFrame(tick);
  return {
    stop: () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      search();
      look();
      // 0.4.33 : zones de même nature qui se touchent réunies ; une zone agrandie le dit
      return mergeTouching(
        dedupe(
          tracks.flatMap((t) => {
            const moved = movedOf(t.seen);
            return zonesOf(t.seen).flatMap((rect, i) =>
              visible(rect)
                ? [
                    {
                      type: t.hit.type,
                      rect,
                      excerpt: t.hit.type === 'zone' ? '' : maskExcerpt(t.hit.type, t.hit.value),
                      ...(moved[i] ? { grown: true } : {}),
                    },
                  ]
                : [],
            );
          }),
        ),
      );
    },
  };
}
