/**
 * Mes démos : vue liste (tableau) et vue grille (cartes). Déplacé de DemosPage.tsx tel quel (rangement, aucun
 * changement de fonction ni d'affichage) ; la page fournit les données et les actions par `ctx`.
 */
import type { DragEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Tables } from '@flowdsiml/supabase-types';
import { StatusBadge } from '@flowdsiml/ui';
import { completionRate, type ContentType } from '@flowdsiml/core';
import { typeArtSvg } from '@flowdsiml/player-core';
import { TypeBadge } from '../../components/TypeBadge';
import { formatDateTime, formatNumber, formatRelativeShort } from '../../lib/format';
import { Menu, type MenuItem } from '../../components/Menu';
import { MessageSquare } from 'lucide-react';
import { CardTags, type useWorkspaceTags } from '../../components/Tags';
import type { DemoStatusKey } from './demoStatus';
import type { Stats } from './home';

type Demo = Tables<'demos'>;
type FolderRow = Tables<'folders'>;

/** Ce que la page donne à chaque carte ou ligne : données chargées, état et actions. */
export interface DemoItemCtx {
  sandbox: boolean;
  editable: boolean;
  stats: Record<string, Stats>;
  covers: Record<string, string>;
  stepCounts: Record<string, number>;
  deadCounts: Record<string, number>;
  lockedIds: Set<string>;
  /** RE-02 : commentaires ouverts et le premier d'entre eux ; absent : aucun. */
  comments: Record<string, DemoComments>;
  folders: FolderRow[];
  tagStore: ReturnType<typeof useWorkspaceTags>;
  typeOf: (d: Demo) => ContentType;
  statusOf: (d: Demo) => DemoStatusKey;
  toneOf: (d: Demo) => Parameters<typeof StatusBadge>[0]['tone'];
  hintOf: (d: Demo) => string | undefined;
  menuFor: (d: Demo) => Array<MenuItem | 'separator'>;
  demoDrag: (d: Demo) => { draggable?: boolean; onDragStart?: (e: DragEvent) => void };
  duplicate: (d: Demo) => void;
  /** r013 : démo à laquelle une capture en cours, dans ce navigateur, ajoute des étapes. */
  capturing?: string;
  /** r107 : sélection multiple ; absente pour un lecteur (aucune case). */
  pick?: DemoPick;
}

export interface DemoComments {
  open: number;
  step_id: string;
  comment_id: string;
}

/** r107 : état et gestes de la sélection, fournis par la page. */
export interface DemoPick {
  has: (id: string) => boolean;
  /** Au moins une démo sélectionnée : les cases restent visibles sur toutes les cartes. */
  any: boolean;
  /** Case touchée ; `range` : Maj + clic (plage depuis la dernière case touchée). */
  toggle: (id: string, range: boolean) => void;
  /** En-tête de la liste : tout le filtre en cours, ou rien. */
  toggleAll: (on: boolean) => void;
}

/** Case d'une démo (carte ou ligne). Maj + clic coche la plage ; Espace coche la seule case. */
function PickBox({ d, pick }: { d: Demo; pick: DemoPick }) {
  const { t } = useTranslation();
  return (
    <input
      type="checkbox"
      data-pick={d.id}
      checked={pick.has(d.id)}
      aria-label={t('demos.sel.select', { title: d.title })}
      onClick={(e) => {
        e.stopPropagation();
        pick.toggle(d.id, e.shiftKey);
      }}
      onChange={() => undefined}
    />
  );
}

/** RE-02 : nombre de commentaires ouverts ; le clic ouvre l'éditeur sur le premier (adresse déjà lue par l'éditeur). */
function CommentsPill({ d, c }: { d: Demo; c: DemoComments | undefined }) {
  const { t } = useTranslation();
  if (!c?.open) return null;
  return (
    <Link
      className="demo-com"
      to={`/demos/${d.id}/edit?step=${c.step_id}&comment=${c.comment_id}`}
      aria-label={t('demos.comments.goTo', { count: c.open, title: d.title })}
      data-tip={t('demos.comments.open', { count: c.open })}
    >
      <MessageSquare aria-hidden="true" />
      {formatNumber(c.open)}
    </Link>
  );
}

function CapturingPill() {
  const { t } = useTranslation();
  return (
    <span className="lc-pill lc-pill--on">
      <span className="lc-dot" aria-hidden="true" />
      {t('live.title')}
    </span>
  );
}

// ===== Vue liste =====

