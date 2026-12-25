import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert, ShieldCheck } from 'lucide-react';
import { Button, Modal, Status } from '@flowdsiml/ui';
import { updateWorkspace } from './api';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import './mesure.css';

/** L26-06 : agrégats « visiteurs récurrents » (workspace_returning). */
export type Returning =
  | { enabled: false; gapMinutes: number }
  | {
      enabled: true;
      gapMinutes: number;
      total: number;
      visitors: number;
      avgVisits: number | null;
      topDemos: Array<{ demoId: string; title: string; visitors: number; returning: number }>;
    };

/** « Nouveau » ou « Récurrent · visite n° n » : état en texte avec un point (audit L50 X4). */
export function VisitBadge({ no }: { no: number | null | undefined }) {
  const { t } = useTranslation();
  if (!no) return null;
  return no >= 2 ? (
    <Status size="sm" tone="brand" className="an-visit an-visit-ret">
      {t('analytics.ret.badgeRet', { n: no })}
    </Status>
  ) : (
    <Status size="sm" className="an-visit">
      {t('analytics.ret.badgeNew')}
    </Status>
  );
}

/**
 * L26-08 : fenêtre « Mesure des visites » (gabarit MODAL-01). Réglage réservé aux propriétaires et administrateurs ;
 * les autres rôles lisent l'explication sans pouvoir modifier.
 */
export function MeasureDialog({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const { t } = useTranslation();
  const { current, can, reload } = useWorkspace();
  const toast = useToast();
  const editable = can('workspace.settings');
  const ws = current!;
  const [on, setOn] = useState(ws.visit_measure !== false);
  const [gap, setGap] = useState<30 | 1440>(ws.visit_gap_minutes === 1440 ? 1440 : 30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  // Fermer d'abord la fenêtre : le focus revient au bouton qui l'a ouverte, puis elle est retirée (onClose)
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  /** Enregistré : la page se relit après la fermeture (elle remplace son contenu, fenêtre comprise). */
  const saved = useRef(false);
  const save = async () => {
    setBusy(true);
    const { error } = await updateWorkspace(ws.id, { visit_measure: on, visit_gap_minutes: gap });
    setBusy(false);
    if (error) return setErr(true);
    await reload();
    toast(t('analytics.ret.saved'));
    saved.current = true;
    close();
  };
  return (
    <Modal
      open={open}
      onClose={() => {
        onClose();
        if (saved.current) onSaved?.();
      }}
      size="md"
      className="an-measure"
      icon={<ShieldCheck />}
      title={t('analytics.ret.measureTitle')}
      closeLabel={t('common.close')}
      footer={
        <>
          <Button onClick={close}>{editable ? t('common.cancel') : t('common.close')}</Button>
          {editable && (
            <Button variant="primary" disabled={busy} onClick={() => void save()}>
              {t('common.save')}
            </Button>
          )}
        </>
      }
    >
      {/* Aussi ouverte depuis Paramètres, hors de la zone `.mk` */}
      <div className="mk an-measure__in">
        <div className="setting">
          <div>
            <b id="an-measure-sw">{t('analytics.ret.switch')}</b>
            <p className="t-caption muted" id="an-measure-help">
              {t('analytics.ret.switchHelp')}
            </p>
          </div>
          <span className="switch">
            <input
              type="checkbox"
              role="switch"
              aria-labelledby="an-measure-sw"
              aria-describedby="an-measure-help"
              checked={on}
              disabled={!editable}
              onChange={(e) => setOn(e.target.checked)}
            />
            <span />
          </span>
        </div>
        <fieldset className="an-measure-gap" disabled={!editable || !on}>
          <legend className="t-label">{t('analytics.ret.gapLabel')}</legend>
          <label className="radio">
            <input type="radio" name="an-gap" checked={gap === 30} onChange={() => setGap(30)} />
            {t('analytics.ret.gap30Default')}
          </label>
          <label className="radio">
            <input type="radio" name="an-gap" checked={gap === 1440} onChange={() => setGap(1440)} />
            {t('analytics.ret.gap24h')}
          </label>
          <p className="help">{t('analytics.ret.gapHelp')}</p>
        </fieldset>
        <div className="alert">
          <ShieldCheck aria-hidden="true" />
          <span className="t-caption">{t('analytics.ret.cnil')}</span>
        </div>
        <p className="t-caption muted">{t('analytics.ret.playerNote')}</p>
        <p className="t-caption muted">{t('analytics.ret.offNote')}</p>
        {!editable && <p className="help">{t('analytics.ret.adminOnly')}</p>}
        {err && (
          <p className="error-msg" role="alert">
            <CircleAlert aria-hidden="true" />
            {t('analytics.ret.saveError')}
          </p>
        )}
      </div>
    </Modal>
  );
}
