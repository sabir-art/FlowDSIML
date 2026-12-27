import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CircleCheck, Download, Info, Package, Pencil, RefreshCw } from 'lucide-react';
import { SUPABASE_URL } from '../../lib/env';
import { download } from '../export/exportData';
import { clearScormJob, useScormJob } from './scormJobs';
import type { PassCriterion, ScormOptions } from './scormPackage';
import { DatasetNote, formatSize, Segmented } from './distributeParts';
import type { DemoInfo, ScormSettings } from './distributeTypes';
import { refusalText, refusalUnknown } from '../export/exportTicket';
import { BusyButton } from '../../components/BusyButton';

type Info = DemoInfo;

// ===== SCORM (L16-01 à 04) =====

export const passOf = (s: ScormSettings): PassCriterion =>
  s.criterion === 'quiz' ? { kind: 'quiz', min: s.min } : { kind: 'steps' };

/** Réglages initiaux : génération en cours, sinon « Générer la version n » (mêmes réglages), sinon défauts. */
export function scormDefaults(
  fromJob: ScormOptions | undefined,
  preset: Partial<ScormSettings> | null,
  quizThreshold: number | null,
): ScormSettings {
  const criterion = (fromJob?.pass.kind ?? preset?.criterion ?? 'steps') === 'quiz' && quizThreshold !== null;
  return {
    version: fromJob?.version ?? preset?.version ?? '1.2',
    criterion: criterion ? 'quiz' : 'steps',
    min: (fromJob?.pass.kind === 'quiz' ? fromJob.pass.min : undefined) ?? preset?.min ?? quizThreshold ?? 70,
    stats: fromJob?.stats ?? preset?.stats ?? false,
  };
}

