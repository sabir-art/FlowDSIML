import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, GitCompare, Undo2 } from 'lucide-react';
import type { Manifest } from '@flowdsiml/manifest';
import { Button, EmptyState, StatusBadge } from '@flowdsiml/ui';
import { intlLocale } from '@flowdsiml/core';
import type { DemoEditor } from '../useDemoEditor';
import { liveVersion, versionsOf, versionsSame } from '../api';
import { buildDraftManifest } from '../draftManifest';
import { publishDiff, type PublishDiff } from '../publishDiff';
import { PublishDiffBox } from '../PublishDiffBox';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { LoadError } from '../../../components/Skeleton';
import { useToast } from '../../../components/Toast';
import { formatDateTime } from '../../../lib/format';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { keepUndoToast } from '../useRemoveStep';
import { versionManifest } from './versionManifest';
import './versions.css';

export type VersionRow = NonNullable<Awaited<ReturnType<typeof versionsOf>>['data']>[number];
const MODES = ['link', 'password', 'invite', 'domain'];

/**
 * VE-01 : « Versions publiées » (menu « … » de l'éditeur). En tête, le brouillon s'il diffère de la version en ligne,
 * avec le résumé des différences de la fenêtre Publier ; puis une ligne par version, de la plus récente à la plus
 * ancienne : numéro, « en ligne », date, personne, étapes, accès choisi. « Voir » l'ouvre dans l'Aperçu, en lecture seule.
 * VE-02 : « Revenir à cette version » remplace le brouillon, après confirmation ; « Annuler » 6 s, ou Ctrl Z.
 */
