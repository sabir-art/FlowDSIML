import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert, CircleCheck, Images, Palette } from 'lucide-react';
import { Button, ColorSwatch } from '@flowdsiml/ui';
import { check } from '../../lib/useAction';
import { contrastRatio } from '../../lib/contrast';
import { initials } from '../../lib/initials';
import { ShownError } from '../../lib/errors';
import { plainImage } from '../../lib/plainImage';
import { useToast } from '../../components/Toast';
import { MediaThumb } from '../../components/MediaThumb';
import { MediaLibrary, type MediaFile } from '../../components/media/MediaLibrary';
import { logoFromMedia, removeUnusedLogo, uploadLogoFile } from './api';
import { sanitizeSvg, type CenterDraft } from './centerDraft';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;
const MAX_LOGO = 512 * 1024;

/** Rapport de contraste écrit à la française (« 4,5 »). */
export const ratio = (n: number) => n.toFixed(1).replace('.', ',');

/** Centre › Identité : titre, texte d'accueil, logo (fichier ou médiathèque) et couleur principale. */
export function CenterIdentityCard({
  ws,
  wsName,
  draft,
  update,
  run,
  logoUrl,
  brand,
  brandInput,
  colorErr,
  setBrandColor,
}: {
  ws: string;
  wsName?: string;
  draft: CenterDraft;
  update: (patch: Partial<CenterDraft>) => void;
  run: (fn: () => Promise<void>) => Promise<unknown>;
  logoUrl: string | null;
  /** Couleur affichée derrière les initiales quand il n'y a pas de logo. */
  brand: string;
  brandInput: string;
  colorErr?: string;
  setBrandColor: (value: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  // Couleur principale du centre (la couleur d'accent a été retirée : la clé stockée est ignorée)
  const brandOk = /^#[0-9a-fA-F]{6}$/.test(brandInput);
  const brandRatio = brandOk ? contrastRatio(brandInput, '#FFFFFF') : 0;

  // Envoi du logo : le voile de la vignette ne suit que cet envoi, pas les autres actions de la page
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoLibrary, setLogoLibrary] = useState(false);
  async function uploadLogo(file: File) {
    setLogoBusy(true);
    try {
      await sendLogo(file);
    } finally {
      setLogoBusy(false);
    }
  }
  /** §3.1 : logo pris dans la médiathèque. Le serveur le copie ; le chemin rejoint le brouillon du centre. */
  async function pickMediaLogo(file: MediaFile) {
    await run(async () => {
      const { data, error: e } = await logoFromMedia(file.id);
      if (e || !data?.path) throw new ShownError(t('center.logoFromMediaError'));
      const old = draft.logoPath;
      update({ logoPath: data.path, logoMedia: null });
      if (old && old !== data.path) await removeUnusedLogo(ws, old);
      toast(t('center.logoSaved'));
    });
  }
  async function sendLogo(file: File) {
    await run(async () => {
      const ext =
        file.type === 'image/png'
          ? 'png'
          : file.type === 'image/webp'
            ? 'webp'
            : file.type === 'image/svg+xml'
              ? 'svg'
              : null;
      if (!ext) throw new ShownError(t('center.logoType'));
      if (file.size > MAX_LOGO) throw new ShownError(t('center.logoSize'));
      let body: Blob = file;
      if (ext === 'svg') {
        const clean = sanitizeSvg(await file.text());
        if (!clean) throw new ShownError(t('center.logoSvg'));
        body = new Blob([clean], { type: 'image/svg+xml' });
      } else
        body = await plainImage(file).catch(() => {
          throw new ShownError(t('center.logoUnreadable'));
        });
      const path = `${ws}/center-logo-${Math.random().toString(36).slice(2, 10)}.${body.type === 'image/webp' ? 'webp' : ext}`;
      check(await uploadLogoFile(path, body, body.type || file.type));
      const old = draft.logoPath;
      update({ logoPath: path, logoMedia: null });
      if (old && old !== path) await removeUnusedLogo(ws, old);
      toast(t('center.logoSaved'));
    });
  }

  return (
    <>
      <section className="fd-card" aria-labelledby="c-id">
        <div className="fd-card__head">
          <span className="fd-icon-chip">
            <Palette {...ICON} />
          </span>
          <h2 className="fd-card__title" id="c-id">
            {t('center.identity')}
          </h2>
        </div>
        <div className="fd-field">
          <label className="fd-label" htmlFor="c-title">
            {t('center.pageTitle')}
          </label>
          <input
            id="c-title"
            className="fd-input"
            maxLength={120}
            aria-describedby="c-title-h"
            value={draft.title ?? ''}
            onChange={(e) => update({ title: e.target.value })}
          />
          <span className="fd-help" id="c-title-h">
            {t('center.titleHelp')}
          </span>
        </div>
        <div className="fd-field">
          <label className="fd-label" htmlFor="c-intro">
            {t('center.intro')}
          </label>
          <textarea
            id="c-intro"
            className="fd-input"
            rows={2}
            maxLength={600}
            value={draft.intro ?? ''}
            onChange={(e) => update({ intro: e.target.value })}
          />
        </div>
        <div className="fd-field">
          <span className="fd-label" id="c-logo-l">
            {t('center.logo')}
          </span>
          <div className="logo-f" role="group" aria-labelledby="c-logo-l">
            {/* MEDIA-01 : vignette carrée, l'image est le bouton ; « Remplacer… » et « Retirer » dans ⋯ */}
            <MediaThumb
              shape="square"
              image={logoUrl ? <img src={logoUrl} alt="" /> : null}
              fallback={
                <span
                  className="fd-mt__ini"
                  data-ini={initials(wsName ?? '')}
                  style={{ background: brand, color: '#ffffff' }}
                />
              }
              accept="image/png,image/svg+xml,image/webp"
              inputId="c-logo-file"
              describedBy="c-logo-h"
              labels={{
                change: t('center.logoChange'),
                add: t('center.logoChange'),
                options: t('center.logoOptions'),
              }}
              busy={logoBusy}
              onFile={(f) => void uploadLogo(f)}
              onRemove={
                draft.logoPath || draft.logoMedia
                  ? () => update({ logoPath: null, logoMedia: null })
                  : undefined
              }
            />
            <span className="tx" id="c-logo-h">
              <b>
                {draft.logoPath
                  ? t('center.logoSet')
                  : draft.logoMedia
                    ? t('catalog.logoMedia')
                    : t('center.logoNone')}
              </b>
              {t('center.logoHelp')} {t('center.logoFromMediaHelp')}
            </span>
            {/* §3.1 : un logo déjà dans la médiathèque (copié à l'emplacement du logo du centre) */}
            <Button icon={<Images />} disabled={logoBusy} onClick={() => setLogoLibrary(true)}>
              {t('media.choose')}
            </Button>
          </div>
        </div>
        <div className="two">
          <div className="fd-field">
            <label className="fd-label" htmlFor="c-brand">
              {t('center.brand')}
            </label>
            <div className="col-f">
              <ColorSwatch
                label={t('center.brandPicker')}
                labels={{
                  palette: t('common.colorPalette'),
                  shade: t('common.colorShade'),
                  hue: t('common.colorHue'),
                  hex: t('common.colorHex'),
                }}
                value={brandOk ? brandInput : '#000000'}
                onChange={(c) => setBrandColor(c)}
              />
              <input
                id="c-brand"
                type="text"
                value={brandInput}
                maxLength={7}
                spellCheck={false}
                aria-describedby="c-brand-h"
                aria-invalid={!!colorErr || undefined}
                onChange={(e) => setBrandColor(e.target.value.trim())}
              />
            </div>
            {colorErr ? (
              <span className="err-line" id="c-brand-h" role="alert">
                <CircleAlert aria-hidden="true" />
                {colorErr}
              </span>
            ) : (
              <span className="ok-line" id="c-brand-h">
                <CircleCheck aria-hidden="true" />
                {t('center.brandOk', { ratio: ratio(brandRatio) })}
              </span>
            )}
          </div>
        </div>
        <p className="fd-help cfg-help">{t('center.colorsHelp')}</p>
      </section>
      {logoLibrary && ws && (
        <MediaLibrary
          wsId={ws}
          kind="logo"
          destination={t('media.dest.centerLogo')}
          onClose={() => setLogoLibrary(false)}
          onPick={(f) => void pickMediaLogo(f)}
        />
      )}
    </>
  );
}
