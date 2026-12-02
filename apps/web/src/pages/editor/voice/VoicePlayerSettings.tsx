import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpLeft,
  ArrowUpRight,
  CircleDot,
  Layers,
  MessageCircle,
  PanelBottom,
  Scan,
  Sun,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Select, Switch } from '@flowdsiml/ui';
import { ORB_VIGNETTES } from '@flowdsiml/orb/vignettes';
import { Help, SegmentedIcons, SectionTitle } from '../../../components/inspector/Inspector';
import type { DemoSettings } from '../types';
import { OrbPlacer } from './OrbPlacer';

type DemoVoice = NonNullable<DemoSettings['voice']>;

/** Section « Lecteur » de la voix off : réglages de toute la démo (Tesler : la portée est dite), aides derrière « ? ». */
export function VoicePlayerSettings({
  demoVoice,
  autoplay,
  readOnly,
  onChange,
}: {
  demoVoice: DemoVoice;
  autoplay: boolean;
  readOnly: boolean;
  onChange: (patch: DemoVoice) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="vo-demo" role="group" aria-labelledby="vo-demo-t">
      <SectionTitle
        id="vo-demo-t"
        scope={
          <>
            <Layers size={12} aria-hidden="true" />
            {t('editor.voice.forDemoShort')}
          </>
        }
      >
        {t('editor.voice.playerSection')}
      </SectionTitle>
      <div className="vo-rows">
        <div className="vo-row">
          <span className="vo-row__k" id="vo-player-l">
            {t('editor.voice.playerStyle')}
          </span>
          <SegmentedIcons
            labelledBy="vo-player-l"
            value={demoVoice.player ?? 'bubble'}
            disabled={readOnly}
            onChange={(v) => onChange({ player: v })}
            options={[
              {
                value: 'bubble',
                label: t('editor.voice.playerBubble'),
                icon: <MessageCircle aria-hidden="true" />,
              },
              { value: 'orb', label: t('editor.voice.playerOrb'), icon: <CircleDot aria-hidden="true" /> },
              {
                value: 'bar',
                label: t('editor.voice.playerBar'),
                icon: <PanelBottom aria-hidden="true" />,
              },
            ]}
          />
        </div>
        {/* Orbe v4 : affichage de l'orbe quand le lecteur est clair (en sombre : l'orbe d'origine) */}
        {demoVoice.player === 'orb' && (
          <div className="vo-row">
            <span className="vo-row__k" id="vo-orb-l">
              <Sun aria-hidden="true" />
              {t('editor.voice.orbLight')}
            </span>
            <span className="vo-row__v">
              <Select
                size="sm"
                aria-labelledby="vo-orb-l"
                value={demoVoice.orbLook ?? 'aura'}
                disabled={readOnly}
                onChange={(e) =>
                  onChange({
                    orbLook:
                      e.target.value === 'medallion' || e.target.value === 'pearl' ? e.target.value : 'aura',
                  })
                }
                options={(['medallion', 'aura', 'pearl'] as const).map((k) => ({
                  value: k,
                  label: t(`orb.look.${k}`),
                  description: k === 'aura' ? t('orb.look.default') : undefined,
                  icon: (
                    <img className="fd-orb-vignette" src={ORB_VIGNETTES[k]} alt="" width={32} height={32} />
                  ),
                }))}
              />
            </span>
          </div>
        )}
        {/* L62 (arbitrage UX du 02/12, data-l62="position-lecteur") : coin de l'orbe, pour toute la démo.
            Sous Style et « Sur fond clair » (Orbe v4 : cette ligne reste juste sous Style) */}
        {demoVoice.player === 'orb' && (
          <OrbPlacer
            place={demoVoice.orbPlace ?? 'auto'}
            readOnly={readOnly}
            onPlace={(v) => onChange({ orbPlace: v })}
          />
        )}
        {demoVoice.player === 'orb' && (
          <div className="vo-row">
            <span className="vo-row__k" id="vo-place-l">
              {t('editor.voice.orbPlace')}
            </span>
            <SegmentedIcons
              labelledBy="vo-place-l"
              value={demoVoice.orbPlace ?? 'auto'}
              disabled={readOnly}
              onChange={(v) => onChange({ orbPlace: v })}
              options={[
                { value: 'auto', label: t('editor.voice.orbPlace_auto'), icon: <Scan aria-hidden="true" /> },
                {
                  value: 'top-left',
                  label: t('editor.voice.orbPlace_top-left'),
                  icon: <ArrowUpLeft aria-hidden="true" />,
                },
                {
                  value: 'top-right',
                  label: t('editor.voice.orbPlace_top-right'),
                  icon: <ArrowUpRight aria-hidden="true" />,
                },
                {
                  value: 'bottom-left',
                  label: t('editor.voice.orbPlace_bottom-left'),
                  icon: <ArrowDownLeft aria-hidden="true" />,
                },
                {
                  value: 'bottom-right',
                  label: t('editor.voice.orbPlace_bottom-right'),
                  icon: <ArrowDownRight aria-hidden="true" />,
                },
              ]}
            />
          </div>
        )}
        <Switch
          className="vo-row"
          label={<span className="vo-row__k">{t('editor.voice.autoplayDemo')}</span>}
          help={<Help text={t('editor.voice.soundNote')} />}
          checked={autoplay}
          disabled={readOnly}
          onChange={(e) => onChange({ autoplay: e.target.checked })}
        />
        <Switch
          className="vo-row"
          label={<span className="vo-row__k">{t('editor.voice.captionsDemo')}</span>}
          checked={demoVoice.captions !== false}
          disabled={readOnly}
          onChange={(e) => onChange({ captions: e.target.checked })}
        />
      </div>
    </div>
  );
}