export function DemoTable({ demos, ctx }: { demos: Demo[]; ctx: DemoItemCtx }) {
  const { t } = useTranslation();
  return (
    <div className="fd-card demo-table-wrap">
      <table className="demo-table">
        <caption className="sr-only">{t('demos.listCaption')}</caption>
        <thead>
          <tr>
            {ctx.pick && (
              <th scope="col" className="sel-col">
                <HeadBox demos={demos} pick={ctx.pick} />
              </th>
            )}
            <th scope="col" className="dt-title">
              {t('demos.colName')}
            </th>
            {!ctx.sandbox && (
              <th scope="col" className="dt-md">
                {t('ctype.col')}
              </th>
            )}
            <th scope="col" className="dt-md">
              {t('demos.colStatus')}
            </th>
            {/* Décision UX du 22/11 : Dossier et Complétion masquées sous 1 280 px */}
            <th scope="col" className="dt-xl">
              {t('demos.colFolder')}
            </th>
            <th scope="col">{t('tags.title')}</th>
            <th scope="col" className="r dt-md">
              {t('demos.colViews')}
            </th>
            <th scope="col" className="r dt-xl">
              {t('demos.colCompletion')}
            </th>
            <th scope="col">{t('demos.colUpdated')}</th>
            <th scope="col">
              <span className="sr-only">{t('demos.colActions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {demos.map((d) => {
            const s = ctx.stats[d.id];
            const rate = s ? Math.round(completionRate(s.visitors, s.completions) * 100) : 0;
            return (
              <tr key={d.id} {...ctx.demoDrag(d)}>
                {ctx.pick && (
                  <td className="sel-col">
                    <PickBox d={d} pick={ctx.pick} />
                  </td>
                )}
                <td>
                  <span className="dt-name">
                    <span className="dt-thumb" aria-hidden="true">
                      {ctx.covers[d.id] ? (
                        <img src={ctx.covers[d.id]} alt="" loading="lazy" />
                      ) : (
                        <TypeArt type={ctx.typeOf(d)} />
                      )}
                    </span>
                    <Link to={`/demos/${d.id}/edit`}>{d.title}</Link>
                    {ctx.capturing === d.id && <CapturingPill />}
                    <CommentsPill d={d} c={ctx.comments[d.id]} />
                  </span>
                </td>
                {!ctx.sandbox && (
                  <td className="dt-md">
                    <TypeBadge type={ctx.typeOf(d)} tone />
                  </td>
                )}
                <td className="dt-md">
                  <span className="dt-status">
                    <StatusBadge tone={ctx.toneOf(d)} title={ctx.hintOf(d)} aria-description={ctx.hintOf(d)}>
                      {t(`status.${ctx.statusOf(d)}`)}
                    </StatusBadge>
                    {ctx.lockedIds.has(d.id) && (
                      <StatusBadge tone="attention" title={t('rules.accessToFixHelp')}>
                        {t('rules.accessToFix')}
                      </StatusBadge>
                    )}
                  </span>
                </td>
                <td className="fd-muted dt-xl">
                  {ctx.folders.find((f) => f.id === d.folder_id)?.name ?? '—'}
                </td>
                <td>
                  <CardTags demo={d} store={ctx.tagStore} editable={ctx.editable} list />
                </td>
                <td className="r num dt-md">{formatNumber(s?.views ?? 0)}</td>
                <td className="r nowrap dt-xl">
                  <span className="dt-rate">
                    <span className="dt-bar" aria-hidden="true">
                      <span style={{ width: `${rate}%` }} />
                    </span>
                    <span className="num">{`${rate}\u00a0%`}</span>
                  </span>
                </td>
                <td className="fd-muted nowrap">
                  <time dateTime={d.updated_at} title={formatDateTime(d.updated_at)}>
                    {formatRelativeShort(d.updated_at)}
                  </time>
                </td>
                <td className="r">
                  <Menu wide label={t('demos.actions', { title: d.title })} items={ctx.menuFor(d)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ===== Vue grille =====

export function DemoGrid({
  demos,
  ctx,
  lead,
}: {
  demos: Demo[];
  ctx: DemoItemCtx;
  /** r013 : carte « Capture en cours », avant les démos. */
  lead?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ul className="demo-grid">
      {lead}
      {demos.map((d) => {
        const s = ctx.stats[d.id];
        const on = !!ctx.pick?.has(d.id);
        const cls = ctx.pick ? (ctx.pick.any ? ' sel-shown' : ' sel-hover') : '';
        return (
          <li
            key={d.id}
            {...ctx.demoDrag(d)}
            className={`fd-card demo-card${cls}`}
            onKeyDown={(e) => {
              // DSH-05 : ⌘D / Ctrl+D duplique la démo dont la carte a le focus
              if (ctx.editable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                ctx.duplicate(d);
              }
            }}
          >
            {ctx.pick && (
              // La pastille entière coche la case (cible de 32 px)
              <label className="sel-pick">
                <PickBox d={d} pick={ctx.pick} />
              </label>
            )}
            {on && <span className="sel-ring" aria-hidden="true" />}
            {!ctx.sandbox && <TypeBadge type={ctx.typeOf(d)} cover tone />}
            <div className={`demo-cover${ctx.covers[d.id] ? ' fd-player-scope' : ''}`} aria-hidden="true">
              {on && <span className="sel-veil" />}
              {ctx.covers[d.id] ? (
                <img src={ctx.covers[d.id]} alt="" loading="lazy" />
              ) : (
                <TypeArt type={ctx.typeOf(d)} />
              )}
            </div>
            <div className="demo-body">
              <div className="demo-head">
                <h3>
                  {/* Lien étendu : toute la carte est cliquable */}
                  <Link className="demo-link" to={`/demos/${d.id}/edit`}>
                    {d.title}
                  </Link>
                </h3>
                <Menu wide label={t('demos.actions', { title: d.title })} items={ctx.menuFor(d)} />
              </div>
              <div className="demo-meta">
                {ctx.capturing === d.id && <CapturingPill />}
                <StatusBadge tone={ctx.toneOf(d)} title={ctx.hintOf(d)} aria-description={ctx.hintOf(d)}>
                  {t(`status.${ctx.statusOf(d)}`)}
                </StatusBadge>
                {ctx.lockedIds.has(d.id) && (
                  <StatusBadge tone="attention" title={t('rules.accessToFixHelp')}>
                    {t('rules.accessToFix')}
                  </StatusBadge>
                )}
                <CommentsPill d={d} c={ctx.comments[d.id]} />
                {!(ctx.stepCounts[d.id] ?? 0) ? (
                  // r108 §1 : avant la première capture, « 0 étape · à compléter » (ou « 0 page »)
                  <span>
                    {ctx.sandbox ? t('sandboxPage.pages', { count: 0 }) : t('demos.steps', { count: 0 })} ·{' '}
                    {t('demos.toComplete')}
                  </span>
                ) : (
                  <span>
                    {/* L48-G §4 : un Sandbox dit toujours son nombre de pages */}
                    {ctx.sandbox && <>{t('sandboxPage.pages', { count: ctx.stepCounts[d.id] ?? 0 })} · </>}
                    {ctx.sandbox && (ctx.deadCounts[d.id] ?? 0) > 0 && (
                      <>
                        <span className="sb-dead-count">
                          {t('sandboxPage.deadLinks', { count: ctx.deadCounts[d.id] })}
                        </span>{' '}
                        ·{' '}
                      </>
                    )}
                    {d.status === 'published' ? (
                      <>
                        {t('demos.views', { count: s?.views ?? 0, n: formatNumber(s?.views ?? 0) })} ·{' '}
                        {t('demos.leads', { count: s?.leads ?? 0, n: formatNumber(s?.leads ?? 0) })} ·{' '}
                      </>
                    ) : (
                      !ctx.sandbox && <>{t('demos.steps', { count: ctx.stepCounts[d.id] ?? 0 })} · </>
                    )}
                    <time dateTime={d.updated_at} title={formatDateTime(d.updated_at)}>
                      {formatRelativeShort(d.updated_at)}
                    </time>
                  </span>
                )}
              </div>
              <CardTags demo={d} store={ctx.tagStore} editable={ctx.editable} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** En-tête de la liste : « Tout sélectionner », à trois états (rien, partiel, tout). */
function HeadBox({ demos, pick }: { demos: Demo[]; pick: DemoPick }) {
  const { t } = useTranslation();
  const n = demos.filter((d) => pick.has(d.id)).length;
  const all = n > 0 && n === demos.length;
  return (
    <input
      type="checkbox"
      checked={all}
      ref={(el) => {
        if (el) el.indeterminate = n > 0 && !all;
      }}
      aria-label={t('demos.sel.selectAllAria')}
      onChange={() => pick.toggleAll(!all)}
    />
  );
}

/**
 * r108 §1 : illustration du type de la démo quand elle n'a ni vignette ni capture (dessin partagé avec le Catalogue
 * public, packages/player-core/typeArt). Texte statique, aucune donnée de l'utilisateur.
 */
export function TypeArt({ type }: { type: ContentType }) {
  return (
    <span className="demo-art" dangerouslySetInnerHTML={{ __html: typeArtSvg(type, 'demo-art__svg') }} />
  );
}
