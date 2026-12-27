import { useCallback, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { getPortal, usePopover } from '@flowdsiml/ui';
import { useTranslation } from 'react-i18next';
import {
  AudioLines,
  Captions,
  CircleHelp,
  EyeOff,
  Milestone,
  Pause,
  Play,
  Scissors,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Webcam,
} from 'lucide-react';
import {
  MAX_PAUSES,
  mmss,
  requestCaptions,
  requestWebcam,
  scaleTicks,
  setVideoEdit,
  type VideoConfig,
  type VideoWebcam,
  type useVideoEdit,
} from './videoModel';
import { normalizeCuts } from '@flowdsiml/core';
import { cutTails, type CutEnd } from './cutEnds';
import { SoundLane } from './SoundLane';
import type { Waveform } from './useWaveform';

/**
 * F7 (L21-03) : carte Montage de l'étape vidéo, sous le canevas. Lire, temps, « Couper ici » C,
 * « Ajouter une pause-étape » P. VIDEO-ZOOM-01 §3 : frise étiquetée (colonne de 112 px), règle des temps en haut,
 * tête de lecture sur toutes les lignes ; lignes Pauses, Son (forme d'onde) et Sous-titres ; raccourcis derrière
 * le bouton « Raccourcis ». §1 : ligne Webcam (20 px) quand l'étape a une webcam à part ; un clic sur sa barre ouvre
 * la section Webcam du panneau.
 */
export function VideoTimeline({
  v,
  dur,
  cuts,
  ends,
  after,
  ed,
  hasVideo,
  wave,
  readOnly,
  notice,
  onPlay,
  soundOn,
  onToggleSound,
  onCut,
  onAddPause,
  onSeek,
  onKey,
  cam,
}: {
  v: VideoConfig;
  dur: number;
  /** Coupes appliquées à la lecture, réunies. */
  cuts: Array<{ from: number; to: number }>;
  /** Coupes demandées, avec leur fin réelle. */
  ends: CutEnd[];
  after: number;
  ed: ReturnType<typeof useVideoEdit>;
  hasVideo: boolean;
  wave: Waveform;
  readOnly: boolean;
  notice: string;
  onPlay: () => void;
  /** VIDEO-ZOOM-01 §2 : son de la vidéo dans l'éditeur (activé par défaut, choix gardé par personne). */
  soundOn: boolean;
  onToggleSound: () => void;
  onCut: () => void;
  onAddPause: () => void;
  onSeek: (ms: number) => void;
  onKey: (e: KeyboardEvent) => void;
  /** §1 : réglages de la bulle ; null sans webcam à part (pas de ligne). */
  cam: VideoWebcam | null;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [keysOpen, setKeysOpen] = useState(false);
  // §3 : les raccourcis s'ouvrent dans un popover (portail), la frise ne bouge pas
  const keysBtn = useRef<HTMLButtonElement>(null);
  const keysPop = useRef<HTMLDivElement>(null);
  const closeKeys = useCallback((focus: boolean) => {
    setKeysOpen(false);
    if (focus) keysBtn.current?.focus();
  }, []);
  const keysPlace = usePopover(keysOpen, keysBtn, keysPop, closeKeys, 'bottom-end');
  const pct = (ms: number) => `${(Math.max(0, Math.min(dur, ms)) / Math.max(1, dur)) * 100}%`;
  // Segments conservés (entre les coupes), titrés par la pause qui y tombe
  const segs: Array<{ from: number; to: number }> = [];
  let at = 0;
  for (const c of cuts) {
    if (c.from > at) segs.push({ from: at, to: c.from });
    at = c.to;
  }
  if (at < dur) segs.push({ from: at, to: dur });
  const ticks = scaleTicks(dur);

  return (
    <div className="vd-tl card" aria-label={t('editor.video.montage')}>
      <div className="vd-bar">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onPlay} disabled={!hasVideo}>
          {ed.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {ed.playing ? t('editor.video.pause') : t('editor.video.play')}
        </button>
        {/* §2 : bouton Son juste après Lire ; enfoncé = son activé, l'infobulle dit l'action */}
        <button
          type="button"
          className="btn btn-secondary btn-sm vd-sound"
          aria-pressed={soundOn}
          data-tip={soundOn ? t('editor.video.soundMute') : t('editor.video.soundUnmute')}
          onClick={onToggleSound}
          disabled={!hasVideo}
        >
          {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          {t('editor.video.sound')}
        </button>
        <span className="vd-time">
          {t('editor.video.time', { now: mmss(ed.t), total: mmss(dur), after: mmss(after) })}
        </span>
        <span className="grow" />
        {!readOnly && (
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onCut}
              aria-pressed={ed.cutStart !== null}
            >
              <Scissors aria-hidden="true" />
              {ed.cutStart !== null ? t('editor.video.cutEnd') : t('editor.video.cut')}{' '}
              <span className="kbd">C</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onAddPause}
              disabled={v.pauses.length >= MAX_PAUSES}
            >
              <Target aria-hidden="true" />
              {t('editor.video.addPause')} <span className="kbd">P</span>
            </button>
          </>
        )}
        {/* §3 : les raccourcis passent derrière un bouton (au lieu d'une ligne de texte sous la frise) */}
        <button
          ref={keysBtn}
          type="button"
          className="btn btn-ghost btn-sm vd-keys-btn"
          aria-expanded={keysOpen}
          aria-controls={`${id}-keys`}
          onClick={() => setKeysOpen((o) => !o)}
        >
          <CircleHelp aria-hidden="true" />
          {t('editor.video.shortcuts')}
        </button>
      </div>
      {keysOpen &&
        createPortal(
          <div
            ref={keysPop}
            id={`${id}-keys`}
            className="fd-pop vd-keys"
            role="dialog"
            aria-label={t('editor.video.shortcuts')}
            style={keysPlace.style}
            data-ready={keysPlace.ready || undefined}
          >
            <p>{t('editor.video.keys')}</p>
          </div>,
          getPortal(keysBtn.current),
        )}
      <div
        className={`vd-tracks${cam ? ' has-cam' : ''}${cam && !cam.show ? ' cam-off' : ''}`}
        tabIndex={0}
        role="group"
        aria-label={t('editor.video.tracksLabel')}
        aria-describedby={`${id}-desc`}
        onKeyDown={onKey}
      >
        {/* §3 : colonne d'étiquettes de 112 px ; chaque ligne dit ce qu'elle est */}
        <div className="vd-labels" aria-hidden="true">
          <span className="vd-lbl vd-lbl--scale" />
          <span className="vd-lbl vd-lbl--pauses">
            <Milestone />
            {t('editor.video.lanes.pauses')}
          </span>
          <span className="vd-lbl vd-lbl--sound">
            <AudioLines />
            <span className="vd-lbl__txt">
              {t('editor.video.lanes.sound')}
              {/* §2 (retouche UX) : « Muet » sous « Son », dans la colonne d'étiquettes ; l'onde reste entière */}
              {!soundOn && (
                <span className="vd-lbl__muted">
                  <VolumeX />
                  {t('editor.video.muted')}
                </span>
              )}
            </span>
          </span>
          <span className="vd-lbl vd-lbl--captions">
            <Captions />
            {t('editor.video.lanes.captions')}
          </span>
          {cam && (
            <span className="vd-lbl vd-lbl--webcam">
              <Webcam />
              <span className="vd-lbl__txt">
                {t('editor.video.lanes.webcam')}
                {/* Masquée : comme « Muet » sous « Son » */}
                {!cam.show && (
                  <span className="vd-lbl__muted">
                    <EyeOff />
                    {t('editor.video.webcam.hidden')}
                  </span>
                )}
              </span>
            </span>
          )}
        </div>
        <div className="vd-lanes">
          <div className="vd-scale" aria-hidden="true">
            {ticks.map((x) => {
              const at = dur > 0 ? x.t / dur : 0;
              // À sa place exacte ; la première calée à gauche, une graduation près de la fin calée à droite
              const shift = at === 0 ? '0' : at > 0.95 ? '-100%' : '-50%';
              return (
                <span key={x.label} style={{ left: pct(x.t), transform: `translateX(${shift})` }}>
                  {x.label}
                </span>
              );
            })}
          </div>
          {/* Un groupe, pas une image : ses pastilles sont des boutons, lus avec leur numéro et leur temps. Le clavier, lui,
              pilote la frise entière (raccourcis) : ils restent hors de la tabulation. */}
          <div
            className="vd-lane vd-track"
            role="group"
            aria-label={t('editor.video.trackSummary', {
              total: mmss(dur),
              segs: segs.length,
              cuts: cuts.length
                ? cuts.map((c) => `${mmss(c.from)}–${mmss(c.to)}`).join(', ')
                : t('editor.video.none'),
              pauses: v.pauses.length ? v.pauses.map((p) => mmss(p.t)).join(', ') : t('editor.video.none'),
            })}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onSeek(((e.clientX - r.left) / r.width) * dur);
            }}
          >
            {/* Sans pause, la ligne garde le fond neutre des lignes vides (pas de barre rose) */}
            {!!v.pauses.length &&
              segs.map((s, i) => {
                const inSeg = v.pauses.find((p) => p.t >= s.from && p.t < s.to);
                return (
                  <span
                    key={i}
                    className="vd-seg"
                    aria-hidden="true"
                    style={{ left: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})` }}
                  >
                    {inSeg?.title}
                  </span>
                );
              })}
            {ed.cutStart !== null && <span className="vd-cutmark" style={{ left: pct(ed.cutStart) }} />}
            {v.pauses.map((p, i) => (
              <button
                key={p.id}
                type="button"
                tabIndex={-1}
                // L21-03 : une pause placée dans une coupe est ignorée à la lecture (contour warning)
                className={`vd-pin${p.id === ed.pause ? ' sel' : ''}${cuts.some((c) => p.t >= c.from && p.t < c.to) ? ' in-cut' : ''}`}
                style={{ left: pct(p.t) }}
                aria-label={t('editor.video.pauseLabel', { n: i + 1, time: mmss(p.t) })}
                aria-current={p.id === ed.pause || undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  setVideoEdit({ pause: p.id });
                  onSeek(p.t);
                }}
              >
                {i + 1}
              </button>
            ))}
            {!v.pauses.length && (
              <span className="vd-empty">
                {readOnly ? t('editor.video.noPausesRo') : t('editor.video.noPauses')}
              </span>
            )}
          </div>
          <SoundLane wave={wave} dur={dur} now={ed.t} muted={!soundOn} onSeek={onSeek} />
          {v.captions.length ? (
            <div
              className="vd-lane vd-subtrack"
              role="group"
              aria-label={t('editor.video.subSummary', { count: v.captions.length })}
            >
              {v.captions.map((c, i) => (
                // Clic sur un sous-titre : la fenêtre « Modifier les sous-titres » du panneau Étape
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  className="vd-subblock"
                  title={t('editor.video.editCaption')}
                  style={{ left: pct(c.from), width: `calc(${pct(c.to)} - ${pct(c.from)})` }}
                  onClick={() => requestCaptions('edit')}
                >
                  {c.text}
                </button>
              ))}
            </div>
          ) : (
            <div className="vd-lane vd-subtrack is-empty">
              <span className="vd-empty">
                {t('editor.video.noCaptions')}
                {!readOnly && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <button
                      type="button"
                      className="vd-gen"
                      aria-description={t('editor.video.generateHint')}
                      onClick={() => requestCaptions('generate')}
                    >
                      <Sparkles aria-hidden="true" />
                      {t('editor.video.generate')}
                    </button>
                  </>
                )}
              </span>
            </div>
          )}
          {cam && (
            // §1 : la bulle est visible sur toute la durée ; un clic ouvre la section Webcam du panneau
            <div className="vd-lane vd-camlane">
              <button
                type="button"
                tabIndex={-1}
                className={`vd-cambar${cam.show ? '' : ' is-off'}`}
                title={t('editor.video.webcam.barAction')}
                onClick={() => requestWebcam()}
              >
                <Webcam aria-hidden="true" />
                <span>
                  {cam.show
                    ? t('editor.video.webcam.bar', {
                        pos: t(
                          `editor.video.webcam.pos${cam.pos[0]!.toUpperCase()}${cam.pos[1]}`,
                        ).toLocaleLowerCase(),
                        size: t(`editor.video.webcam.size${cam.size.toUpperCase()}`).toLocaleLowerCase(),
                      })
                    : t('editor.video.webcam.barHidden')}
                </span>
              </button>
            </div>
          )}
          {/* Recette UX : un passage coupé = une seule bande sur toute la hauteur des lignes, sous leurs contenus */}
          {normalizeCuts(ends, dur || 1).map((c, i) => (
            <span
              key={`c${i}`}
              className="vd-cutcol"
              aria-hidden="true"
              style={{ left: pct(c.from), width: `calc(${pct(c.to)} - ${pct(c.from)})` }}
            />
          ))}
          {/* Prolongation jusqu'à l'image complète suivante : hachures, avec l'heure où la vidéo reprend */}
          {cutTails(ends).map((c, i) => {
            const label = t(c.to >= dur ? 'editor.video.cutTailStop' : 'editor.video.cutTail', {
              time: mmss(c.to >= dur ? c.start : c.to),
            });
            return (
              <span
                key={`t${i}`}
                className="vd-cuttail"
                role="img"
                aria-label={label}
                title={label}
                style={{ left: pct(c.from), width: `calc(${pct(c.to)} - ${pct(c.from)})` }}
                // Posée sur les lignes : un clic y place la tête de lecture, comme à côté
                onClick={(e) => {
                  const r = e.currentTarget.parentElement!.getBoundingClientRect();
                  onSeek(((e.clientX - r.left) / r.width) * dur);
                }}
              />
            );
          })}
          {/* La tête de lecture traverse toutes les lignes */}
          <span className="vd-head" style={{ left: pct(ed.t) }} aria-hidden="true" />
        </div>
      </div>
      <span className="sr-only" id={`${id}-desc`}>
        {t('editor.video.keys')}
      </span>
      <span className="sr-only" role="status">
        {notice}
      </span>
    </div>
  );
}
