import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Info, Layers, Link2, Package } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { publicDemoUrl } from '../../lib/embed';
import { formatDate, formatNumber, formatRelativeShort } from '../../lib/format';
import { embedViews, listDiffusions } from './distribute';
import type { PassCriterion, ScormVersion } from './scormPackage';
import { StatusBadge } from '@flowdsiml/ui';
import type { DemoInfo, ScormSettings } from './distributeTypes';

type Info = DemoInfo;

// ===== Où elle est diffusée (L16-08) =====

export type WhereRow = { key: string } & (
  | { kind: 'direct'; url: string; views: number; active: boolean }
  | { kind: 'center'; title: string; active: boolean }
  | { kind: 'intranet'; host: string; views: number; last: string }
  | { kind: 'declared'; host: string; date: string }
  | {
      kind: 'scorm';
      version: ScormVersion;
      date: string;
      author: string | null;
      n: number | null;
      old: boolean;
      regenerate: { n: number; settings: Partial<ScormSettings> } | null;
    }
);

export async function whereRows(
  info: Info,
  publicLinks: boolean,
  expiresAt: string | null,
): Promise<WhereRow[]> {
  const { demo, version } = info;
  const [diff, views, paths, center, direct] = await Promise.all([
    listDiffusions(demo.id),
    embedViews(demo.id),
    supabase.from('path_modules').select('path_id, paths(title)').eq('demo_id', demo.id).limit(20),
    supabase
      .from('training_centers')
      .select('published_at')
      .eq('workspace_id', demo.workspace_id)
      .maybeSingle(),
    supabase
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('demo_id', demo.id)
      .eq('type', 'demo_view')
      .is('embed_origin', null),
  ]);
  const authors = new Map<string, string>();
  const ids = [...new Set(diff.map((d) => d.created_by).filter((x): x is string => !!x))];
  if (ids.length) {
    const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids);
    for (const p of data ?? []) if (p.full_name) authors.set(p.id, p.full_name);
  }
  const out: WhereRow[] = [];
  if (version) {
    const expired = expiresAt ? Date.parse(expiresAt) <= Date.now() : false;
    out.push({
      key: 'direct',
      kind: 'direct',
      url: publicDemoUrl(demo.id).replace(/^https?:\/\//, ''),
      views: direct.count ?? 0,
      active: publicLinks && !expired,
    });
  }
  for (const p of (paths.data ?? []) as Array<{ path_id: string; paths?: { title?: string } | null }>) {
    if (!p.paths?.title) continue;
    out.push({
      key: `path-${p.path_id}`,
      kind: 'center',
      title: p.paths.title,
      active: !!center.data?.published_at,
    });
  }
  const seen = new Set<string>();
  for (const v of views) {
    if (v.origin.startsWith('scorm:')) continue;
    let host = v.origin;
    try {
      host = new URL(v.origin).host || v.origin;
    } catch {
      /* origine brute */
    }
    seen.add(host);
    out.push({ key: `view-${host}`, kind: 'intranet', host, views: v.views, last: v.last_at });
  }
  for (const d of diff.filter((x) => x.kind === 'intranet' && !seen.has(x.label)))
    out.push({ key: d.id, kind: 'declared', host: d.label, date: d.last_at });
  for (const d of diff.filter((x) => x.kind === 'scorm').slice(0, 5)) {
    const st = d.settings as {
      version?: ScormVersion;
      pass?: PassCriterion;
      stats?: boolean;
      number?: number;
    };
    const old = !!version && d.version_id !== version.id;
    out.push({
      key: d.id,
      kind: 'scorm',
      version: st.version ?? '1.2',
      date: d.last_at,
      author: (d.created_by && authors.get(d.created_by)) || null,
      n: st.number ?? null,
      old,
      regenerate:
        old && version
          ? {
              n: version.number,
              settings: {
                version: st.version ?? '1.2',
                criterion: st.pass?.kind === 'quiz' ? 'quiz' : 'steps',
                min: st.pass?.kind === 'quiz' ? st.pass.min : undefined,
                stats: !!st.stats,
              },
            }
          : null,
    });
  }
  return out;
}

export function WherePanel({
  rows,
  onRegenerate,
}: {
  rows: WhereRow[] | null;
  onRegenerate: (s: Partial<ScormSettings>) => void;
}) {
  const { t } = useTranslation();
  if (rows === null) return <p className="muted">{t('common.loading')}</p>;
  // BADGE-01 : pastille de statut de chaque lieu de diffusion
  const badge = (text: string, tone: 'success' | 'attention' | 'neutral') => (
    <StatusBadge tone={tone}>{text}</StatusBadge>
  );
  const line = (
    r: WhereRow,
  ): { icon: ReactNode; title: string; mono?: string; detail?: string; act: ReactNode } => {
    switch (r.kind) {
      case 'direct':
        return {
          icon: <Link2 />,
          title: t('distribute.where.direct'),
          mono: r.url,
          detail: r.views
            ? t('distribute.where.views', { count: r.views, n: formatNumber(r.views) })
            : undefined,
          act: badge(
            t(r.active ? 'distribute.where.active' : 'distribute.where.disabled'),
            r.active ? 'success' : 'neutral',
          ),
        };
      case 'center':
        return {
          icon: <Layers />,
          title: t('distribute.where.center'),
          detail: t('distribute.where.path', { title: r.title }),
          act: r.active ? badge(t('distribute.where.active'), 'success') : null,
        };
      case 'intranet':
        return {
          icon: <Globe />,
          title: t('distribute.where.intranet'),
          mono: r.host,
          detail: t('distribute.where.seen', {
            count: r.views,
            n: formatNumber(r.views),
            when: formatRelativeShort(r.last),
          }),
          act: badge(t('distribute.where.active'), 'success'),
        };
      case 'declared':
        return {
          icon: <Globe />,
          title: t('distribute.where.intranet'),
          mono: r.host,
          detail: t('distribute.where.declared', { date: formatDate(r.date) }),
          act: null,
        };
      case 'scorm':
        return {
          icon: <Package />,
          title: t('distribute.where.lms', { version: r.version }),
          detail: t(r.author ? 'distribute.where.scormBy' : 'distribute.where.scorm', {
            date: formatDate(r.date),
            author: r.author ?? '',
            n: r.n ?? '—',
          }),
          act: (
            <>
              {badge(
                t(r.old ? 'distribute.where.old' : 'distribute.where.upToDate'),
                r.old ? 'attention' : 'neutral',
              )}
              {r.regenerate && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onRegenerate(r.regenerate!.settings)}
                >
                  {t('distribute.where.regenerate', { n: r.regenerate.n })}
                </button>
              )}
            </>
          ),
        };
    }
  };
  return (
    <>
      {rows.length === 0 ? (
        <div className="empty dif-empty" role="status">
          <p className="muted">{t('distribute.where.empty')}</p>
        </div>
      ) : (
        <ul className="dif-list">
          {rows.map((r) => {
            const l = line(r);
            return (
              <li key={r.key}>
                <span className="ic" aria-hidden="true">
                  {l.icon}
                </span>
                <span>
                  <b>{l.title}</b>
                  {l.mono && <small className="t-mono">{l.mono}</small>}
                  {l.detail && (
                    <small>
                      {l.mono ? ' · ' : ''}
                      {l.detail}
                    </small>
                  )}
                </span>
                <span className="act">{l.act}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="alert dif-alert">
        <Info aria-hidden="true" />
        <span className="t-caption">{t('distribute.where.note')}</span>
      </div>
    </>
  );
}