export function VersionsPanel({
  editor,
  names,
  readOnly,
  onView,
  onReverted,
}: {
  editor: DemoEditor;
  /** Noms des membres, par identifiant. */
  names: Record<string, string>;
  readOnly: boolean;
  onView: (manifest: Manifest, note: string) => void;
  /** Le brouillon a changé en entier : la sélection peut désigner un élément qui n'existe plus. */
  onReverted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { current } = useWorkspace();
  const demo = editor.demo!;
  const [rows, setRows] = useState<VersionRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const [opening, setOpening] = useState<number | null>(null);
  const [live, setLive] = useState<{ manifest: unknown; publishedAt: string } | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  // Version à reprendre ; gardée pendant la fermeture de la fenêtre, pour que son texte ne change pas
  const [target, setTarget] = useState<VersionRow | null>(null);
  const [asking, setAsking] = useState(false);
  // La notification agit après un rendu : elle passe par l'éditeur à jour, pas par celui du clic
  const latest = useRef({ editor, onReverted });
  latest.current = { editor, onReverted };

  // Relue après une publication ou un retrait
  useEffect(() => {
    let on = true;
    setFailed(false);
    void versionsOf(demo.id).then(({ data, error }) => {
      if (!on) return;
      if (error) return setFailed(true);
      setRows(data ?? []);
    });
    setLive(null);
    if (demo.current_version_id)
      void liveVersion(demo.current_version_id).then(({ data }) => {
        if (on && data) setLive({ manifest: data.manifest, publishedAt: data.published_at });
      });
    return () => {
      on = false;
    };
  }, [demo.id, demo.current_version_id, demo.status, again]);

  // Versions identiques au brouillon : relues après chaque enregistrement
  const [same, setSame] = useState<string[]>([]);
  const { saveState } = editor;
  useEffect(() => {
    if (saveState === 'saving') return;
    let on = true;
    const timer = window.setTimeout(
      () => void versionsSame(demo.id).then(({ data }) => on && setSame(data ?? [])),
      300,
    );
    return () => {
      on = false;
      window.clearTimeout(timer);
    };
  }, [
    demo,
    saveState,
    editor.steps,
    editor.hotspots,
    editor.questions,
    editor.forms,
    editor.chapters,
    again,
  ]);
  /** Raison d'un retour impossible ou sans effet. */
  const whyNot = (v: VersionRow) =>
    same.includes(v.id)
      ? t('editor.published.revertSame')
      : v.restorable
        ? undefined
        : t('editor.published.revertOld');

  const online = demo.status === 'published';
  const diff: PublishDiff | null = useMemo(() => {
    if (!online || !live) return null;
    try {
      return publishDiff(live, buildDraftManifest(editor, current?.name ?? ''), editor.steps);
    } catch {
      return { kind: 'error' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    online,
    live,
    editor.demo,
    editor.steps,
    editor.hotspots,
    editor.questions,
    editor.forms,
    editor.chapters,
  ]);
  // Démo hors ligne : rien à comparer, le brouillon n'est publié nulle part
  const draft = !online || diff?.kind === 'changes';

  const day = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale(i18n.language), {
      day: 'numeric',
      month: 'short',
      ...(new Date(iso).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    }).format(new Date(iso));

  const view = async (v: VersionRow) => {
    if (opening !== null) return;
    setOpening(v.number);
    const m = await versionManifest(demo.id, v.number);
    setOpening(null);
    if (!m) return toast(t('editor.published.viewFailed'));
    onView(m, t('editor.published.banner', { n: v.number, date: day(v.published_at) }));
  };

  const revert = async (v: VersionRow) => {
    const done = await editor.revertTo(v);
    if (!done) return; // refusé : l'éditeur le dit dans son bandeau
    onReverted();
    const close = toast(
      t('editor.published.reverted', { n: v.number }),
      {
        label: t('common.undo'),
        durationMs: 6000,
        onClick: () =>
          void latest.current.editor.undoEntry(done.entry).then((r) => r && latest.current.onReverted()),
      },
      done.voices ? { detail: t('editor.published.revertedVoices', { count: done.voices }) } : undefined,
    );
    keepUndoToast(done.entry, close);
  };

  if (failed)
    return (
      <LoadError
        title={t('editor.published.errorTitle')}
        body={t('loading.errorBody')}
        onRetry={() => setAgain((n) => n + 1)}
      />
    );
  if (!rows) return <p role="status">{t('common.loading')}</p>;
  if (!rows.length)
    return (
      <EmptyState
        level={3}
        illustration={3}
        title={t('editor.published.emptyTitle')}
        body={t('editor.published.emptyBody')}
      />
    );
  return (
    <div className="vs-panel">
      {draft && (
        <section className="vs-draft" aria-labelledby="vs-draft-t">
          <h3 id="vs-draft-t">{t('editor.published.draft')}</h3>
          {diff?.kind === 'changes' && (
            <>
              <Button
                size="sm"
                icon={<GitCompare />}
                aria-expanded={showDiff}
                onClick={() => setShowDiff((x) => !x)}
              >
                {t(showDiff ? 'editor.published.hideDiff' : 'editor.published.seeDiff')}
              </Button>
              {showDiff && <PublishDiffBox diff={diff} />}
            </>
          )}
        </section>
      )}
      <ul className="vs-list" aria-label={t('editor.rail.versions')}>
        {rows.map((v) => (
          <li key={v.id} className="vs-row">
            <div className="vs-row__tx">
              <b>
                {t('editor.published.name', { n: v.number })}
                {v.online && <StatusBadge tone="success">{t('editor.published.online')}</StatusBadge>}
              </b>
              <span>
                <time dateTime={v.published_at} title={formatDateTime(v.published_at)}>
                  {day(v.published_at)}
                </time>
                {` · ${names[v.published_by] ?? t('history.former')}`}
              </span>
              <span>
                {t('editor.published.steps', { count: v.steps })}
                {MODES.includes(v.access_mode) && ` · ${t(`access.mode.${v.access_mode}`)}`}
              </span>
            </div>
            <Button
              size="sm"
              icon={<Eye />}
              aria-label={t('editor.published.viewOf', { n: v.number })}
              aria-disabled={opening !== null || undefined}
              onClick={() => void view(v)}
            >
              {t('editor.published.view')}
            </Button>
            {!readOnly && (
              <div className="vs-row__do">
                <Button
                  size="sm"
                  icon={<Undo2 />}
                  aria-label={t('editor.published.revertOf', { n: v.number })}
                  aria-disabled={!!whyNot(v) || undefined}
                  title={whyNot(v)}
                  onClick={() => {
                    if (whyNot(v)) return;
                    setTarget(v);
                    setAsking(true);
                  }}
                >
                  {t('editor.published.revert')}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={asking}
        icon={<Undo2 />}
        title={t('editor.published.revertTitle', { n: target?.number ?? '' })}
        body={
          target &&
          // « 20 janv. » finit déjà par un point
          t('editor.published.revertBody', { n: target.number, date: day(target.published_at) }).replace(
            '..',
            '.',
          )
        }
        confirmLabel={t('editor.published.revertOk')}
        onConfirm={async () => {
          if (target) await revert(target);
        }}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}
