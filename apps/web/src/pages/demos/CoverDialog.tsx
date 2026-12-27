/**
 * r108 §2 (spec mes-demos-selection-vignettes) : « Changer la vignette… » depuis le menu « ⋯ » d'une carte.
 * Fenêtre de 640 px :
 * - en tête, la vignette actuelle en grand ;
 * - une grille à sélection simple : « Vignette par défaut » (illustration du type), puis les étapes qui ont une
 *   image (miniature 16:10, numéro et titre), contour de r095 sur le choix ;
 * - « Annuler », « Utiliser cette vignette ».
 * Une démo sans image n'a que « Vignette par défaut », avec une aide.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageIcon } from 'lucide-react';
import type { ContentType } from '@flowdsiml/core';
import type { Tables } from '@flowdsiml/supabase-types';
import { Button, Modal } from '@flowdsiml/ui';
import type { CoverSource } from '../../lib/cover';
import { coverStepId } from '../../lib/coverPath';
import { coverSteps, signedCaptureUrls } from './api';
import { hiddenStep } from '../../lib/hiddenStep';
import { TypeArt } from './DemoList';

type Demo = Tables<'demos'>;
type Step = CoverSource & { position: number; title: string | null };
/** Choix de la grille : une étape, ou la vignette par défaut. */
export type CoverChoice = { step: CoverSource } | 'default';

export function CoverDialog({
  demo,
  type,
  current,
  onClose,
  onApply,
}: {
  demo: Demo;
  type: ContentType;
  /** Adresse de la vignette affichée aujourd'hui (choisie ou première capture), sinon l'illustration. */
  current: string | null;
  onClose: () => void;
  onApply: (choice: CoverChoice) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const from = coverStepId(demo.cover_path);
  const [pick, setPick] = useState<string>(from ?? 'default');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const r = await coverSteps(demo.id);
      const list = (r.data ?? []).filter((s) => !!s.image_path && !hiddenStep(s.options)) as Step[];
      if (!live) return;
      setSteps(list);
      if (!list.length) return;
      const signed = await signedCaptureUrls(list.map((s) => s.image_path!));
      const byPath = new Map((signed.data ?? []).map((x) => [x.path, x.signedUrl]));
      if (live) setThumbs(Object.fromEntries(list.map((s) => [s.id, byPath.get(s.image_path!) ?? ''])));
    })();
    return () => {
      live = false;
    };
  }, [demo.id]);

  const chosen = pick === 'default' ? 'default' : steps?.find((s) => s.id === pick);
  // Rien à changer : même étape qu'aujourd'hui, ou défaut alors qu'aucune vignette n'est choisie
  const same = pick === (from ?? (demo.cover_path ? '' : 'default'));
  const apply = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      await onApply(chosen === 'default' ? 'default' : { step: chosen });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      size="md"
      className="cov-dlg"
      icon={<ImageIcon />}
      title={t('demos.cover.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={!chosen || same || busy} onClick={() => void apply()}>
            {t('demos.cover.apply')}
          </Button>
        </>
      }
    >
      <div className="cov-now" aria-hidden="true">
        {current ? <img src={current} alt="" /> : <TypeArt type={type} />}
      </div>
      <div className="cov-grid" role="radiogroup" aria-label={t('demos.cover.choices')}>
        <CoverTile
          id="default"
          label={t('demos.cover.default')}
          on={pick === 'default'}
          onPick={setPick}
          art={<TypeArt type={type} />}
        />
        {(steps ?? []).map((s) => (
          <CoverTile
            key={s.id}
            id={s.id}
            label={t('demos.cover.step', { n: s.position + 1, title: s.title || t('demos.cover.untitled') })}
            on={pick === s.id}
            onPick={setPick}
            art={thumbs[s.id] ? <img src={thumbs[s.id]} alt="" loading="lazy" /> : null}
          />
        ))}
      </div>
      {steps && !steps.length && <p className="fd-help">{t('demos.cover.noStep')}</p>}
    </Modal>
  );
}

function CoverTile({
  id,
  label,
  on,
  art,
  onPick,
}: {
  id: string;
  label: string;
  on: boolean;
  art: React.ReactNode;
  onPick: (id: string) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      className={`cov-tile${on ? ' is-on' : ''}`}
      onClick={() => onPick(id)}
    >
      <span className="cov-thumb" aria-hidden="true">
        {art}
      </span>
      <span className="cov-label">{label}</span>
    </button>
  );
}
