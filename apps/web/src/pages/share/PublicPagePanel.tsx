import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ExternalLink, SlidersHorizontal } from 'lucide-react';
import { Switch } from '@flowdsiml/ui';
import type { Tables, TablesUpdate } from '@flowdsiml/supabase-types';
import { demoPage, insertDemoPage, updateDemoPage } from './api';
import { publicPageUrl, shortUrl } from '../../lib/embed';
import { useToast } from '../../components/Toast';
import { CopyField } from '../../components/CopyField';
import { Fold } from './Fold';
import { SHOW_SOON } from '../../lib/bientot';
import { ChoiceList } from '../../components/ChoiceList';

type Page = Tables<'demo_pages'>;
type Style = 'demo' | 'light' | 'dark';
const HTTPS = /^https:\/\/[^\s/?#]+\S*$/;

/** Formulaire de la page publique (lu depuis demo_pages ; défauts de la base). */
interface Form {
  title: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  style: Style;
  related: boolean;
  indexable: boolean;
}
const fromRow = (r: Page | null): Form => ({
  title: r?.title ?? '',
  description: r?.description ?? '',
  ctaLabel: r?.cta_label ?? '',
  ctaUrl: r?.cta_url ?? '',
  style: (r?.style as Style) ?? 'demo',
  related: r?.related ?? false,
  indexable: r?.indexable ?? false,
});

/** Erreurs du bouton d'action (les deux champs ensemble, lien https). */
export function ctaErrors(f: Pick<Form, 'ctaLabel' | 'ctaUrl'>): { label?: string; url?: string } {
  const l = f.ctaLabel.trim();
  const u = f.ctaUrl.trim();
  if (!l && !u) return {};
  return {
    ...(!l ? { label: 'ctaLabelRequired' } : {}),
    ...(!u ? { url: 'ctaUrlRequired' } : !HTTPS.test(u) ? { url: 'ctaUrlHttps' } : {}),
  };
}

/**
 * L19b-01 / 02 : onglet « Page publique » de Partager. Page désactivée par défaut ; titre (70),
 * description (200), bouton d'action (40, lien https), style, autres démos, indexation (désactivée
 * par défaut, jamais pour une démo protégée).
 */
export function PublicPagePanel({
  demoId,
  demoTitle,
  published,
  protectedAccess,
  editable,
}: {
  demoId: string;
  demoTitle: string;
  published: boolean;
  protectedAccess: boolean;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const id = useId();
  const [row, setRow] = useState<Page | null | undefined>(undefined);
  const [form, setForm] = useState<Form>(fromRow(null));
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);
  const url = publicPageUrl(demoId);

  useEffect(() => {
    void demoPage(demoId).then(({ data }) => {
      setRow((data as Page | null) ?? null);
      setForm(fromRow((data as Page | null) ?? null));
    });
  }, [demoId]);

  if (row === undefined) return null;
  const enabled = row?.enabled ?? false;
  const errs = ctaErrors(form);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function write(patch: TablesUpdate<'demo_pages'>) {
    const body = { demo_id: demoId, ...patch };
    const { data, error } = row ? await updateDemoPage(demoId, patch) : await insertDemoPage(body);
    if (error) {
      toast(t('share.page.error'));
      return false;
    }
    setRow(data as Page);
    return true;
  }

  async function save() {
    setTried(true);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const ok = await write({
      title: form.title.trim(),
      description: form.description.trim(),
      cta_label: form.ctaLabel.trim() || null,
      cta_url: form.ctaUrl.trim() || null,
      style: form.style,
      related: form.related,
      indexable: form.indexable,
    });
    setSaving(false);
    // Confirmation sur le bouton (« Enregistré », 2 s), pas de second toast
    if (ok) {
      setSaved(true);
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <div className="sh-page">
      {/* §1.3 : mode sobre. Un interrupteur ; l'adresse se copie et s'ouvre ; les réglages rares sont
          repliés ; un seul « Enregistrer ». Le bandeau de la fenêtre dit déjà qu'il faut publier. */}
      <Switch
        className="shg-on"
        label={t('share.page.toggle')}
        checked={enabled}
        disabled={!editable}
        onChange={(e) => {
          const on = e.target.checked;
          // Affichage immédiat ; rétabli si l'écriture échoue
          const before = row;
          setRow((r) => ({ ...(r ?? ({} as Page)), enabled: on }));
          void write({ enabled: on }).then((ok) =>
            ok ? toast(on ? t('share.page.enabled') : t('share.page.disabled')) : setRow(before),
          );
        }}
      />
      {enabled && (
        <form
          className="col sh-page-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="shl-link">
            <CopyField
              id={`${id}-url`}
              label={t('share.page.address')}
              value={url}
              shown={shortUrl(url)}
              copyLabel={t('share.page.copyAddress')}
              copiedText={t('common.copied')}
              disabled={!published}
            />
            {published ? (
              <a
                className="fd-btn fd-btn--icon"
                href={url}
                target="_blank"
                rel="noreferrer"
                aria-label={t('share.page.open')}
                title={t('share.page.open')}
              >
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                className="fd-btn fd-btn--icon"
                aria-disabled="true"
                aria-label={t('share.page.open')}
                title={t('share.publishFirst')}
              >
                <ExternalLink size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <fieldset disabled={!editable} className="sh-page-fs">
            <div className="field">
              <label htmlFor={`${id}-t`}>{t('share.page.title')}</label>
              <input
                id={`${id}-t`}
                className="input"
                maxLength={70}
                placeholder={demoTitle}
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor={`${id}-d`}>{t('share.page.description')}</label>
              <textarea
                id={`${id}-d`}
                className="input"
                rows={3}
                maxLength={200}
                aria-describedby={`${id}-dc`}
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
              />
              <span className="help" id={`${id}-dc`}>
                {t('share.page.count', { n: form.description.length, max: 200 })}
              </span>
            </div>
            <div className="sh-page-2col">
              <div className="field">
                <label htmlFor={`${id}-cl`}>{t('share.page.ctaLabel')}</label>
                <input
                  id={`${id}-cl`}
                  className="input"
                  maxLength={40}
                  value={form.ctaLabel}
                  aria-invalid={(tried && !!errs.label) || undefined}
                  aria-describedby={tried && errs.label ? `${id}-cle` : undefined}
                  onChange={(e) => set('ctaLabel', e.target.value)}
                />
                {tried && errs.label && (
                  <span className="help is-error" id={`${id}-cle`}>
                    {t(`share.page.${errs.label}`)}
                  </span>
                )}
              </div>
              <div className="field">
                <label htmlFor={`${id}-cu`}>{t('share.page.ctaUrl')}</label>
                <input
                  id={`${id}-cu`}
                  className="input t-mono"
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  maxLength={500}
                  value={form.ctaUrl}
                  aria-invalid={(tried && !!errs.url) || undefined}
                  aria-describedby={tried && errs.url ? `${id}-cue` : undefined}
                  onChange={(e) => set('ctaUrl', e.target.value)}
                />
                {tried && errs.url && (
                  <span className="help is-error" id={`${id}-cue`}>
                    {t(`share.page.${errs.url}`)}
                  </span>
                )}
              </div>
            </div>
            <div className="field">
              <span className="t-label" id={`${id}-st`}>
                {t('share.page.style')}
              </span>
              <ChoiceList
                labelledBy={`${id}-st`}
                value={form.style}
                onChange={(s) => set('style', s)}
                options={(['demo', 'light', 'dark'] as const).map((x) => ({
                  value: x,
                  label: t(`share.page.style_${x}`),
                }))}
              >
                <div className="segmented" role="radiogroup" aria-labelledby={`${id}-st`}>
                  {(['demo', 'light', 'dark'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={form.style === s}
                      onClick={() => set('style', s)}
                    >
                      {t(`share.page.style_${s}`)}
                    </button>
                  ))}
                </div>
              </ChoiceList>
            </div>
            <div className="shd-folds">
              <Fold icon={<SlidersHorizontal aria-hidden="true" />} title={t('share.page.more')}>
                <div className="shg-more">
                  <Switch
                    label={t('share.page.related')}
                    hint={t('share.page.relatedHelp')}
                    checked={form.related}
                    onChange={(e) => set('related', e.target.checked)}
                  />
                  <Switch
                    label={t('share.page.indexable')}
                    hint={
                      protectedAccess ? t('share.page.indexableProtected') : t('share.page.indexableHelp')
                    }
                    checked={form.indexable && !protectedAccess}
                    disabled={protectedAccess}
                    onChange={(e) => set('indexable', e.target.checked)}
                  />
                  {/* r127 : « Aperçu enrichi » pas encore disponible, non rendu (plus de « Bientôt ») */}
                  {SHOW_SOON && (
                    <p className="she-soon" aria-disabled="true">
                      {t('share.page.ogSoonText')} <span className="fd-badge">{t('shell.soon')}</span>
                    </p>
                  )}
                </div>
              </Fold>
            </div>
          </fieldset>
          {editable && (
            <div className="row sh-page-actions">
              <button type="submit" className="fd-btn fd-btn--primary" disabled={saving}>
                {saved && <Check aria-hidden="true" />}
                {saved ? t('share.page.savedShort') : t('common.save')}
              </button>
              <span className="sr-only" role="status">
                {saved ? t('share.page.saved') : ''}
              </span>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
