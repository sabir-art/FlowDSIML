/**
 * Publication · encart « Depuis la version en ligne » (docs/ux/specs/publication-differences.md, maquette
 * differences.html) : premier bloc du dialogue de publication. Une ligne de résumé, « Voir le détail » replié par défaut
 * (5 lignes au plus, puis « et n autre(s) »), première publication, aucune modification, comparaison impossible.
 */
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown, ChevronDown, ChevronRight, FileDiff, Minus, Pencil, Plus } from 'lucide-react';
import type { DiffLine, DiffTarget, PublishDiff } from './publishDiff';
import { formatDateWith, intlLocale } from '@flowdsiml/core';

const ICONS = { add: Plus, mod: Pencil, mov: ArrowUpDown, del: Minus } as const;
const MAX = 5;

/** « aujourd’hui à 10 h 42 », « hier », « 3 déc. 2026 » ; `form` : forme de la phrase (summary ou same). */
function when(iso: string, lang: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const loc = intlLocale(lang);
  if (diff === 0) {
    const [h, m] = [d.getHours(), String(d.getMinutes()).padStart(2, '0')];
    return { kind: 'today' as const, time: loc === 'fr-FR' ? `${h}\u00a0h\u00a0${m}` : `${h}:${m}` };
  }
  if (diff === 1) return { kind: 'yesterday' as const };
  return {
    kind: 'date' as const,
    date: formatDateWith(loc, { day: 'numeric', month: 'short', year: 'numeric' }, d),
  };
}

export function PublishDiffBox({
  diff,
  onDeletions,
}: {
  diff: PublishDiff | 'loading';
  /** Fenêtre Publier : les étapes supprimées ont leur ligne, avec « Voir » (AG3-6). */
  onDeletions?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const k = 'editor.publishDiff';

  const target = (x: DiffTarget | undefined) => {
    if (!x) return '';
    if (x.kind === 'step')
      return x.title.trim()
        ? t(`${k}.target.stepTitled`, { n: x.n, title: x.title.trim() })
        : t(`${k}.target.step`, { n: x.n });
    if (x.kind === 'keys') return '';
    if (x.list.length === 1) return t(`${k}.target.step`, { n: x.list[0] });
    if (x.list.length > 3) return t(`${k}.target.many`, { count: x.list.length });
    const list = new Intl.ListFormat(intlLocale(i18n.language), {
      type: 'conjunction',
    }).format(x.list.map(String));
    return t(`${k}.target.steps`, { list });
  };
  const text = (l: DiffLine) => {
    const keys =
      l.target?.kind === 'keys' ? l.target.keys.map((x) => t(`${k}.${l.key}Key.${x}`)).join(', ') : '';
    const n = l.target?.kind === 'steps' ? l.target.list[0] : 0;
    const main = t(`${k}.line.${l.key}`, { count: l.count, keys, n });
    // La voix off dit déjà son étape ; les autres catégories ajoutent leur cible après un point médian
    const where = l.key === 'voice' ? '' : target(l.target);
    return where ? `${main} · ${where}` : main;
  };

  let title: string;
  let line: string;
  let muted = false;
  if (diff === 'loading') {
    title = t(`${k}.title.changes`);
    line = t(`${k}.loading`);
    muted = true;
  } else if (diff.kind === 'error') {
    title = t(`${k}.title.changes`);
    line = t(`${k}.error`);
    muted = true;
  } else if (diff.kind === 'first') {
    title = t(`${k}.title.first`);
    line = t(`${k}.first`, { count: diff.steps });
  } else {
    const w = when(diff.at, i18n.language);
    const ctx = diff.kind === 'same' ? 'same' : 'summary';
    const at = t(`${k}.${ctx}When.${w.kind}`, w);
    title = t(`${k}.title.${diff.kind}`);
    line = diff.kind === 'same' ? t(`${k}.same`, { at }) : t(`${k}.summary`, { count: diff.total, at });
  }
  const all = diff !== 'loading' && diff.kind === 'changes' ? diff.lines : [];
  const gone = onDeletions && all.find((l) => l.key === 'stepsRemoved');
  const lines = all.filter((l) => l !== gone);
  const shown = lines.slice(0, MAX);
  const hidden = lines.slice(MAX);
  const first = hidden[0];
  const lower = (s: string) => s.charAt(0).toLocaleLowerCase(i18n.language) + s.slice(1);

  return (
    <section className="publish-diff" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>
        <FileDiff aria-hidden="true" />
        {title}
      </h3>
      <p
        className={muted ? 'publish-diff__muted' : undefined}
        role={diff === 'loading' ? 'status' : undefined}
      >
        {line}
      </p>
      {gone && (
        <p className="publish-diff__gone">
          {t(`${k}.gone`, { count: gone.count })}
          {' · '}
          <button
            type="button"
            className="mk-link-inline"
            aria-label={t(`${k}.goneSee`)}
            onClick={onDeletions}
          >
            {t('editor.todo.see')}
          </button>
        </p>
      )}
      {lines.length > 0 && (
        <>
          <button
            type="button"
            className="publish-diff__toggle"
            aria-expanded={open}
            aria-controls={`${id}-d`}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            {t(open ? `${k}.hide` : `${k}.show`)}
          </button>
          <ul id={`${id}-d`} className="publish-diff__rows" hidden={!open}>
            {shown.map((l) => {
              const Icon = ICONS[l.tone];
              return (
                <li key={l.key}>
                  <span className={`publish-diff__ri is-${l.tone}`} aria-hidden="true">
                    <Icon />
                  </span>
                  {text(l)}
                </li>
              );
            })}
            {first && (
              <li className="publish-diff__more">
                {hidden.length === 1
                  ? t(`${k}.moreOne`, { line: lower(text(first)) })
                  : t(`${k}.more`, { count: hidden.length })}
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}
