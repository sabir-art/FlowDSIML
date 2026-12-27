import {
  Circle,
  Ellipsis,
  Image as ImageIcon,
  Images,
  Replace,
  Square,
  PanelTop,
  SquareDashed,
  Squircle,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { Fold, SectionTitle, SegmentedIcons } from '../../../components/inspector/Inspector';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FrameFields, demoFrame } from '../capture/FrameFields';
import { themeSchema, type Frame, type Theme } from '@flowdsiml/manifest';
import { Select, ColorSwatch } from '@flowdsiml/ui';
import { uploadFile } from '../api';
import { SUPABASE_URL } from '../../../lib/env';
import { plainFile } from '../../../lib/plainImage';
import { contrastRatio, darkenToContrast } from '../../../lib/contrast';
import type { DemoEditor } from '../useDemoEditor';
import { CtaFields } from './CtaFields';
import { asSettings } from '../types';
import { StylesSection } from '../styles/StylesSection';
import { FONTS, SHAPES } from '../styles/presets';
import { MediaLibrary, mediaUrl } from '../../../components/media/MediaLibrary';
import { DropBlock, UploadBar } from '../../../components/DropBlock';
import { Menu } from '../../../components/Menu';
import { CUSTOM_FONT } from '@flowdsiml/player-core';
import { useVarCatalog } from '../../../lib/varCatalog';
import { BusyButton } from '../../../components/BusyButton';

type ColorKey = 'primary' | 'hotspot' | 'background' | 'surface' | 'text';

/** Onglet Design de l'éditeur (maquette editeur.html, EDT-10). */
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const LOGO_MAX = 2 * 1024 * 1024;

