import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import { formatDate } from '../../lib/format';
import { demosDataToUpdate, demosToReview, scormPackagesOf } from './api';

/**
 * Démos en ligne à revoir (spec bandeau-republier-recadrage §5, §7 et §8) : un recadrage, un masquage ou des données
 * d'avant la mise à jour, qu'une republication applique, ou une vidéo à vérifier. Bandeau au-dessus de la barre de filtres, puis fenêtre avec
 * la liste. Rien ne part d'ici : « Republier » ouvre l'éditeur, fenêtre Publier ouverte ; « Ouvrir » mène à l'étape vidéo.
 * « Plus tard » masque le bandeau jusqu'à la prochaine ouverture de la page, sans rien enregistrer.
 */
interface Item {
  id: string;
  title: string;
  /** Étapes recadrées. */
  crops: number;
  masks: boolean;
  /** Contenu publié à mettre à jour (image importée, webcam, variables). */
  data: boolean;
  /** Étapes vidéo à vérifier. */
  videos: string[];
  publishedAt?: string;
  /** DX-01 : paquets SCORM faits depuis la version en ligne, à régénérer après la republication. */
  files: number;
}
type Row = Pick<Item, 'crops' | 'masks' | 'data' | 'videos'>;
const toRepublish = (d: Row) => d.crops > 0 || d.masks || d.data;