export function ScormPanel({
  info,
  s,
  change,
  retry,
  onOpenStep,
}: {
  info: Info;
  s: ScormSettings;
  change: (patch: Partial<ScormSettings>) => void;
  retry: () => void;
  onOpenStep: (stepId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const job = useScormJob(info.demo.id);
  const quiz = info.manifest?.quiz?.mode === 'quiz' ? info.manifest.quiz : null;
  const state = job?.state;
  const trackHost = useMemo(() => {
    try {
      return new URL(SUPABASE_URL).host;
    } catch {
      return SUPABASE_URL;
    }
  }, []);
  const rows: Array<[string, string]> = [
    [
      t('distribute.scorm.row.status'),
      s.criterion === 'quiz'
        ? t('distribute.scorm.desc.statusQuiz', { min: s.min })
        : t('distribute.scorm.desc.statusSteps'),
    ],
    ...(s.criterion === 'quiz'
      ? ([[t('distribute.scorm.row.score'), t('distribute.scorm.desc.score')]] as Array<[string, string]>)
      : []),
    [t('distribute.scorm.row.resume'), t('distribute.scorm.desc.resume')],
    [t('distribute.scorm.row.time'), t('distribute.scorm.desc.time')],
  ];
  const pct = state?.status === 'running' && state.total ? Math.round((100 * state.done) / state.total) : 0;

  return (
    <>
      {state?.status === 'running' && (
        <div className="dif-block" role="status">
          <div className="row between dif-run">
            <span className="row dif-run-l">
              <span className="spinner" aria-hidden="true" />
              <b>{t('distribute.scorm.generating')}</b>
            </span>
            {state.total > 0 && (
              <span className="t-caption muted num">
                {t('distribute.scorm.progress', { done: state.done, total: state.total })}
              </span>
            )}
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-label={t('distribute.scorm.progressLabel')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="t-caption muted dif-run-note">{t('distribute.scorm.canClose')}</p>
        </div>
      )}
      {state?.status === 'ready' && job && (
        <div className="dif-block">
          <div className="alert alert-success" role="status">
            <CircleCheck aria-hidden="true" />
            <span>
              <b>{t('distribute.scorm.readyTitle')}</b> {t('distribute.scorm.readyText')}
            </span>
          </div>
          <div className="dif-file">
            <span className="dif-file-ic" aria-hidden="true">
              <Package />
            </span>
            <span className="grow">
              <b>{state.build.name}</b>
              <span className="t-caption muted">
                {t('distribute.scorm.fileMeta', {
                  size: formatSize(state.build.bytes.length, i18n.language),
                  version: job.opts.version,
                  n: state.build.versionNumber,
                  pass:
                    job.opts.pass.kind === 'quiz'
                      ? t('distribute.scorm.passQuiz', { min: job.opts.pass.min })
                      : t('distribute.scorm.passSteps'),
                })}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => download(state.build.bytes, state.build.name, 'application/zip')}
            >
              <Download aria-hidden="true" />
              {t('distribute.scorm.download')}
            </button>
          </div>
        </div>
      )}
      {state?.status === 'error' && (
        <div className="alert alert-danger dif-block" role="alert">
          <AlertTriangle aria-hidden="true" />
          <span>
            <b>{t('distribute.scorm.errTitle')}</b>{' '}
            {state.error.code === 'IMAGE' && state.error.step
              ? t('distribute.scorm.errImage', { n: state.error.step.n })
              : state.error.code === 'TOO_BIG'
                ? t('distribute.scorm.errSize')
                : state.error.refusal
                  ? // L27 (a) : refus du ticket, même phrase que dans la fenêtre d'export
                    refusalText(t, state.error.refusal)
                  : t('distribute.scorm.errServer')}
            <span className="row dif-err-actions">
              {state.error.code !== 'IMAGE' &&
                (!state.error.refusal || refusalUnknown(state.error.refusal)) && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
                    <RefreshCw aria-hidden="true" />
                    {t('distribute.scorm.retry')}
                  </button>
                )}
              {state.error.code === 'IMAGE' && state.error.step && (
                // L16-04 : action d'aspect lien (couleur, soulignement, crayon)
                <button
                  type="button"
                  className="mk-link-inline dif-link-btn"
                  onClick={() => onOpenStep(state.error.step!.id)}
                >
                  <Pencil aria-hidden="true" />
                  {t('distribute.scorm.openStep', { n: state.error.step.n })}
                </button>
              )}
            </span>
          </span>
        </div>
      )}
      <p className="muted dif-intro">{t('distribute.scorm.intro')}</p>
      <DatasetNote manifest={info.manifest} text={t('distribute.scorm.dataset')} />
      <fieldset className="dif-fs" disabled={state?.status === 'running'}>
        <div className="dif-two">
          <div>
            <span className="t-label dif-lbl" id={`${id}-ver`}>
              {t('distribute.scorm.version')}
            </span>
            <Segmented
              labelledBy={`${id}-ver`}
              value={s.version}
              onChange={(v) => change({ version: v })}
              options={[
                { id: '1.2', label: 'SCORM 1.2' },
                { id: '2004', label: 'SCORM 2004' },
              ]}
            />
            <p className="help">{t('distribute.scorm.versionHelp')}</p>
          </div>
          <fieldset className="dif-fs dif-crit">
            <legend className="t-label dif-lbl">{t('distribute.scorm.criterion')}</legend>
            <div className="dif-radios">
              <label>
                <input
                  type="radio"
                  name={`${id}-crit`}
                  checked={s.criterion === 'steps'}
                  onChange={() => change({ criterion: 'steps' })}
                />
                <span>
                  {t('distribute.scorm.steps')}
                  <small>{t('distribute.scorm.stepsHelp')}</small>
                </span>
              </label>
              <label className={quiz ? undefined : 'is-off'}>
                <input
                  type="radio"
                  name={`${id}-crit`}
                  checked={s.criterion === 'quiz'}
                  disabled={!quiz}
                  aria-describedby={`${id}-qh`}
                  onChange={() => change({ criterion: 'quiz' })}
                />
                <span>
                  {t('distribute.scorm.quizBefore')}
                  <input
                    className="input input-sm dif-min num"
                    type="number"
                    min={1}
                    max={100}
                    value={s.min}
                    disabled={s.criterion !== 'quiz'}
                    aria-label={t('distribute.scorm.minLabel')}
                    onChange={(e) =>
                      change({ min: Math.min(100, Math.max(1, Math.round(Number(e.target.value) || 1))) })
                    }
                  />
                  %
                  <small id={`${id}-qh`}>
                    {quiz ? t('distribute.scorm.quizHelp') : t('distribute.scorm.noQuiz')}
                  </small>
                  {quiz && <small>{t('distribute.scorm.answersNote')}</small>}
                </span>
              </label>
            </div>
          </fieldset>
        </div>
        <div>
          <span className="t-label dif-lbl">{t('distribute.scorm.receives')}</span>
          <div className="table-wrap">
            <table className="table dif-map">
              <caption className="sr-only">{t('distribute.scorm.receivesCaption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('distribute.scorm.data')}</th>
                  <th scope="col">{t('distribute.scorm.value')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <label className="setting dif-stats">
          <span>
            <span className="t-label">{t('distribute.scorm.stats')}</span>
            <span className="help dif-help-block">
              {t('distribute.scorm.statsHelp', { host: trackHost })}
            </span>
            <span className="help dif-help-block">{t('distribute.scorm.statsPseudo')}</span>
          </span>
          <span className="switch">
            <input
              type="checkbox"
              role="switch"
              checked={s.stats}
              onChange={(e) => change({ stats: e.target.checked })}
            />
            <span />
          </span>
        </label>
      </fieldset>
    </>
  );
}

export function ScormFoot({
  demoId,
  close,
  generate,
  blocked,
}: {
  demoId: string;
  close: () => void;
  generate: () => void;
  /** L27 : id de l'explication quand les règles de l'espace bloquent la génération */
  blocked: string | null;
}) {
  const { t } = useTranslation();
  const job = useScormJob(demoId)?.state;
  const st = job?.status;
  // Capture absente ou illisible : réessayer ne changerait rien ; on corrige l'étape puis on relance la génération
  const imageError = job?.status === 'error' && job.error.code === 'IMAGE';
  if (st === 'running')
    return (
      <>
        <button type="button" className="btn btn-secondary" onClick={() => clearScormJob(demoId)}>
          {t('distribute.scorm.cancel')}
        </button>
        <BusyButton bare className="btn btn-primary" busy busyLabel={t('distribute.scorm.generatingBtn')}>
          {t('distribute.scorm.generate')}
        </BusyButton>
      </>
    );
  if (st === 'ready')
    return (
      <>
        <button type="button" className="btn btn-secondary" onClick={() => clearScormJob(demoId)}>
          {t('distribute.scorm.edit')}
        </button>
        <button type="button" className="btn btn-primary" onClick={close}>
          {t('distribute.scorm.done')}
        </button>
      </>
    );
  if (st === 'error' && !imageError)
    return (
      <>
        <button type="button" className="btn btn-secondary" onClick={close}>
          {t('common.close')}
        </button>
        <button type="button" className="btn btn-primary" onClick={generate}>
          <RefreshCw aria-hidden="true" />
          {t('distribute.scorm.retry')}
        </button>
      </>
    );
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={close}>
        {t('common.cancel')}
      </button>
      <button
        type="button"
        className="btn btn-primary"
        aria-disabled={blocked ? true : undefined}
        aria-describedby={blocked ?? undefined}
        onClick={() => !blocked && generate()}
      >
        <Package aria-hidden="true" />
        {t('distribute.scorm.generate')}
      </button>
    </>
  );
}
