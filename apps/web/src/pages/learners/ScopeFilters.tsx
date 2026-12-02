import { useTranslation } from 'react-i18next';
import { Building2, Check, CircleDot, GraduationCap, Layers, Users } from 'lucide-react';
import { FilterMenu } from '../../components/toolbar/ListToolbar';
import { type Filters, type ProgressData } from './progress';
import { cohorts } from '../share/linksCsv';
import { ICON, STATUS_ICON } from './learnersParts';

// ---------------------------------------------------------------------------
// L13-01 : liste
// ---------------------------------------------------------------------------
/**
 * L40 : menus de filtre des apprenants (« Libellé : valeur »). Statut et module seulement dans la liste ;
 * la vue par formation garde Formation, Structure et Groupe.
 */
export function ScopeFilters({
  data,
  f,
  setParam,
  list,
  moduleTitle,
}: {
  data: ProgressData;
  f: Filters;
  setParam: (p: Record<string, string | null>) => void;
  list: boolean;
  moduleTitle?: string | null;
}) {
  const { t } = useTranslation();
  const groups = cohorts(data.learners.map((l) => l.group));
  const mark = (on: boolean) => (on ? <Check {...ICON} /> : <span />);
  const pathTitle = (id: string) => data.paths.find((p) => p.id === id)?.title || t('learners.untitled');
  return (
    <>
      <FilterMenu
        icon={<GraduationCap />}
        label={t('learners.filters.path')}
        value={f.path ? pathTitle(f.path) : t('learners.filters.allF')}
        active={list && !!f.path}
        items={[
          ...(list
            ? [
                {
                  label: t('learners.filters.allF'),
                  icon: mark(!f.path),
                  onSelect: () => setParam({ formation: null, module: null }),
                },
              ]
            : []),
          ...data.paths.map((p) => ({
            label: p.title || t('learners.untitled'),
            icon: mark(f.path === p.id),
            onSelect: () => setParam({ formation: p.id, module: null }),
          })),
        ]}
      />
      {list && f.module && (
        <FilterMenu
          icon={<Layers />}
          label={t('learners.filters.module')}
          value={t('learners.filters.moduleValue', { title: moduleTitle ?? '' })}
          active
          items={[
            {
              label: t('learners.filters.allModules'),
              icon: <span />,
              onSelect: () => setParam({ module: null }),
            },
          ]}
        />
      )}
      {list && (
        <FilterMenu
          icon={<CircleDot />}
          label={t('learners.filters.status')}
          value={f.status ? t(`learners.status.${f.status}`) : t('learners.filters.all')}
          active={!!f.status}
          items={[
            {
              label: t('learners.filters.all'),
              icon: mark(!f.status),
              onSelect: () => setParam({ statut: null }),
            },
            ...(['done', 'active', 'quiz', 'stale'] as const).map((st) => ({
              label: t(`learners.status.${st}`),
              icon: STATUS_ICON[st],
              end: f.status === st ? <Check {...ICON} /> : undefined,
              onSelect: () => setParam({ statut: st }),
            })),
          ]}
        />
      )}
      <FilterMenu
        icon={<Building2 />}
        label={t('learners.filters.structure')}
        value={
          !f.structure
            ? t('learners.filters.allF')
            : f.structure === 'none'
              ? t('learners.noStructure')
              : (data.structures.find((x) => x.id === f.structure)?.name ?? '')
        }
        active={!!f.structure}
        items={[
          {
            label: t('learners.filters.allF'),
            icon: mark(!f.structure),
            onSelect: () => setParam({ structure: null }),
          },
          ...data.structures.map((x) => ({
            label: x.name,
            icon: mark(f.structure === x.id),
            onSelect: () => setParam({ structure: x.id }),
          })),
          {
            label: t('learners.noStructure'),
            icon: mark(f.structure === 'none'),
            onSelect: () => setParam({ structure: 'none' }),
          },
        ]}
      />
      {/* L38-3 : groupe (session de formation) des liens personnalisés */}
      {groups.length > 0 && (
        <FilterMenu
          icon={<Users />}
          label={t('learners.filters.group')}
          value={!f.group ? t('learners.filters.all') : f.group === 'none' ? t('learners.noGroup') : f.group}
          active={!!f.group}
          items={[
            {
              label: t('learners.filters.all'),
              icon: mark(!f.group),
              onSelect: () => setParam({ groupe: null }),
            },
            ...groups.map((g) => ({
              label: g,
              icon: mark(f.group === g),
              onSelect: () => setParam({ groupe: g }),
            })),
            {
              label: t('learners.noGroup'),
              icon: mark(f.group === 'none'),
              onSelect: () => setParam({ groupe: 'none' }),
            },
          ]}
        />
      )}
    </>
  );
}
