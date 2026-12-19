import { useRef, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, CircleAlert, GripVertical, LayoutList } from 'lucide-react';
import type { CenterDraft } from './centerDraft';
import './center-catalogue.css';

const ICON = { size: 18, 'aria-hidden': true } as const;

/**
 * r119 : section « Démos affichées » du Catalogue de démos (reprise de l'ancienne Paramètres › Page publique) :
 * toutes les démos publiées, ou des démos choisies dans un ordre donné (glisser ou flèches). `demos` : les démos
 * montrables (publiées, accès ouvert, hors dossier restreint), dans l'ordre du serveur.
 */
export function CatalogDemosCard({
  draft,
  demos,
  update,
}: {
  draft: CenterDraft;
  demos: Array<{ id: string; title: string }>;
  update: (patch: Partial<CenterDraft>) => void;
}) {
  const { t } = useTranslation();
  const drag = useRef<string | null>(null);
  const mode = Array.isArray(draft.demos) ? 'chosen' : 'all';
  const known = new Set(demos.map((d) => d.id));
  const picked = (Array.isArray(draft.demos) ? draft.demos : []).filter((x) => known.has(x));
  // Les démos choisies dans leur ordre, puis les autres
  const ordered = [
    ...picked.map((x) => demos.find((d) => d.id === x)!),
    ...demos.filter((d) => !picked.includes(d.id)),
  ];
  const noneChosen = mode === 'chosen' && picked.length === 0;
  const setPicked = (list: string[]) => update({ demos: list });
  const move = (demoId: string, to: number) => {
    const list = picked.filter((x) => x !== demoId);
    list.splice(Math.max(0, Math.min(to, list.length)), 0, demoId);
    setPicked(list);
  };
  const toggle = (demoId: string, on: boolean) =>
    setPicked(on ? [...picked, demoId] : picked.filter((x) => x !== demoId));
  const onDrop = (e: DragEvent, target: string) => {
    e.preventDefault();
    const from = drag.current;
    drag.current = null;
    if (from && from !== target && picked.includes(target)) move(from, picked.indexOf(target));
  };

  return (
    <section className="fd-card" id="catalog-demos" tabIndex={-1} aria-labelledby="c-demos">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <LayoutList {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-demos">
          {t('catalog.demos')}
        </h2>
      </div>
      <p className="fd-help cat-sub">{t('catalog.demosSub')}</p>
      <div className="cat-modes" role="radiogroup" aria-labelledby="c-demos">
        {(['all', 'chosen'] as const).map((m) => (
          <label key={m} className="cat-mode">
            <input
              type="radio"
              name="catalog-mode"
              checked={mode === m}
              aria-describedby={`cat-m-${m}`}
              onChange={() => update({ demos: m === 'all' ? 'all' : picked })}
            />
            <span>
              <b>{t(`catalog.mode.${m}.name`)}</b>
              <span className="fd-help" id={`cat-m-${m}`}>
                {t(`catalog.mode.${m}.help`)}
              </span>
            </span>
          </label>
        ))}
      </div>
      {mode === 'chosen' &&
        (demos.length === 0 ? (
          <p className="fd-help cat-note">{t('catalog.noDemo')}</p>
        ) : (
          <>
            {/* §18.6 : lignes à filets de 52 px, l'écart est porté par la hauteur des lignes */}
            <ul className="cat-pick" data-gap-exempt="" aria-label={t('catalog.pickLabel')}>
              {ordered.map((d) => {
                const on = picked.includes(d.id);
                const at = picked.indexOf(d.id);
                return (
                  <li
                    key={d.id}
                    className={on ? 'is-on' : undefined}
                    draggable={on}
                    onDragStart={() => (drag.current = d.id)}
                    onDragOver={(e) => on && drag.current && e.preventDefault()}
                    onDrop={(e) => onDrop(e, d.id)}
                  >
                    <span className="cat-pick__grip" aria-hidden="true">
                      {on && <GripVertical size={16} />}
                    </span>
                    <input
                      type="checkbox"
                      className="cat-pick__box"
                      checked={on}
                      aria-label={t('catalog.show', { title: d.title })}
                      onChange={(e) => toggle(d.id, e.target.checked)}
                    />
                    <b className="cat-pick__name">{d.title}</b>
                    <span className="cat-pick__grow" />
                    {on && (
                      <>
                        <button
                          type="button"
                          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                          aria-label={t('catalog.moveUp', { title: d.title })}
                          aria-disabled={at === 0 || undefined}
                          onClick={() => at > 0 && move(d.id, at - 1)}
                        >
                          <ArrowUp aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                          aria-label={t('catalog.moveDown', { title: d.title })}
                          aria-disabled={at === picked.length - 1 || undefined}
                          onClick={() => at < picked.length - 1 && move(d.id, at + 1)}
                        >
                          <ArrowDown aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className={noneChosen ? 'fd-error cat-note' : 'fd-help cat-note'} role="status">
              {noneChosen && <CircleAlert size={14} aria-hidden="true" />}
              {noneChosen ? t('catalog.pickNone') : t('catalog.picked', { count: picked.length })}
            </p>
          </>
        ))}
    </section>
  );
}
