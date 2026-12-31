import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  Check,
  CircleCheck,
  Crosshair,
  EyeOff,
  ImagePlus,
  MousePointerClick,
  Puzzle,
  ShieldCheck,
} from 'lucide-react';
import { AppPage } from '../../components/AppPage';
import { Sk } from '../../components/Skeleton';
import { useAuth } from '../../auth/AuthProvider';
import { demoTitle, extensionDeclared } from './api';
import { pingExtension } from '../../lib/extensionLink';
import { supportHref } from '../../lib/support';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useNarrow } from '../../lib/useNarrow';
import { useHelp } from '../../help/HelpProvider';
import { EXTENSION_LATEST, EXTENSION_URL } from '../../lib/env';
import { formatRelativeShort } from '../../lib/format';
import { versionState } from './extension';
import './extension.css';

/**
 * Retours du 24/11 (2e série) §7, puis r110 et r122 (19/12) : la page dit l'état de l'extension, au présent, avec la
 * même détection et les mêmes textes que l'étape 4 du premier lancement.
 *  - détection : l'extension répond sur ce navigateur (fd:ping), ou s'est déclarée pour le compte ; relue toutes les
 *    2 s tant qu'elle n'est pas là, comme au premier lancement ;
 *  - tant que l'extension n'a pas répondu (1,5 s au plus), ni « absente » ni « installée » ;
 *  - absente : « Pas encore installée sur ce navigateur », « Installer l'extension » (lien de la boutique pris dans la
 *    configuration) ; sans lien : « Importer des images », et « Demander l'extension » pour un propriétaire ou un
 *    administrateur, si l'espace a renseigné un lien de support (lot B du 25/12) ;
 *  - présente : « Installée sur ce navigateur · version … », « Démarrer une capture », puis l'aide ;
 *  - téléphone (moins de 600 px, revue du 31/12, L1-07) : ni capture ni raccourci, l'import d'images et la phrase du premier
 *    lancement.
 */
