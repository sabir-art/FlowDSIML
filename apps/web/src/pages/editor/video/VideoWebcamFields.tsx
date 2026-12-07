import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowDownRight, ArrowUpLeft, ArrowUpRight, EyeOff, Webcam } from 'lucide-react';
import type { WebcamPos, WebcamSize } from '@flowdsiml/player-core';
import { Row, Section, SegmentedIcons } from '../../../components/inspector/Inspector';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { asVideo, useWebcamRequest, type VideoWebcam } from './videoModel';

const DEFAULT: VideoWebcam = { show: true, pos: 'br', size: 'm' };

/**
 * VIDEO-ZOOM-01 §1 : section Webcam du panneau de l'étape vidéo (maquette video-zoom-01/webcam-editeur.html, D et E),
 * après Sous-titres et avant Lecture, seulement si l'étape a une webcam à part. Afficher, Position, Taille ; effet
 * immédiat sur le canevas, enregistré comme les autres réglages de l'étape. Masquée : Position et Taille inactives,
 * avec la note.
 */
export function VideoWebcamFields({
  editor,
  step,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const v = asVideo(step.video);
  const cam = v.webcam ?? DEFAULT;
  const showRef = useRef<HTMLInputElement>(null);
  // Clic sur la barre Webcam de la frise : focus sur « Afficher » (après le focus que le panneau donne en s'ouvrant)
  const request = useWebcamRequest();
  const seen = useRef(request);
  useEffect(() => {
    if (request === seen.current) return;
    seen.current = request;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        showRef.current?.scrollIntoView({ block: 'nearest' });
        showRef.current?.focus();
      }),
    );
  }, [request]);
  if (!step.webcam_path) return null;

  const save = (patch: Partial<VideoWebcam>) =>
    editor.updateStep(step.id, {
      video: { ...v, webcam: { ...cam, ...patch } } as unknown as StepRow['video'],
    });
  const off = !cam.show;
  const pos: { value: WebcamPos; label: string; icon: React.ReactNode }[] = [
    {
      value: 'tl',
      label: t('editor.video.webcam.posTl'),
      icon: <ArrowUpLeft size={15} aria-hidden="true" />,
    },
    {
      value: 'tr',
      label: t('editor.video.webcam.posTr'),
      icon: <ArrowUpRight size={15} aria-hidden="true" />,
    },
    {
      value: 'bl',
      label: t('editor.video.webcam.posBl'),
      icon: <ArrowDownLeft size={15} aria-hidden="true" />,
    },
    {
      value: 'br',
      label: t('editor.video.webcam.posBr'),
      icon: <ArrowDownRight size={15} aria-hidden="true" />,
    },
  ];
  const sizes: { value: WebcamSize; label: string; icon: null; text: true }[] = [
    { value: 's', label: t('editor.video.webcam.sizeS'), icon: null, text: true },
    { value: 'm', label: t('editor.video.webcam.sizeM'), icon: null, text: true },
    { value: 'l', label: t('editor.video.webcam.sizeL'), icon: null, text: true },
  ];
  return (
    <Section
      className="vd-cam"
      title={
        <>
          <Webcam className="vd-cam__ic" size={14} aria-hidden="true" />
          {t('editor.video.webcam.title')}
        </>
      }
    >
      <div className="setting">
        <span className="t-label" id={`${id}-show`}>
          {t('editor.video.webcam.show')}
        </span>
        <span className="switch">
          <input
            ref={showRef}
            type="checkbox"
            role="switch"
            aria-label={t('editor.video.webcam.showAria')}
            disabled={readOnly}
            checked={cam.show}
            onChange={(e) => save({ show: e.target.checked })}
          />
          <span />
        </span>
      </div>
      <div className={`vd-cam__row vd-cam__row--pos${off ? ' is-dis' : ''}`} aria-disabled={off || undefined}>
        <Row label={t('editor.video.webcam.position')}>
          <SegmentedIcons
            value={cam.pos}
            onChange={(p) => save({ pos: p })}
            options={pos}
            label={t('editor.video.webcam.positionAria')}
            disabled={readOnly || off}
          />
        </Row>
      </div>
      <div className={`vd-cam__row${off ? ' is-dis' : ''}`} aria-disabled={off || undefined}>
        <Row label={t('editor.video.webcam.size')}>
          <SegmentedIcons
            value={cam.size}
            onChange={(s) => save({ size: s })}
            options={sizes}
            label={t('editor.video.webcam.sizeAria')}
            disabled={readOnly || off}
          />
        </Row>
      </div>
      {off && (
        <p className="vd-cam__note">
          <EyeOff size={13} aria-hidden="true" />
          {t('editor.video.webcam.hiddenNote')}
        </p>
      )}
    </Section>
  );
}