export function ThemePanel({ editor, readOnly }: { editor: DemoEditor; readOnly: boolean }) {
  const { t } = useTranslation();
  const catalog = useVarCatalog(editor.variables);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);
  // L18 : médiathèque ouverte pour le logo ou la police
  const [library, setLibrary] = useState<'logo' | 'font' | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const demo = editor.demo!;
  const settings = asSettings(demo.settings);
  const theme: Theme = themeSchema.parse(settings.theme ?? {});
  const set = (patch: Partial<Theme>) =>
    editor.updateDemo({ settings: { ...settings, theme: { ...settings.theme, ...patch } } });

  async function uploadLogo(file: File) {
    setUploadError(null);
    if (!LOGO_TYPES.includes(file.type)) return setUploadError(t('editor.design.logoBadType'));
    if (file.size > LOGO_MAX) return setUploadError(t('editor.design.logoTooBig'));
    setSending(true);
    try {
      await sendLogo(file);
    } finally {
      setSending(false);
    }
  }
  async function sendLogo(file: File) {
    const logo =
      file.type === 'image/svg+xml' ? { file, ext: 'svg' } : await plainFile(file).catch(() => null);
    if (!logo) return setUploadError(t('editor.design.logoUnreadable'));
    const path = `${demo.workspace_id}/logo-${crypto.randomUUID()}.${logo.ext}`;
    const { error } = await uploadFile('branding', path, logo.file, logo.file.type);
    if (error) return setUploadError(t('editor.design.logoError'));
    setLogoName(file.name);
    set({ logoUrl: `${SUPABASE_URL}/storage/v1/object/public/branding/${path}` });
  }

  // INSPECTOR-01 v1.1 : ligne « libellé court | pastille + code + 100 % » sur un seul champ rempli
  const color = (key: ColorKey, label: string, extra?: ReactNode, short?: string) => (
    <div className="field">
      <label htmlFor={`th-${key}-hex`}>
        {short ? (
          <>
            <span aria-hidden="true">{short}</span>
            <span className="sr-only">{label}</span>
          </>
        ) : (
          label
        )}
      </label>
      <div className="color-row insp-color">
        <ColorSwatch
          label={t('brand.picker', { label })}
          labels={{
            palette: t('common.colorPalette'),
            shade: t('common.colorShade'),
            hue: t('common.colorHue'),
            hex: t('common.colorHex'),
          }}
          disabled={readOnly}
          value={theme[key]}
          onChange={(c) => set({ [key]: c })}
        />
        <input
          id={`th-${key}-hex`}
          className="input input-sm t-mono"
          maxLength={7}
          disabled={readOnly}
          // Planche v1.1 : le code s'écrit sans « # » (« A3195B ») ; il est accepté avec ou sans
          defaultValue={theme[key].toUpperCase().replace(/^#/, '')}
          key={theme[key]}
          onBlur={(e) => {
            const v = `#${e.target.value.trim().toUpperCase().replace(/^#/, '')}`;
            if (/^#[0-9A-F]{6}$/.test(v) && v !== theme[key]) set({ [key]: v });
            else e.target.value = theme[key].toUpperCase().replace(/^#/, '');
          }}
        />
        <span className="insp-color__a" aria-hidden="true">
          100&nbsp;%
        </span>
      </div>
      {extra}
    </div>
  );

  // Texte des boutons sur la couleur principale (AA : 4,5:1) ; correction proposée pour un texte blanc
  const frame = demoFrame(editor);
  const setFrame = (patch: Partial<Frame>) => {
    const st = asSettings(editor.demo?.settings);
    editor.updateDemo({
      settings: { ...st, theme: { ...(st.theme ?? {}), frame: { ...frame, ...patch } } } as never,
    });
  };
  const ratio = contrastRatio(theme.primary, theme.onPrimary);
  const fix =
    ratio < 4.5 && theme.onPrimary.toUpperCase() === '#FFFFFF' ? darkenToContrast(theme.primary) : null;
  const ratioText = ratio.toFixed(1).replace('.', ',');

  return (
    <div className="th-panel">
      {/* L18-05 : styles prédéfinis (remplacent le select « Thème ») */}
      <StylesSection
        wsId={demo.workspace_id}
        theme={theme}
        readOnly={readOnly}
        onApply={(tokens) => set(tokens)}
      />

      <div className="sec">
        <SectionTitle>{t('editor.design.colors')}</SectionTitle>
        {color(
          'primary',
          t('editor.colorPrimary'),
          ratio < 4.5 && (
            <div className="alert alert-warning th-warn" role="status">
              <TriangleAlert aria-hidden="true" />
              <span className="t-caption">
                {t('editor.design.lowContrast', { ratio: ratioText })}{' '}
                {fix && !readOnly && (
                  <button type="button" className="mk-link" onClick={() => set({ primary: fix })}>
                    {t('editor.design.useColor', { color: fix })}
                  </button>
                )}
              </span>
            </div>
          ),
          t('editor.design.cPrimary'),
        )}
        {color('hotspot', t('editor.colorHotspot'), undefined, t('editor.design.cHotspot'))}
        {color('surface', t('editor.colorSurface'), undefined, t('editor.design.cSurface'))}
        {color('text', t('editor.colorText'), undefined, t('editor.design.cText'))}
      </div>

      <div className="sec">
        <SectionTitle>{t('editor.design.shape')}</SectionTitle>
        {/* Planche v1.1 : Coins (3 icônes), Cadre (Adresse, Aucun), Police, en lignes « libellé | contrôle » */}
        <div className="field">
          <span className="label" id="th-corners">
            {t('editor.design.corners')}
          </span>
          <SegmentedIcons
            labelledBy="th-corners"
            disabled={readOnly}
            value={(SHAPES.find((x) => x.radius === theme.radius) ?? SHAPES[1]).key}
            onChange={(k) => set({ radius: SHAPES.find((x) => x.key === k)!.radius })}
            options={SHAPES.map((x) => ({
              value: x.key,
              label: t(`editor.design.shape_${x.key}`),
              icon: x.key === 'square' ? <Square /> : x.key === 'soft' ? <Squircle /> : <Circle />,
            }))}
          />
        </div>
        {editor.demo?.device !== 'mobile' && (
          <div className="field">
            <span className="label" id="th-frame">
              {t('editor.design.frame')}
            </span>
            <SegmentedIcons
              labelledBy="th-frame"
              disabled={readOnly}
              value={frame.style === 'none' ? 'none' : 'address'}
              onChange={(k) =>
                setFrame({ style: k === 'none' ? 'none' : frame.style === 'none' ? 'light' : frame.style })
              }
              options={[
                { value: 'address', label: t('editor.design.frameAddress'), icon: <PanelTop />, text: true },
                { value: 'none', label: t('editor.design.frameNone'), icon: <SquareDashed />, text: true },
              ]}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor="th-font">{t('editor.font')}</label>
          <Select
            id="th-font"
            disabled={readOnly}
            value={theme.fontUrl ? 'media' : theme.fontFamily}
            onChange={(e) =>
              e.target.value === 'media'
                ? setLibrary('font')
                : set({ fontFamily: e.target.value, fontUrl: null })
            }
          >
            {FONTS.map((f) => (
              <option key={f} value={f}>
                {f.split(',')[0]!.replace(/'/g, '')}
              </option>
            ))}
            <option value="media">{theme.fontUrl ? t('editor.design.fontMedia') : t('media.choose')}</option>
          </Select>
        </div>
      </div>

      {/* Recette du lot 6 : fonctions hors planche en sections repliées (composant des Réglages), fermées */}
      {(editor.demo?.device === 'mobile' || frame.style !== 'none') && (
        <Fold
          title={editor.demo?.device === 'mobile' ? t('editor.frame.phone') : t('editor.frame.title')}
          summary={
            editor.demo?.device === 'mobile'
              ? t(frame.phone ? 'editor.frame.show' : 'editor.frame.hide')
              : `${t(`editor.frame.style_${frame.style}`)}${frame.addressBar ? ` · ${t('editor.design.addressBarSum')}` : ''}`
          }
        >
          {/* L25-03 : cadre du navigateur (toute la démo), remplace la bascule d'A2-01 */}
          <FrameFields editor={editor} readOnly={readOnly} />
        </Fold>
      )}
      <Fold
        title={t('editor.design.background')}
        summary={theme.backgroundGradient ? t('editor.design.bgGradient') : t('editor.design.bgPlain')}
      >
        {color('background', t('editor.frame.background'))}
        <div className="setting">
          <span className="t-label" id="th-grad-l">
            {t('editor.design.gradient')}
          </span>
          <span className="switch">
            <input
              id="th-grad"
              type="checkbox"
              aria-labelledby="th-grad-l"
              checked={theme.backgroundGradient}
              disabled={readOnly}
              onChange={(e) => set({ backgroundGradient: e.target.checked })}
            />
            <span />
          </span>
        </div>
      </Fold>

      <Fold title={t('editor.design.logoMention')}>
        {/* L45 (E12) : médiathèque → « Afficher Créé avec TutoClick » à 16 px */}
        <div className="fd-stack">
          {/* MEDIA-01 §18.3 : forme étroite (vignette de 72 px, « Importer… », dépôt sur tout le bloc, ⋯) */}
          <DropBlock
            className="logo-row logo-block"
            disabled={readOnly || sending}
            onFile={(f) => void uploadLogo(f)}
          >
            <span className="logo-preview">
              {theme.logoUrl ? (
                <img src={theme.logoUrl} alt="" />
              ) : (
                <ImageIcon size={20} aria-hidden="true" />
              )}
            </span>
            <div className="logo-block__main">
              {!readOnly && (
                <div className={`logo-block__acts${theme.logoUrl ? '' : ' logo-block__acts--stack'}`}>
                  <input
                    ref={logoInput}
                    id="th-logo"
                    type="file"
                    /* COMP-01 §5 : le champ reste dans la page, masqué à l'œil et relié à son bouton */
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    aria-label={t('editor.design.logo')}
                    accept={LOGO_TYPES.join(',')}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadLogo(f);
                      e.target.value = '';
                    }}
                  />
                  {theme.logoUrl ? (
                    <>
                      <span className="logo-name">{logoName ?? t('editor.design.logoSet')}</span>
                      <Menu
                        label={t('editor.design.logoMore')}
                        icon={<Ellipsis />}
                        items={[
                          {
                            label: t('dropzone.replace'),
                            icon: <Replace />,
                            onSelect: () => logoInput.current?.click(),
                          },
                          { label: t('media.choose'), icon: <Images />, onSelect: () => setLibrary('logo') },
                          'separator',
                          {
                            label: t('editor.design.logoRemove'),
                            icon: <Trash2 />,
                            danger: true,
                            onSelect: () => {
                              setLogoName(null);
                              set({ logoUrl: null });
                            },
                          },
                        ]}
                      />
                    </>
                  ) : (
                    <>
                      <BusyButton
                        bare
                        className="btn btn-secondary btn-sm"
                        icon={<Upload aria-hidden="true" />}
                        busy={sending}
                        busyLabel={t('dropzone.sendingShort')}
                        aria-controls="th-logo"
                        aria-describedby="th-logo-h"
                        onClick={() => logoInput.current?.click()}
                      >
                        {t('dropzone.import')}
                      </BusyButton>
                      {/* L18-03 : un logo déjà dans la médiathèque */}
                      {/* Retours 24/11 §3.1 : « Choisir dans la médiathèque », le même libellé partout */}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setLibrary('logo')}
                      >
                        <Images aria-hidden="true" />
                        {t('media.choose')}
                      </button>
                    </>
                  )}
                </div>
              )}
              {sending && <UploadBar label={t('editor.design.logoSending')} />}
              {uploadError ? (
                <span className="logo-block__err" role="alert">
                  {uploadError}
                </span>
              ) : (
                <span className="help" id="th-logo-h">
                  {t('editor.design.logoHelp')}
                </span>
              )}
            </div>
          </DropBlock>
          <div className="fd-stack fd-stack--help">
            <label className="check">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={theme.showBranding}
                onChange={(e) => set({ showBranding: e.target.checked })}
              />
              {t('editor.showBranding')}
            </label>
          </div>
        </div>
      </Fold>

      {library && (
        <MediaLibrary
          wsId={demo.workspace_id}
          kind={library}
          destination={t(`media.dest.${library === 'font' ? 'demoFont' : 'demoLogo'}`, { title: demo.title })}
          onClose={() => setLibrary(null)}
          onPick={(f) => {
            if (library === 'font' && f.kind === 'font')
              set({ fontUrl: mediaUrl(f.path), fontFamily: `'${CUSTOM_FONT}', system-ui, sans-serif` });
            else if (library === 'logo' && f.kind !== 'font') set({ logoUrl: mediaUrl(f.path) });
          }}
        />
      )}

      <Fold title={t('editor.pageCta')}>
        <p className="help">{t('editor.pageCtaHint')}</p>
        <CtaFields
          idPrefix="page"
          catalog={catalog}
          value={settings.cta ?? null}
          disabled={readOnly}
          onChange={(v) => editor.updateDemo({ settings: { ...settings, cta: v } })}
        />
      </Fold>
    </div>
  );
}
