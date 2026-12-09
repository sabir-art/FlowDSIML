/**
 * P1-2 « Depuis une autre démo… » (spec editeur-densite-p1.md §2.4, maquette lot3-editeur/depuis-demo-*-1440, qui fait
 * foi : 720 px). À gauche, les démos de l'espace ouvert (recherche, 40 px par ligne) ; à droite, les étapes de la démo
 * choisie, en grille de 3, à cocher. Toutes les démos lisibles sont listées, sauf la démo ouverte (« Dupliquer » sert
 * pour elle) : une démo archivée est sélectionnable, avec la pastille « Archivée » (spec 3b52e6c6) ; une démo sans
 * étape est grisée, « Aucune étape ». La copie est faite par l'éditeur, tout ou rien (copySteps.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Layers, Search } from 'lucide-react';
import { Button, Modal, StatusBadge } from '@flowdsiml/ui';
import { contentType, foldText } from '@flowdsiml/core';
import { importSource, importableDemos, importableStepKinds, signedUrls } from '../api';
import type { HotspotRow, StepRow } from '../types';
import './steps-import.css';

interface DemoItem {
  id: string;
  title: string;
  kind: string | null;
  status: string;
}

export function StepsImportDialog({
  workspaceId,
  demoId,
  onClose,
  onAdd,
}: {
  workspaceId: string;
  /** Démo ouverte : jamais proposée. */
  demoId: string;
  onClose: () => void;
  /** Étapes choisies, dans l'ordre de leur démo, avec leurs hotspots. */
  onAdd: (src: { steps: StepRow[]; hotspots: HotspotRow[] }) => void;
}) {
  const { t } = useTranslation();
  const [demos, setDemos] = useState<DemoItem[] | null>(null);
  const [types, setTypes] = useState<Map<string, { total: number; html: number; video: number }>>(new Map());
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [src, setSrc] = useState<{ steps: StepRow[]; hotspots: HotspotRow[] } | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());

  // Démos de l'espace ouvert (RLS) et types d'étapes, pour la mention « Captures », « HTML », « Sandbox »
  useEffect(() => {
    let on = true;
    void Promise.all([importableDemos(workspaceId), importableStepKinds(workspaceId)]).then(([d, k]) => {
      if (!on) return;
      const list = ((d.data ?? []) as DemoItem[]).filter((x) => x.id !== demoId);
      const map = new Map<string, { total: number; html: number; video: number }>();
      for (const s of (k.data ?? []) as Array<{ demo_id: string; kind: string }>) {
        const c = map.get(s.demo_id) ?? { total: 0, html: 0, video: 0 };
        c.total++;
        if (s.kind === 'html') c.html++;
        if (s.kind === 'video') c.video++;
        map.set(s.demo_id, c);
      }
      setTypes(map);
      setDemos(list);
      const first = list.find((x) => (map.get(x.id)?.total ?? 0) > 0);
      if (first) setOpen(first.id);
    });
    return () => {
      on = false;
    };
  }, [workspaceId, demoId]);

  // Étapes de la démo choisie et leurs vignettes
  useEffect(() => {
    if (!open) return;
    let on = true;
    setSrc(null);
    setPicked(new Set());
    void importSource(open).then(async ([s, h]) => {
      const steps = (s.data ?? []) as StepRow[];
      const paths = steps.map((x) => x.image_path).filter((p): p is string => !!p);
      const signed = paths.length ? ((await signedUrls('captures', paths, 3600)).data ?? []) : [];
      if (!on) return;
      setThumbs(
        Object.fromEntries(signed.flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : []))),
      );
      setSrc({ steps, hotspots: (h.data ?? []) as HotspotRow[] });
    });
    return () => {
      on = false;
    };
  }, [open]);

  const shown = useMemo(() => {
    const k = foldText(q.trim());
    return (demos ?? []).filter((d) => !k || foldText(d.title).includes(k));
  }, [demos, q]);
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const add = () => {
    if (!src || !picked.size) return;
    onAdd({ steps: src.steps.filter((s) => picked.has(s.id)), hotspots: src.hotspots });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      className="si-modal"
      icon={<Layers />}
      title={t('editor.import.title')}
      closeLabel={t('common.close')}
      footerLead={t('editor.import.count', { count: picked.size })}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" aria-disabled={!picked.size || undefined} onClick={add}>
            {t('editor.import.add')}
          </Button>
        </>
      }
    >
      <div className="si-body">
        <div className="si-list">
          <label className="fd-toolbar__search si-search">
            <span className="sr-only">{t('editor.import.search')}</span>
            <Search aria-hidden="true" />
            <input
              className="fd-input"
              type="search"
              placeholder={t('editor.import.search')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <ul aria-label={t('editor.import.demos')}>
            {shown.map((d) => {
              const c = types.get(d.id) ?? { total: 0, html: 0, video: 0 };
              const ro = c.total === 0;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    className={`si-demo${open === d.id ? ' is-on' : ''}${ro ? ' is-empty' : ''}`}
                    aria-pressed={open === d.id}
                    aria-disabled={ro || undefined}
                    onClick={() => !ro && setOpen(d.id)}
                  >
                    <b>{d.title}</b>
                    <span className="si-mu">
                      {ro ? (
                        t('editor.import.noSteps')
                      ) : d.status === 'archived' ? (
                        <StatusBadge>{t('editor.import.archived')}</StatusBadge>
                      ) : (
                        t(`ctype.short.${contentType(d, c)}`)
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {demos && !shown.length && <p className="si-mu">{t('editor.import.none')}</p>}
        </div>
        <div className="si-grid" role="group" aria-label={t('editor.import.steps')}>
          {src?.steps.map((s, i) => {
            const on = picked.has(s.id);
            const url = s.image_path ? thumbs[s.image_path] : undefined;
            return (
              <label key={s.id} className={`si-pick${on ? ' is-on' : ''}`}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(s.id)} />
                <span className="si-thumb">{url && <img src={url} alt="" />}</span>
                <span className={`si-box${on ? ' is-on' : ''}`} aria-hidden="true">
                  {on && <Check />}
                </span>
                <span className="si-pl">
                  {i + 1}. {s.title || t('editor.stepN', { n: i + 1 })}
                </span>
              </label>
            );
          })}
          {src && !src.steps.length && <p className="si-mu">{t('editor.import.empty')}</p>}
        </div>
      </div>
    </Modal>
  );
}
