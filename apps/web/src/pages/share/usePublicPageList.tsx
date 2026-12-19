import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { endCheck, type MenuItem } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { errorMessage } from '../../lib/errors';
import { accessModesOf, centerCatalog, setPublicPageDemo } from './api';
import { useWorkspace } from '../../workspace/WorkspaceProvider';

type Page = { chosen: string[] | null };
type DemoLike = { id: string; title: string; status: string };

/**
 * r119 : « Afficher dans le catalogue » dans le menu ⋯ d'une démo (barre de démo, carte). Le Catalogue est le
 * Centre de type « Catalogue de démos » : la case ajoute ou retire la démo de ses démos choisies. L'entrée
 * n'existe que si le Catalogue montre des démos choisies (jamais grisée ni « Bientôt » sinon). Réservée aux
 * administrateurs ; indisponible, avec la raison, si la démo n'est pas publiée ou si son accès est restreint.
 */
export function usePublicPageList(wsId: string | undefined) {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useWorkspace();
  const allowed = can('workspace.settings');
  const [page, setPage] = useState<Page | null>(null);
  const [restricted, setRestricted] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!wsId || !allowed) return;
    const [c, a] = await Promise.all([centerCatalog(wsId), accessModesOf(wsId)]);
    const d = c.data?.draft as { kind?: unknown; demos?: unknown } | null | undefined;
    setPage({ chosen: d?.kind === 'demo' && Array.isArray(d.demos) ? (d.demos as string[]) : null });
    setRestricted(new Set((a.data ?? []).filter((x) => x.mode !== 'link').map((x) => x.demo_id)));
  }, [wsId, allowed]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Entrée de menu de la démo (aucune sans Catalogue à démos choisies, ni pour qui ne peut pas le régler). */
  const itemFor = (demo: DemoLike | null | undefined): MenuItem[] => {
    if (!allowed || !page?.chosen || !demo) return [];
    const reason =
      demo.status !== 'published' ? 'unpublished' : restricted.has(demo.id) ? 'restricted' : null;
    const shown = !reason && page.chosen.includes(demo.id);
    return [
      {
        label: t('share.publicPageShow'),
        // CHOIX-01 : icône en tête, coche à droite quand la démo est affichée
        icon: <Globe />,
        end: endCheck(shown),
        checkbox: true,
        current: shown,
        disabled: !!reason,
        hint: reason ? t(`share.publicPageWhy.${reason}`) : undefined,
        onSelect: () =>
          void setPublicPageDemo({ p_demo: demo.id, p_shown: !shown }).then(({ error }) => {
            if (error) toast(errorMessage(t, error), undefined, { tone: 'warning' });
            else toast(t(shown ? 'share.publicPageHidden' : 'share.publicPageShown', { title: demo.title }));
            void load();
          }),
      },
    ];
  };
  return { itemFor, reload: load };
}
