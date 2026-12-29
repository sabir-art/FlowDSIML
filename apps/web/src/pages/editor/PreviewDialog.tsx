import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ExternalLink, Monitor, RotateCw, Smartphone, X } from 'lucide-react';
import type { Manifest } from '@flowdsiml/manifest';
import { Button } from '@flowdsiml/ui';
import { Sk } from '../../components/Skeleton';
import { PLAYER_URL } from '../../lib/env';
import { useVarCatalog } from '../../lib/varCatalog';
import { PreviewSwitch, sampleValues, usePreviewMode } from './vars/varPreview';
import { ChoiceList } from '../../components/ChoiceList';

/**
 * Aperçu intégré (ED12) : le player réel dans une iframe, alimenté par postMessage avec le
 * manifeste brouillon. Message d'erreur si le player ne répond pas en 8 s.
 * ED-04 : mêmes valeurs de variables que le canevas (Exemples ou Valeurs par défaut), avec le même sélecteur ; en
 * changer garde l'étape affichée.
 */
export function PreviewDialog({
  manifest,
  variables,
  onClose,
  startQuiz = false,
  startStep,
  note,
  allSaved,
  onAddZone,
}: {
  /** P1-1 : « Lire depuis ici » ouvre l'aperçu à cette étape (index à partir de 0). */
  startStep?: number;
  manifest: Manifest | null;
  /** VE-01 : version publiée en lecture seule ; ce texte remplace celui du bandeau. */
  note?: string;
  /** Rien en attente ni en cours d'écriture : le message d'échec peut le dire. */
  allSaved: boolean;
  /** Variables de l'espace, pour les exemples. */
  variables: Parameters<typeof useVarCatalog>[0];
  onClose: () => void;
  /** F2 : « Tester le quiz » ouvre l'aperçu directement sur le quiz (tentatives non comptées). */
  startQuiz?: boolean;
  /** EXT-02 §3.3 : l'aperçu demande d'ouvrir une étape pour y ajouter une zone cliquable. */
  onAddZone?: (stepId: string) => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [device, setDevice] = useState<'desktop' | 'mobile'>(() =>
    // R6-02 : sur un petit écran, la démo s'affiche de toute façon en mise en page mobile
    window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop',
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'timeout'>('loading');
  // « Réessayer » : recharge le lecteur, et lui seul
  const [attempt, setAttempt] = useState(0);
  const origin = new URL(PLAYER_URL).origin;
  const catalog = useVarCatalog(variables);
  const mode = usePreviewMode();
  // Sans variable dans la démo, ni sélecteur ni mention : il n'y a rien à choisir
  const withVars = useMemo(() => !!manifest && JSON.stringify(manifest).includes('{{'), [manifest]);
  const samples = useMemo(
    () => (withVars ? { previewWith: mode, values: sampleValues(catalog, mode) } : {}),
    [withVars, catalog, mode],
  );
  const sent = useRef(samples);
  sent.current = samples;
  // Lus au moment du message : un nouveau rendu de l'éditeur ne remet pas l'aperçu en chargement
  const latest = useRef({ startQuiz, startStep, note, onAddZone });
  latest.current = { startQuiz, startStep, note, onAddZone };

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (manifest && !d.open) d.showModal();
    if (!manifest && d.open) d.close();
  }, [manifest]);

  useEffect(() => {
    if (!manifest) return;
    setStatus('loading');
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const { onAddZone: addZone, ...start } = latest.current;
      if ((e.data as { type?: string })?.type === 'fd:preview-ready') {
        frame.current?.contentWindow?.postMessage(
          { type: 'fd:preview', manifest, ...start, ...sent.current },
          origin,
        );
        setStatus('ready');
      }
      // EXT-02 §3.3 : « Ajouter une zone » depuis l'encart « Aucune zone cliquable » de l'aperçu
      const d = e.data as { type?: string; stepId?: unknown };
      if (d?.type === 'fd:preview-add-zone' && typeof d.stepId === 'string' && !start.note)
        addZone?.(d.stepId);
    };
    addEventListener('message', onMsg);
    const timer = setTimeout(() => setStatus((s) => (s === 'loading' ? 'timeout' : s)), 8000);
    // Le bouton « Réessayer » a disparu : le clavier reste dans l'aperçu
    if (attempt) frame.current?.focus();
    return () => {
      removeEventListener('message', onMsg);
      clearTimeout(timer);
    };
  }, [manifest, origin, device, attempt]);

  // Pour le support : l'adresse attendue, jamais montrée à l'auteur
  useEffect(() => {
    if (status === 'timeout')
      console.warn(`Aperçu : pas de réponse du lecteur (VITE_PLAYER_URL : ${PLAYER_URL})`);
  }, [status]);

  // Autre choix de valeurs, lecteur déjà ouvert : il reçoit les valeurs et reste sur son étape
  useEffect(() => {
    if (status === 'ready')
      frame.current?.contentWindow?.postMessage({ type: 'fd:preview-values', ...samples }, origin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, origin]);

  return (
    <dialog ref={ref} className="preview-dialog" onClose={onClose} aria-label={t('editor.preview')}>
      <header className="preview-bar" data-tip-side="bottom">
        <strong>{t('editor.preview')}</strong>
        <PreviewSwitch visible={withVars} />
        <ChoiceList
          className="preview-device"
          label={t('editor.previewDevice')}
          value={device}
          onChange={setDevice}
          options={[
            { value: 'desktop', label: t('editor.desktop') },
            { value: 'mobile', label: t('editor.mobile') },
          ]}
        >
          <div className="segmented" role="group" aria-label={t('editor.previewDevice')}>
            <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>
              <Monitor size={15} aria-hidden="true" />
              {t('editor.desktop')}
            </button>
            <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>
              <Smartphone size={15} aria-hidden="true" />
              {t('editor.mobile')}
            </button>
          </div>
        </ChoiceList>
        <Button variant="ghost" icon={<X />} aria-label={t('common.close')} onClick={onClose} />
      </header>
      <div className="preview-body">
        {status === 'timeout' && (
          <div className="preview-error" role="alert">
            <AlertTriangle size={20} aria-hidden="true" />
            <p>
              {t('editor.previewTimeout')}
              {allSaved && ` ${t('editor.previewTimeoutSaved')}`}
            </p>
            <Button icon={<RotateCw size={16} />} onClick={() => setAttempt((n) => n + 1)}>
              {t('loading.retry')}
            </Button>
            <a className="fd-btn" href={`${PLAYER_URL}/#/preview`} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" />
              {t('editor.previewOpenTab')}
            </a>
          </div>
        )}
        {manifest && (
          <iframe
            key={`${device}-${attempt}`}
            ref={frame}
            title={t('editor.preview')}
            src={`${PLAYER_URL}/#/preview`}
            className={`preview-frame preview-${device}`}
          />
        )}
        {/* R6-01 : la forme du lecteur, le temps qu'il se charge ; jamais un cadre blanc */}
        {manifest && status === 'loading' && (
          <div className={`preview-wait preview-${device}`} role="status">
            <span className="sr-only">{t('common.loading')}</span>
            <Sk h={24} w="60%" />
            <Sk className="preview-wait__stage" />
            <Sk h={40} />
          </div>
        )}
      </div>
    </dialog>
  );
}