export function RepublishList({
  ws,
  sandbox,
  demos,
  publishedAt,
  canPublish,
  onFiles,
}: {
  ws: string;
  sandbox: boolean;
  /** Démos de la page (Démos ou Sandbox), sans filtre : la page ne compte que les siennes. */
  demos: Array<{ id: string; title: string; current_version_id: string | null }>;
  publishedAt: Record<string, string>;
  canPublish: boolean;
  /** Ouvre « Où elle est diffusée » ; absent sans le droit d'ouvrir Diffuser. */
  onFiles?: (demoId: string) => void;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [packages, setPackages] = useState<Array<{ demo_id: string; version_id: string | null }>>([]);
  const [later, setLater] = useState(false);
  const [open, setOpen] = useState(false);
  // Relu à chaque lecture de la page (publishedAt change alors). Lecture en échec : pas de bandeau
  useEffect(() => {
    let live = true;
    void Promise.all([demosToReview(ws), demosDataToUpdate(ws)]).then(async ([review, update]) => {
      if (!live) return;
      const all: Record<string, Row> = {};
      for (const r of review.data ?? []) if (r.online) all[r.demo_id] = { ...r, data: false };
      for (const r of update.data ?? [])
        all[r.demo_id] = { ...(all[r.demo_id] ?? { crops: 0, masks: false, videos: [] }), data: true };
      setRows(all);
      const stale = Object.keys(all).filter((id) => toRepublish(all[id]!));
      if (!stale.length) return;
      const files = await scormPackagesOf(stale);
      if (live) setPackages(files.data ?? []);
    });
    return () => {
      live = false;
    };
  }, [ws, publishedAt]);
  const items: Item[] = demos
    .filter((d) => rows[d.id])
    .map((d) => {
      const { crops, masks, data, videos } = rows[d.id]!;
      const files = packages.filter(
        (x) => x.demo_id === d.id && x.version_id === d.current_version_id,
      ).length;
      return { id: d.id, title: d.title, crops, masks, data, videos, files, publishedAt: publishedAt[d.id] };
    });
  if (!items.length || later) return null;
  const crops = items.some((d) => d.crops > 0);
  const masks = items.some((d) => d.masks);
  const data = items.some((d) => d.data);
  const videos = items.some((d) => d.videos.length > 0);
  // Une seule raison dans la page : son texte. Plusieurs : un seul bandeau, qui dit quoi faire
  const why =
    videos && (crops || masks || data)
      ? 'mixed'
      : videos
        ? 'videos'
        : data
          ? crops || masks
            ? 'several'
            : 'data'
          : crops && masks
            ? 'both'
            : masks
              ? 'masks'
              : null;
  const k = sandbox ? 'demos.republish.sandbox' : 'demos.republish.demo';
  const text = why ? `${k}.${why}` : k;
  const count = items.length;
  const ask = !canPublish && why !== 'videos';
  return (
    <>
      <div className="rep-band" role="status">
        <TriangleAlert className="rep-band__ic" aria-hidden="true" />
        <div className="rep-band__tx">
          <p className="rep-band__title">{t(`${text}.title`, { count })}</p>
          <p className="rep-band__body">
            {!why && `${t('demos.republish.risk')} `}
            {t(ask ? `${k}.ask` : `${text}.do`, { count })}
          </p>
        </div>
        <div className="rep-band__acts">
          <Button size="sm" onClick={() => setOpen(true)}>
            {t(`${k}.see`, { count })}
          </Button>
          <button type="button" className="rep-later" onClick={() => setLater(true)}>
            {t('demos.republish.later')}
          </button>
        </div>
      </div>
      {open && (
        <RepublishDialog
          title={t(crops || masks || data ? `${k}.dialog` : 'demos.republish.videosTitle')}
          note={canPublish ? t(`${k}.note`) : undefined}
          items={items}
          canPublish={canPublish}
          onFiles={
            onFiles &&
            ((id) => {
              setOpen(false);
              onFiles(id);
            })
          }
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function RepublishDialog({
  title,
  note,
  items,
  canPublish,
  onFiles,
  onClose,
}: {
  title: string;
  note?: string;
  items: Item[];
  canPublish: boolean;
  onFiles?: (demoId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const list = useRef<HTMLDivElement>(null);
  // Focus à l'ouverture : premier « Republier », ou premier titre sans le droit de publier
  useEffect(() => list.current?.querySelector<HTMLElement>('button, [tabindex]')?.focus(), []);
  const toPublish = items.filter(toRepublish);
  const toCheck = items.filter((d) => d.videos.length > 0);
  /** « 2 étapes recadrées · masquage à mettre à jour · publiée le 12 déc. » */
  const reason = (d: Item) =>
    [
      d.crops > 0 && t('demos.republish.steps', { count: d.crops }),
      d.masks && t(d.crops > 0 ? 'demos.republish.masksItem' : 'demos.republish.masksOnly'),
      d.data && t(d.crops > 0 || d.masks ? 'demos.republish.dataItem' : 'demos.republish.dataOnly'),
      d.publishedAt &&
        t('demos.republish.published', {
          date: formatDate(d.publishedAt, { day: 'numeric', month: 'short' }),
        }),
    ]
      .filter(Boolean)
      .join(' · ');
  const files = (d: Item) => {
    if (!d.files) return null;
    const text = t('demos.republish.files', { count: d.files });
    return onFiles ? (
      <button type="button" className="rep-files" onClick={() => onFiles(d.id)}>
        {text}
      </button>
    ) : (
      <span>{text}</span>
    );
  };
  const line = (d: Item, detail: string, button: ReactNode, more?: ReactNode) => (
    <li key={d.id} className="rep-item">
      <div className="rep-item__tx">
        <b tabIndex={button ? undefined : -1}>{d.title}</b>
        <span>{detail}</span>
        {more}
      </div>
      {button}
    </li>
  );
  return (
    <Modal
      open
      size="md"
      className="rep-dlg"
      icon={<RefreshCw />}
      title={title}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div ref={list} className="rep-body">
        {toPublish.length > 0 && (
          <ul className="rep-list">
            {toPublish.map((d) =>
              line(
                d,
                reason(d),
                canPublish && (
                  <Button
                    size="sm"
                    aria-label={t('demos.republish.goOf', { title: d.title })}
                    onClick={() => navigate(`/demos/${d.id}/edit?publier=1`)}
                  >
                    {t('demos.republish.go')}
                  </Button>
                ),
                files(d),
              ),
            )}
          </ul>
        )}
        {toPublish.length > 0 && note && (
          <p className="rep-note">
            {note} {t('demos.republish.exported')}
          </p>
        )}
        {toCheck.length > 0 && (
          <section>
            {toPublish.length > 0 && <h3 className="rep-h">{t('demos.republish.videosTitle')}</h3>}
            <ul className="rep-list">
              {toCheck.map((d) =>
                line(
                  d,
                  t('demos.republish.videosItem', { count: d.videos.length }),
                  <Button
                    size="sm"
                    aria-label={t('demos.republish.openOf', { title: d.title })}
                    onClick={() => navigate(`/demos/${d.id}/edit?step=${d.videos[0]}`)}
                  >
                    {t('demos.republish.open')}
                  </Button>,
                ),
              )}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
