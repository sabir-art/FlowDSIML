import { Blocks, Check, Copy, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { embedSnippet } from '../../lib/embed';
import { TargetGuide, TargetPicker, useEmbedTarget } from './EmbedGuide';
import { addressOnly, popupAllowed } from './snippets';
import { highlightHtml } from './codeBlock';
import { popupCode } from './distribute';
import { PLAYER_URL } from '../../lib/env';
import { Fold } from './Fold';
import { RadioCards } from './RadioCards';
import { useCopied } from '../../components/useCopied';
import { useEmbedSize } from './embedSize';
import { SHOW_SOON } from '../../lib/bientot';
import { ChoiceList } from '../../components/ChoiceList';

export function EmbedPanel({
  url,
  demoId,
  title,
  published,
  editable,
  origins,
  setOrigins,
  onSaveOrigins,
}: {
  url: string;
  demoId: string;
  title: string;
  published: boolean;
  editable: boolean;
  origins: string;
  setOrigins: (v: string) => void;
  onSaveOrigins: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [format, setFormat] = useState<'responsive' | 'popup' | 'full'>('responsive');
  // Encadré : taille automatique (suit la largeur de la page) ou fixe, en pixels ; gardée par démo
  const [size, setSize] = useEmbedSize(demoId);
  const [copied, copyValue] = useCopied();
  // L29-01 : outil cible ; l'adresse personnalisée (L28-01) est reprise si elle existe
  const [target, setTarget] = useEmbedTarget();
  const limitId = useId();
  const popupOff = !popupAllowed(target);
  const mode = popupOff && format === 'popup' ? 'responsive' : format;
  const safe = title.replace(/[<>"&]/g, '');
  const code =
    mode === 'popup'
      ? popupCode(PLAYER_URL, demoId, {
          clickToStart: false,
          lang: null,
          label: t('share.popupLabel'),
          float: false,
        })
      : mode === 'full'
        ? `<iframe src="${url}" title="${safe}" loading="lazy" allow="fullscreen; clipboard-write" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`
        : size.fixed
          ? `<iframe src="${url}" title="${safe}" width="${size.width}" height="${size.height}" loading="lazy" allow="fullscreen; clipboard-write" style="border:0;border-radius:12px"></iframe>`
          : embedSnippet(url, title);
  // L29-01 : certains outils ne prennent qu'une adresse
  const onlyAddress = addressOnly(target);
  const value = onlyAddress ? url : code;
  const host = new URL(url).host;
  return (
    <>
      {/* §1.3 : mode Intégrer sobre. Trois formats en cartes radio, le code, sa copie, un aperçu ; l'outil
          cible et les sites autorisés sont des réglages rares, repliés. */}
      <RadioCards
        className="she-formats"
        label={t('share.embedFormat')}
        value={mode}
        onChange={setFormat}
        options={[
          {
            value: 'responsive',
            label: t('share.embedFrame'),
            art: <span className="she-art she-art--frame" />,
          },
          {
            value: 'popup',
            label: t('share.embedButton'),
            art: <span className="she-art she-art--button" />,
            // L29-02 : jamais masqué ; désactivé pour un outil sans script, la limite sert d'aide
            disabled: popupOff,
            describedBy: limitId,
            hint: popupOff ? t(`snippets.limit_${target}`, { host }) : undefined,
          },
          { value: 'full', label: t('share.embedFull'), art: <span className="she-art she-art--full" /> },
        ]}
      />
      {mode === 'responsive' && (
        <div className="she-size">
          <div className="she-size__row">
            <span className="t-label" id="she-size-l">
              {t('share.embedSize')}
            </span>
            <ChoiceList
              labelledBy="she-size-l"
              value={size.fixed ? 'fixed' : 'auto'}
              onChange={(v) => setSize({ ...size, fixed: v === 'fixed' })}
              options={[
                { value: 'auto', label: t('share.embedSizeAuto') },
                { value: 'fixed', label: t('share.embedSizeFixed') },
              ]}
            >
              <div className="segmented" role="radiogroup" aria-labelledby="she-size-l">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!size.fixed}
                  onClick={() => setSize({ ...size, fixed: false })}
                >
                  {t('share.embedSizeAuto')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={size.fixed}
                  onClick={() => setSize({ ...size, fixed: true })}
                >
                  {t('share.embedSizeFixed')}
                </button>
              </div>
            </ChoiceList>
            {size.fixed && (
              <div className="she-size__px">
                {(['width', 'height'] as const).map((k) => (
                  <label key={k} className="she-size__f">
                    <span>{t(`share.embedSize_${k}`)}</span>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={String(size[k])}
                      aria-describedby="she-size-u"
                      onChange={(e) => {
                        const n = Number(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setSize({ ...size, [k]: n });
                      }}
                      onBlur={() => setSize({ ...size, [k]: Math.min(4000, Math.max(200, size[k])) })}
                    />
                  </label>
                ))}
                <span className="help" id="she-size-u">
                  {t('share.embedSizeUnit')}
                </span>
              </div>
            )}
          </div>
          {/* r113 : pas encore disponible, non rendu (plus de « Bientôt ») */}
          {SHOW_SOON && (
            <p className="she-soon" aria-disabled="true">
              <span title={t('share.clickToStartHint')}>{t('share.clickToStart')}</span>
              <span className="fd-badge">{t('shell.soon')}</span>
            </p>
          )}
        </div>
      )}
      <pre
        className="code sh-code she-code"
        aria-label={onlyAddress ? t('snippets.addressLabel') : t('snippets.codeLabel')}
        tabIndex={0}
      >
        {onlyAddress ? value : highlightHtml(value)}
      </pre>
      <div className="row sh-embed-actions">
        <button
          type="button"
          className="fd-btn fd-btn--primary"
          aria-disabled={!published || undefined}
          title={published ? undefined : t('share.publishFirst')}
          onClick={() => published && void copyValue(value)}
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? t('common.copied') : onlyAddress ? t('snippets.copyAddress') : t('snippets.copyCode')}
        </button>
        <span className="sr-only" role="status">
          {copied ? t('common.copied') : ''}
        </span>
      </div>
      <div className={`she-prev she-prev--${mode}`} role="img" aria-label={t(`share.embedPreview_${mode}`)}>
        <span className="she-prev__page">
          <span className="she-prev__demo" />
        </span>
      </div>
      <div className="shd-folds">
        <Fold
          icon={<Blocks aria-hidden="true" />}
          title={t('share.embedTool')}
          defaultOpen={target !== 'html'}
        >
          <div className="fd-stack fd-stack--group">
            <TargetPicker value={target} onChange={setTarget} />
            <TargetGuide
              codeless
              target={target}
              code={code}
              address={url}
              published={published}
              limitId={limitId}
              playerHost={host}
              onScorm={() => navigate(`/demos/${demoId}/distribute`)}
            />
          </div>
        </Fold>
        <Fold icon={<ShieldCheck aria-hidden="true" />} title={t('share.embedSites')}>
          <div className="field sh-field">
            <label htmlFor="sh-origins">{t('share.allowedOrigins')}</label>
            <textarea
              id="sh-origins"
              className="textarea"
              rows={3}
              disabled={!editable}
              placeholder={'www.exemple.org\n*.exemple.org'}
              value={origins}
              onChange={(e) => setOrigins(e.target.value)}
            />
            {/* L45 (E14) : aide → « Enregistrer » à 12 px */}
            <div className="fd-stack fd-stack--action">
              <span className="help">
                {t('share.allowedOriginsHint')} {t('share.cspNote', { host })}
              </span>
              {editable && (
                <button type="button" className="fd-btn fd-btn--sm sh-save" onClick={onSaveOrigins}>
                  {t('common.save')}
                </button>
              )}
            </div>
          </div>
        </Fold>
      </div>
    </>
  );
}