export function ExtensionPage() {
  const { t } = useTranslation();
  const { profile, user } = useAuth();
  const [seen, setSeen] = useState(!!profile?.extension_seen_at);
  const [declared, setDeclared] = useState<string | null>(profile?.extension_version ?? null);
  const [here, setHere] = useState<string | null>(null);
  // Première réponse de l'extension attendue avant de dire « absente » : ouverte par l'extension à son installation, la
  // page montrerait sinon « Installer l'extension » un instant
  const [asked, setAsked] = useState(false);
  // Bloc fantôme au-delà de 300 ms seulement : la plupart des ouvertures ne clignotent pas (UX, P2-2)
  const [ghost, setGhost] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => live && setAsked(true);
    // Le même appel que ci-dessous fixe `here` ; ici, seule compte la fin de l'attente (1,5 s au plus)
    const timer = window.setTimeout(done, 1500);
    const late = window.setTimeout(() => live && setGhost(true), 300);
    void pingExtension().then((r) => {
      if (live && r) setHere(r.version);
      done();
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearTimeout(late);
    };
  }, []);
  const lastDemoId = profile?.extension_last_demo ?? null;
  const [lastTitle, setLastTitle] = useState<string | null>(null);
  useEffect(() => {
    if (!lastDemoId) return setLastTitle(null);
    let live = true;
    void demoTitle(lastDemoId).then(({ data }) => live && setLastTitle(data?.title ?? null));
    return () => {
      live = false;
    };
  }, [lastDemoId]);
  // Détection : l'extension de ce navigateur, sinon sa déclaration pour le compte (relue toutes les 2 s)
  useEffect(() => {
    let live = true;
    const look = () => {
      void pingExtension().then((r) => live && r && setHere(r.version));
      if (user && !seen)
        void extensionDeclared(user.id).then(({ data }) => {
          if (!live || !data?.extension_seen_at) return;
          setDeclared(data.extension_version ?? null);
          setSeen(true);
        });
    };
    look();
    if (here) return;
    const id = window.setInterval(look, 2000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [user, seen, here]);

  return (
    <AppPage title={t('nav.extension')} className="mk xt">
      {here || seen ? (
        <Ready
          version={here ?? declared}
          lastAt={profile?.extension_last_capture_at ?? null}
          lastTitle={lastTitle}
        />
      ) : asked ? (
        <Welcome />
      ) : (
        <Waiting ghost={ghost} />
      )}
    </AppPage>
  );
}

const PHONE = 600;

/** Carte de l'état installé, en fantôme ; vide avant 300 ms, à la même place. Rien n'est annoncé pendant l'attente. */
function Waiting({ ghost }: { ghost: boolean }) {
  const { can } = useWorkspace();
  const phone = useNarrow(PHONE);
  return (
    <section className={`xt-card xt-ready${ghost ? '' : ' xt-ready--blank'}`} aria-busy="true">
      <Sk w={48} h={48} />
      <div className="xt-ready__txt xt-ready__sk">
        <Sk w="40%" h={20} />
        <Sk w="60%" h={16} />
        <Sk w="30%" h={16} />
      </div>
      <span className="xt-ready__act">
        <Sk w={212} h={40} />
        <Sk w={121} h={21} />
      </span>
      {/* La phrase du téléphone, sur deux lignes */}
      {phone && can('demo.edit') && <Sk className="xt-phone" h={32} />}
    </section>
  );
}

/** « Importer des images » : ouvre « Nouvelle démo » sur l'import. */
function ImportLink() {
  const { t } = useTranslation();
  return (
    <Link className="fd-btn fd-btn--primary" to="/?new=images">
      <ImagePlus aria-hidden="true" />
      {t('onboarding.startImport')}
    </Link>
  );
}

function Welcome() {
  const { t } = useTranslation();
  const phone = useNarrow(PHONE);
  const { current, can } = useWorkspace();
  const admin = current?.role === 'owner' || current?.role === 'admin';
  const support = admin && current ? supportHref(current.settings, t('extension.askSubject')) : null;
  return (
    <section className="xt-card xt-hero" aria-labelledby="xt-hero-t">
      <div className="xt-hero__txt">
        <span className="xt-chip">
          <Puzzle aria-hidden="true" />
          {t('onboarding.browsersShort')}
        </span>
        {/* Lot B (25/12) : sans lien d'installation, on ne demande pas d'installer ; l'import d'images prend le relais */}
        <h2 id="xt-hero-t">{t(EXTENSION_URL ? 'onboarding.extTitle' : 'extension.name')}</h2>
        <p className="xt-sub">
          {t(
            EXTENSION_URL
              ? 'onboarding.extSubtitle'
              : can('demo.edit')
                ? 'extension.notYet'
                : 'extension.notYetViewer',
          )}
        </p>
        {EXTENSION_URL && (
          <p className="xt-state" role="status">
            {t('extension.stateMissing')}
          </p>
        )}
        <h3 className="xt-what">{t('extension.whatTitle')}</h3>
        <ul className="xt-benefits">
          {(['b1', 'b2', 'b3'] as const).map((k) => (
            <li key={k}>
              <Check aria-hidden="true" />
              {t(`extension.${k}`)}
            </li>
          ))}
        </ul>
        {EXTENSION_URL ? (
          <>
            <div className="xt-hero__act">
              <a
                className="fd-btn fd-btn--primary"
                href={EXTENSION_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('extension.install')}
                <ArrowUpRight aria-hidden="true" />
                <span className="sr-only">{t('extension.newTab')}</span>
              </a>
            </div>
            <p className="xt-help">{t('onboarding.pinHelp')}</p>
          </>
        ) : (
          <div className="xt-hero__act">
            {can('demo.edit') && <ImportLink />}
            {support && (
              <a
                className="mk-link-inline"
                href={support}
                target={support.startsWith('https:') ? '_blank' : undefined}
                rel="noopener noreferrer"
              >
                {t('extension.askIt')}
              </a>
            )}
          </div>
        )}
        {phone && can('demo.edit') && <p className="xt-phone">{t('onboarding.phoneImport')}</p>}
      </div>
      {/* Illustration maison (aucune capture de la boutique) : une page, un clic, la fenêtre de l'extension */}
      <div className="xt-ill" aria-hidden="true">
        <div className="xt-ill__page">
          <span className="xt-ill__click" />
          <div className="xt-ill__pop">
            <b>TutoClick</b>
            <span>{t('extension.illStatus')}</span>
            <i />
          </div>
        </div>
      </div>
    </section>
  );
}

function Ready({
  version,
  lastAt,
  lastTitle,
}: {
  version: string | null | undefined;
  lastAt: string | null;
  lastTitle: string | null;
}) {
  const { t } = useTranslation();
  const help = useHelp();
  const { can } = useWorkspace();
  const phone = useNarrow(PHONE);
  const v = versionState(version, EXTENSION_LATEST);
  return (
    <>
      <section className="xt-card xt-ready" aria-labelledby="xt-ready-t">
        <span className="xt-ready__icon" aria-hidden="true">
          <CircleCheck />
        </span>
        <div className="xt-ready__txt">
          <h2 id="xt-ready-t">{t('extension.readyHeading')}</h2>
          <p role="status">{t('extension.stateInstalled', { version: v.version })}</p>
        </div>
        <span className="xt-ready__act">
          {!phone ? (
            <Link className="fd-btn fd-btn--primary" to="/?new=1">
              <Crosshair aria-hidden="true" />
              {t('extension.captureDemo')}
            </Link>
          ) : (
            can('demo.edit') && <ImportLink />
          )}
          <button
            type="button"
            className="link-button"
            onClick={(e) => help?.openArticle('creer-demo-extension', e.currentTarget)}
          >
            {t('extension.article')}
          </button>
        </span>
        {phone && can('demo.edit') && <p className="xt-phone">{t('onboarding.phoneImport')}</p>}
      </section>

      <dl className="xt-facts">
        <div className="xt-fact">
          <dt>{t('extension.version')}</dt>
          <dd>
            {v.known ? v.version : t('extension.versionLegacy', { version: v.version })}
            {' · '}
            {v.upToDate ? t('extension.upToDate') : t('extension.updateAvailable')}
          </dd>
        </div>
        <div className="xt-fact">
          <dt>{t('extension.lastCapture')}</dt>
          <dd>
            {lastAt
              ? lastTitle
                ? t('extension.lastCaptureOf', { when: formatRelativeShort(lastAt), demo: lastTitle })
                : formatRelativeShort(lastAt)
              : t('extension.lastCaptureUnknown')}
          </dd>
        </div>
        {!phone && (
          <div className="xt-fact">
            <dt>{t('extension.shortcut')}</dt>
            <dd className="xt-keys">
              <span className="sr-only">{t('extension.shortcutStop')} : </span>
              <kbd>Alt</kbd>
              <span aria-hidden="true">+</span>
              <kbd>{t('editor.keys.shift')}</kbd>
              <span aria-hidden="true">+</span>
              <kbd>S</kbd>
              <span className="xt-keys__what" aria-hidden="true">
                {t('extension.shortcutStop')}
              </span>
            </dd>
          </div>
        )}
      </dl>

      <section className="xt-card" aria-labelledby="xt-tips-t">
        <h2 id="xt-tips-t">{t('extension.tipsTitle')}</h2>
        <ul className="xt-tips">
          <li>
            <MousePointerClick aria-hidden="true" />
            {t('extension.tip1')}
          </li>
          <li>
            <EyeOff aria-hidden="true" />
            {t('extension.tip2')}
          </li>
          <li>
            <ShieldCheck aria-hidden="true" />
            {t('extension.tip3')}
          </li>
        </ul>
        {EXTENSION_URL && (
          <a className="xt-manage" href={EXTENSION_URL} target="_blank" rel="noopener noreferrer">
            {t('extension.manage')}
            <ArrowUpRight aria-hidden="true" />
            <span className="sr-only">{t('extension.newTab')}</span>
          </a>
        )}
      </section>
    </>
  );
}
