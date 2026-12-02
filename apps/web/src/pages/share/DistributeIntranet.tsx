import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Copy, Info, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { check } from '../../lib/useAction';
import { addressUrl, publicDemoUrl } from '../../lib/embed';
import { TargetGuide, TargetPicker, useEmbedTarget } from './EmbedGuide';
import { addressOnly, popupAllowed } from './snippets';
import { PLAYER_URL } from '../../lib/env';
import { useToast } from '../../components/Toast';
import { asSettings } from '../editor/types';
import { highlightHtml } from './codeBlock';
import { embedUrl, hostOf, iframeCode, originAllowed, popupCode } from './distribute';
import { Select } from '@flowdsiml/ui';
import { Segmented } from './distributeParts';
import type { DemoInfo } from './distributeTypes';

type Info = DemoInfo;

// ===== Intranet (L16-05, 06) =====

export function IntranetPanel({
  info,
  editable,
  onAllowed,
  record,
  ruled,
}: {
  info: Info;
  editable: boolean;
  onAllowed: () => void;
  record: (label: string, settings: Record<string, unknown>) => void;
  /** L27 : id de l'explication quand les règles de l'espace bloquent la diffusion */
  ruled: string | null;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const id = useId();
  const [chosen, setFormat] = useState<'iframe' | 'popup'>('iframe');
  // L29-01 / L29-02 : outil cible ; pop-up indisponible pour SharePoint et Notion (adresse seule)
  const [target, setTarget] = useEmbedTarget();
  const limitId = useId();
  const popupOff = !popupAllowed(target);
  const format = popupOff ? 'iframe' : chosen;
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    void supabase
      .from('demo_addresses')
      .select('address')
      .eq('demo_id', info.demo.id)
      .is('retired_at', null)
      .maybeSingle()
      .then((r) => setAddress(r.data?.address ?? null));
  }, [info.demo.id]);
  const [domain, setDomain] = useState('');
  const [clickToStart, setClickToStart] = useState(true);
  const [size, setSize] = useState<'fluid' | 'fixed'>('fluid');
  const [w, setW] = useState(960);
  const [h, setH] = useState(600);
  const [label, setLabel] = useState(() => t('distribute.intranet.labelDefault'));
  const [position, setPosition] = useState<'inline' | 'float'>('inline');
  const [lang, setLang] = useState<'demo' | 'fr' | 'en'>('demo');
  const host = hostOf(domain);
  const blocked = host !== null && !originAllowed(host, info.allowed);
  const url = address ? addressUrl(address) : publicDemoUrl(info.demo.id);
  const o = { clickToStart, lang: lang === 'demo' ? null : lang };
  const code = addressOnly(target)
    ? url
    : format === 'iframe'
      ? iframeCode(
          embedUrl(url, o),
          t('distribute.intranet.iframeTitle', { title: info.demo.title }),
          size === 'fluid' ? { kind: 'fluid' } : { kind: 'fixed', width: w, height: h },
        )
      : popupCode(PLAYER_URL, info.demo.id, {
          ...o,
          label: label || t('distribute.intranet.labelDefault'),
          float: position === 'float',
        });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast(t('distribute.intranet.copied'));
      if (host)
        record(host, {
          format,
          clickToStart,
          lang,
          ...(format === 'iframe' ? { size, w, h } : { position }),
        });
    } catch {
      toast(t('distribute.copyFailed'));
    }
  };
  return (
    <>
      <TargetPicker value={target} onChange={setTarget} />
      <div className="dif-two">
        <div className="dif-col">
          <div>
            <span className="t-label dif-lbl" id={`${id}-fmt`}>
              {t('distribute.intranet.format')}
            </span>
            <Segmented
              labelledBy={`${id}-fmt`}
              value={format}
              onChange={setFormat}
              options={[
                { id: 'iframe', label: t('distribute.intranet.iframe') },
                {
                  id: 'popup',
                  label: t('distribute.intranet.popup'),
                  disabledBy: popupOff ? limitId : undefined,
                },
              ]}
            />
          </div>
          <div className="field">
            <label htmlFor={`${id}-dom`}>
              {t('distribute.intranet.domain')} <span className="opt">{t('distribute.optional')}</span>
            </label>
            <input
              id={`${id}-dom`}
              className="input t-mono"
              value={domain}
              placeholder="intranet.acme.example"
              aria-describedby={`${id}-dom-h`}
              onChange={(e) => setDomain(e.target.value)}
            />
            <span className="help" id={`${id}-dom-h`}>
              {t('distribute.intranet.domainHelp')}
            </span>
          </div>
          {format === 'iframe' ? (
            <>
              <label className="setting">
                <span className="t-label">
                  {t('distribute.intranet.clickToStart')}
                  <span className="help dif-help-block">{t('distribute.intranet.clickToStartHelp')}</span>
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={clickToStart}
                    onChange={(e) => setClickToStart(e.target.checked)}
                  />
                  <span />
                </span>
              </label>
              <div className="setting">
                <label className="t-label" htmlFor={`${id}-size`}>
                  {t('distribute.intranet.size')}
                </label>
                <Select
                  id={`${id}-size`}
                  size="sm"
                  className="dif-auto"
                  value={size}
                  onChange={(e) => setSize(e.target.value as 'fluid' | 'fixed')}
                >
                  <option value="fluid">{t('distribute.intranet.fluid')}</option>
                  <option value="fixed">{t('distribute.intranet.fixed')}</option>
                </Select>
              </div>
              {size === 'fixed' && (
                <div className="dif-wh">
                  <div className="field">
                    <label htmlFor={`${id}-w`}>{t('distribute.intranet.width')}</label>
                    <input
                      id={`${id}-w`}
                      className="input input-sm num"
                      type="number"
                      min={320}
                      max={1920}
                      value={w}
                      onChange={(e) => setW(Math.min(1920, Math.max(320, Number(e.target.value) || 320)))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-h`}>{t('distribute.intranet.height')}</label>
                    <input
                      id={`${id}-h`}
                      className="input input-sm num"
                      type="number"
                      min={240}
                      max={1200}
                      value={h}
                      onChange={(e) => setH(Math.min(1200, Math.max(240, Number(e.target.value) || 240)))}
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor={`${id}-lbl`}>{t('distribute.intranet.label')}</label>
                <input
                  id={`${id}-lbl`}
                  className="input"
                  value={label}
                  maxLength={40}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <div className="setting">
                <label className="t-label" htmlFor={`${id}-pos`}>
                  {t('distribute.intranet.position')}
                </label>
                <Select
                  id={`${id}-pos`}
                  size="sm"
                  className="dif-auto"
                  value={position}
                  onChange={(e) => setPosition(e.target.value as 'inline' | 'float')}
                >
                  <option value="inline">{t('distribute.intranet.inline')}</option>
                  <option value="float">{t('distribute.intranet.float')}</option>
                </Select>
              </div>
            </>
          )}
          <div className="setting">
            <label className="t-label" htmlFor={`${id}-lang`}>
              {t('distribute.intranet.lang')}
            </label>
            <Select
              id={`${id}-lang`}
              size="sm"
              className="dif-auto"
              value={lang}
              onChange={(e) => setLang(e.target.value as 'demo' | 'fr' | 'en')}
            >
              <option value="demo">{t('distribute.intranet.langDemo')}</option>
              <option value="fr">Français</option>
              <option value="en">English</option>
            </Select>
          </div>
        </div>
        <div>
          <span className="t-label dif-lbl">{t('distribute.intranet.preview')}</span>
          <div className="dif-prev" role="img" aria-label={t('distribute.intranet.previewLabel')}>
            <div className="bar" /* §18.6 : points de fenêtre de l’aperçu, décor */ data-gap-exempt="">
              <i />
              <i />
              <i />
              <span>{host ?? 'intranet.example'}/outils</span>
            </div>
            <div className="pg">
              <b>{t('distribute.intranet.previewPage')}</b>
              <span className="ln" style={{ width: '90%' }} />
              <span className="ln" style={{ width: '70%' }} />
              {format === 'iframe' ? (
                <div
                  className={`emb${size === 'fixed' ? ' is-fixed' : ''}`}
                  style={size === 'fixed' ? { aspectRatio: `${w} / ${h}` } : undefined}
                >
                  {clickToStart ? <span>{t('distribute.intranet.launch')}</span> : <i className="emb-step" />}
                </div>
              ) : (
                <>
                  {position === 'inline' && <span className="cta">{label}</span>}
                  <span className="ln" style={{ width: '80%' }} />
                  <span className="ln" style={{ width: '60%' }} />
                  {position === 'float' && <span className="cta is-float">{label}</span>}
                </>
              )}
            </div>
            {format === 'popup' && (
              // L16-06 : étape d'exemple (capture, hotspot, bulle) et bouton de fermeture
              <div className="pop">
                <div className="pop-card">
                  <span className="pop-x">
                    <X size={10} aria-hidden="true" />
                  </span>
                  <span className="pop-hs" />
                  <span className="pop-tip">
                    {t('distribute.intranet.previewStep')}
                    <i>{t('distribute.intranet.previewNext')}</i>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {blocked && (
        <div className="alert alert-warning dif-alert" role="status">
          <AlertTriangle aria-hidden="true" />
          <span>
            <b className="t-mono">{host}</b> {t('distribute.intranet.notAllowed')}{' '}
            {editable && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  try {
                    check(
                      await supabase
                        .from('demos')
                        .update({
                          settings: {
                            ...asSettings(info.demo.settings),
                            allowedEmbedOrigins: [...info.allowed, host!].slice(0, 20),
                          },
                        })
                        .eq('id', info.demo.id),
                    );
                    toast(t('distribute.intranet.added', { host }));
                    onAllowed();
                  } catch {
                    toast(t('distribute.intranet.addFailed'));
                  }
                }}
              >
                {t('distribute.intranet.add')}
              </button>
            )}
          </span>
        </div>
      )}
      <div className="row between dif-code-head">
        <span className="t-label">{t('distribute.intranet.code')}</span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-label={t('distribute.intranet.copyLabel')}
          aria-disabled={ruled ? true : undefined}
          aria-describedby={ruled ?? undefined}
          onClick={() => !ruled && void copy()}
        >
          <Copy aria-hidden="true" />
          <span>{t('common.copy')}</span>
        </button>
      </div>
      <pre className="code dif-code" tabIndex={0} aria-label={t('distribute.intranet.codeLabel')}>
        {highlightHtml(code)}
      </pre>
      <p className="help">{t('distribute.intranet.help')}</p>
      <TargetGuide
        target={target}
        code={code}
        address={url}
        published
        codeless
        limitId={limitId}
        playerHost={new URL(PLAYER_URL).host}
      />
    </>
  );
}
