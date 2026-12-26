import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Crop, TriangleAlert } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import { formatDate } from '../../lib/format';
import { cropToRepublish } from './api';

/**
 * Démos en ligne qui montrent encore des parties recadrées (spec bandeau-republier-recadrage §5) : publiées avant le
 * découpage au cadre (16/12), elles gardent des captures entières tant qu'elles ne sont pas republiées. Bandeau au-dessus
 * de la barre de filtres, puis fenêtre avec la liste. Rien ne part d'ici : « Republier » ouvre l'éditeur, fenêtre Publier
 * ouverte. « Plus tard » masque le bandeau jusqu'à la prochaine ouverture de la page, sans rien enregistrer.
 */
interface Item {
  id: string;
  title: string;
  steps: number;
  publishedAt?: string;
}

export function RepublishList({
  ws,
  sandbox,
  demos,
  publishedAt,
  canPublish,
}: {
  ws: string;
  sandbox: boolean;
  /** Démos de la page (Démos ou Sandbox), sans filtre : la page ne compte que les siennes. */
  demos: Array<{ id: string; title: string }>;
  publishedAt: Record<string, string>;
  canPublish: boolean;
}) {
  const { t } = useTranslation();
  const [steps, setSteps] = useState<Record<string, number>>({});
  const [later, setLater] = useState(false);
  const [open, setOpen] = useState(false);
  // Relu à chaque lecture de la page (publishedAt change alors). Lecture en échec : pas de bandeau
  useEffect(() => {
    let live = true;
    void cropToRepublish(ws).then(
      ({ data }) => live && setSteps(Object.fromEntries((data ?? []).map((r) => [r.demo_id, r.steps]))),
    );
    return () => {
      live = false;
    };
  }, [ws, publishedAt]);
  const items: Item[] = demos
    .filter((d) => steps[d.id])
    .map((d) => ({ id: d.id, title: d.title, steps: steps[d.id]!, publishedAt: publishedAt[d.id] }));
  if (!items.length || later) return null;
  const k = sandbox ? 'demos.republish.sandbox' : 'demos.republish.demo';
  const count = items.length;
  return (
    <>
      <div className="rep-band" role="status">
        <TriangleAlert className="rep-band__ic" aria-hidden="true" />
        <div className="rep-band__tx">
          <p className="rep-band__title">{t(`${k}.title`, { count })}</p>
          <p className="rep-band__body">
            {t('demos.republish.risk')} {t(canPublish ? `${k}.do` : `${k}.ask`, { count })}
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
          title={t(`${k}.dialog`)}
          note={canPublish ? t(`${k}.note`) : undefined}
          items={items}
          canPublish={canPublish}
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
  onClose,
}: {
  title: string;
  note?: string;
  items: Item[];
  canPublish: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const list = useRef<HTMLUListElement>(null);
  // Focus à l'ouverture : premier « Republier », ou premier titre sans le droit de publier
  useEffect(() => list.current?.querySelector<HTMLElement>('button, [tabindex]')?.focus(), []);
  return (
    <Modal
      open
      size="md"
      className="rep-dlg"
      icon={<Crop />}
      title={title}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <ul ref={list} className="rep-list">
        {items.map((d) => (
          <li key={d.id} className="rep-item">
            <div className="rep-item__tx">
              <b tabIndex={canPublish ? undefined : -1}>{d.title}</b>
              <span>
                {t('demos.republish.steps', { count: d.steps })}
                {d.publishedAt &&
                  ` · ${t('demos.republish.published', { date: formatDate(d.publishedAt, { day: 'numeric', month: 'short' }) })}`}
              </span>
            </div>
            {canPublish && (
              <Button
                size="sm"
                aria-label={t('demos.republish.goOf', { title: d.title })}
                onClick={() => navigate(`/demos/${d.id}/edit?publier=1`)}
              >
                {t('demos.republish.go')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {note && <p className="rep-note">{note}</p>}
    </Modal>
  );
}
