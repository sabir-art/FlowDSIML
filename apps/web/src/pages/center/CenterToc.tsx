import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * r109 B3 (Z4-06) : sommaire collant des réglages du centre, sous l'aperçu, à partir de 1280 px.
 * Chaque entrée fait défiler jusqu'à sa carte et pose le focus sur son titre ; la section visible porte
 * aria-current="true". Les entrées sont des boutons : l'app route par le fragment de l'adresse (#/center).
 */
export function CenterToc({ catalog }: { catalog: boolean }) {
  const { t } = useTranslation();
  const items: Array<{ id: string; label: string }> = [
    { id: 'c-kind', label: t('center.demo.kind') },
    { id: 'c-url', label: t('center.address') },
    { id: 'c-id', label: t('center.identity') },
    { id: 'c-style', label: t('center.style') },
    catalog
      ? { id: 'c-demos', label: t('catalog.demos') }
      : { id: 'c-vis', label: t('center.sections.title') },
    { id: 'c-foot', label: t('center.footer') },
    { id: 'c-acc', label: t('center.access') },
  ];
  const ids = items.map((i) => i.id).join('|');
  const [current, setCurrent] = useState(items[0]?.id ?? '');

  // Section visible : la dernière dont le haut est passé sous la ligne de lecture (96 px) ; en bas de page, la
  // dernière. Tout défilement compte (la page peut défiler dans un conteneur de l'app).
  useEffect(() => {
    const list = ids.split('|');
    let frame = 0;
    const update = () => {
      frame = 0;
      const tops = list.map((id) => {
        const card = document.getElementById(id)?.closest('section');
        return { id, top: card ? card.getBoundingClientRect().top : Infinity };
      });
      // Bas de page : le conteneur qui fait défiler les cartes (la fenêtre, ou un conteneur de l'app) est au bout
      const first = document.getElementById(list[0] ?? '');
      const root = first ? scroller(first) : document.scrollingElement;
      const atEnd = root
        ? root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4
        : false;
      const passed = tops.filter((x) => x.top <= 96);
      const next = atEnd ? list[list.length - 1] : (passed[passed.length - 1]?.id ?? list[0]);
      if (next) setCurrent(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);

  function go(id: string) {
    const title = document.getElementById(id);
    const card = title?.closest('section');
    if (!title || !card) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    setCurrent(id);
  }

  return (
    <nav className="pvw-toc" aria-labelledby="pvw-toc-t">
      <p className="pvw-toc__t" id="pvw-toc-t">
        {t('center.toc')}
      </p>
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          className="pvw-toc__a"
          aria-current={current === i.id ? 'true' : undefined}
          onClick={() => go(i.id)}
        >
          {i.label}
        </button>
      ))}
    </nav>
  );
}

/** Ancêtre qui défile (overflow auto ou scroll et contenu plus haut que lui), sinon la page. */
function scroller(el: HTMLElement): Element | null {
  for (let cur = el.parentElement; cur; cur = cur.parentElement) {
    const o = getComputedStyle(cur).overflowY;
    if ((o === 'auto' || o === 'scroll') && cur.scrollHeight > cur.clientHeight) return cur;
  }
  return document.scrollingElement;
}
