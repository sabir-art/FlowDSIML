import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  FilePlus2,
  FileText,
  GraduationCap,
  ImagePlus,
  LayoutTemplate,
  Megaphone,
  Puzzle,
  Pin,
  Users,
} from 'lucide-react';
import { noteImport } from './editor/ImportNotice';
import { elides, spaceNameFrom } from './workspaceName';
import { createWorkspaceRow, extensionSeenAt, updateUserData } from './api';
import { check, useAction } from '../lib/useAction';
import { EXTENSION_URL } from '../lib/env';
import { supportHref } from '../lib/support';
import { initials } from '../lib/initials';
import { useMediaQuery } from '../lib/useMediaQuery';
import { useAuth } from '../auth/AuthProvider';
import { useWorkspace } from '../workspace/WorkspaceProvider';
import { BrandMark } from '../components/BrandMark';
import { useHelp } from '../help/HelpProvider';
import { createDemoFromImages, IMAGE_ACCEPT, orderImages } from './demos/importImages';
import { insertDemo } from './demos/api';
import { FileDropzone } from '../components/FileDropzone';
import { orderedCategories, type UseCase } from './demos/templates';
import './onboarding.css';
import { PendingInvites } from '../components/PendingInvites';
import { Alert, Select } from '@flowdsiml/ui';

type StepId = 'profile' | 'space' | 'use' | 'ext' | 'capture';
const FULL: StepId[] = ['profile', 'space', 'use', 'ext', 'capture'];
const JOBS = ['trainer', 'advisor', 'comms', 'it', 'other'] as const;
const USES: Array<{ id: UseCase; icon: typeof Users }> = [
  { id: 'train', icon: GraduationCap },
  { id: 'youth', icon: Users },
  { id: 'document', icon: FileText },
  { id: 'comms', icon: Megaphone },
];
const KEY = 'fd.onb.step';

interface Saved {
  step: number;
  firstName: string;
  job: string;
  name: string;
  uses: UseCase[];
  wsId: string | null;
  /** ONB-02 §2 : étape 5 sans extension (variante B), atteinte par « Continuer sans… ». */
  noExt: boolean;
  /** Lot B : import proposé à l'étape 4, puis passé. */
  noImport?: boolean;
  /** PA-02 : titre facultatif de la démo importée. */
  demoName?: string;
}
function readSaved(): Partial<Saved> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
  } catch {
    return {};
  }
}

/**
 * L48-C : assistant de démarrage en plein écran (spec docs/ux/specs/l48c-demarrage.md). Cinq étapes,
 * une question et une action principale par écran, aperçu décoratif à droite. L'étape atteinte et les
 * réponses sont gardées dans sessionStorage. « Nouvel espace » (menu) n'affiche que l'étape Espace.
 */
export function Onboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const newSpace = params.get('nouvel') === '1';
  const steps: StepId[] = newSpace ? ['space'] : FULL;
  const { profile, user } = useAuth();
  const { reload, select, workspaces, error: wsError } = useWorkspace();
  const help = useHelp();
  const narrow = useMediaQuery('(max-width: 899px)');
  // ONB-02 §3 : téléphone et tablette, la capture se fait sur un ordinateur
  const desktopOnly = useMediaQuery('(max-width: 1023px)');
  const saved = useRef(newSpace ? {} : readSaved()).current;
  const meta = (user?.user_metadata ?? {}) as { first_name?: string; job?: string; use_cases?: UseCase[] };
  const [index, setIndex] = useState(Math.min(saved.step ?? 0, steps.length - 1));
  const [firstName, setFirstName] = useState(
    saved.firstName ?? meta.first_name ?? (profile?.full_name ?? '').trim().split(/\s+/)[0] ?? '',
  );
  const [job, setJob] = useState(saved.job ?? meta.job ?? '');
  // N-06 : le premier espace propose le nom tiré de l'adresse e-mail (« Acme »), à changer librement
  const [name, setName] = useState(saved.name ?? (newSpace ? '' : spaceNameFrom(user?.email)));
  const [uses, setUses] = useState<UseCase[]>(saved.uses ?? meta.use_cases ?? []);
  const [wsId, setWsId] = useState<string | null>(saved.wsId ?? null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [extSeen, setExtSeen] = useState(!!profile?.extension_seen_at);
  // ONB-02 : extension disponible = adresse du store réglée (ou extension déjà détectée), même condition
  // que « Bientôt disponible » ; sinon l'étape 4 s'ouvre sur l'import et l'étape 5 est toujours la variante B
  const extAvailable = !!EXTENSION_URL || extSeen;
  // Lot B (25/12) : « Demander l'extension » seulement si l'espace a un lien de support, pour qui l'administre
  const ws = workspaces.find((w) => w.id === wsId);
  const admin = !ws || ws.role === 'owner' || ws.role === 'admin';
  const support = admin && ws ? supportHref(ws.settings, t('extension.askSubject')) : null;
  const [noExt, setNoExt] = useState(saved.noExt ?? false);
  /** L'import a déjà été proposé (étape 4) et passé : l'étape 5 ne le repropose pas. */
  const [noImport, setNoImport] = useState(saved.noImport ?? false);
  // PA-02 : titre facultatif de la démo, demandé à l'import (et non au moment de publier)
  const [demoName, setDemoName] = useState(saved.demoName ?? '');
  const startFile = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  // MEDIA-01 §18.3 : « Importer des captures à la place » remplace le bloc extension par une zone d'envoi
  // ONB-02 §1 : sans extension disponible, toujours l'import ; l'étape bascule seule si l'extension répond
  const [importChosen, setImporting] = useState(false);
  const importing = !extAvailable || importChosen;
  const [importError, setImportError] = useState<string | null>(null);
  const step = steps[index]!;

  // Reprise : étape atteinte et réponses gardées pour un rechargement
  useEffect(() => {
    if (newSpace) return;
    try {
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          step: index,
          firstName,
          job,
          name,
          uses,
          wsId,
          noExt,
          noImport,
          demoName,
        } satisfies Saved),
      );
    } catch {
      /* stockage indisponible */
    }
  }, [newSpace, index, firstName, job, name, uses, wsId, noExt, noImport, demoName]);

  // Le titre de l'étape reçoit le focus à chaque changement d'étape
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [index]);

  // Étape Extension : relecture de profiles.extension_seen_at toutes les 2 s, arrêt en quittant l'étape
  useEffect(() => {
    if (step !== 'ext' || extSeen || !user) return;
    const id = window.setInterval(() => {
      void extensionSeenAt(user.id).then(({ data }) => {
        if (data?.extension_seen_at) setExtSeen(true);
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, [step, extSeen, user]);

  const done = (to = '/') => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* stockage indisponible */
    }
    navigate(to, { replace: true });
  };
  /** ONB-02 §1-2 : « Continuer sans l'extension » ou « sans importer » : étape 5, variante B. */
  const skipToStart = () => {
    setNoExt(true);
    setNoImport(importing);
    setIndex(index + 1);
  };

  async function createWorkspace(wsName: string) {
    const ws = await run(async () => check(await createWorkspaceRow({ p_name: wsName })));
    if (!ws) return null;
    await reload();
    select(ws.id);
    setWsId(ws.id);
    return ws.id as string;
  }

  async function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // PA-02 : Entrée dans le titre ne saute pas l'import (l'écran n'a pas de « Continuer »)
    if (step === 'ext' && importing) return;
    if (step === 'profile') {
      void updateUserData({ first_name: firstName.trim(), job: job || null });
    }
    if (step === 'space' && !wsId) {
      if (!name.trim()) {
        setNameError(t('onboarding.wsRequired'));
        nameInput.current?.focus();
        return;
      }
      if (!(await createWorkspace(name.trim()))) return;
      if (newSpace) return done();
    }
    if (step === 'use') void updateUserData({ use_cases: uses });
    if (step === 'capture') return done();
    if (step === 'ext') setNoExt(false);
    setIndex(index + 1);
  }

  // « Passer » : il faut un espace ; avant sa création, on le crée avec le nom saisi ou un nom par défaut
  async function skip() {
    if (!wsId && workspaces.length === 0 && !wsError) {
      const ok = await createWorkspace(
        // Le nom proposé ne sert que s'il a été vu : « Passer » dès l'étape 1 garde « Espace de Camille »
        (index >= steps.indexOf('space') && name.trim()) ||
          t(elides(firstName) ? 'onboarding.defaultNameElided' : 'onboarding.defaultName', {
            name: firstName.trim(),
          }).trim(),
      );
      if (!ok) return;
    }
    done();
  }

  // Import d'images à la place de l'extension : une démo, une étape par image, puis l'éditeur
  async function importImages(files: File[]) {
    if (!wsId || !user || !files.length) return;
    const id = await run(async () =>
      createDemoFromImages({
        workspaceId: wsId,
        userId: user.id,
        folderId: null,
        title: demoName.trim() || t('demos.untitled'),
        files,
      }),
    );
    if (!id) return;
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* stockage indisponible */
    }
    noteImport(id, files.length);
    navigate(`/demos/${id}/edit?guide=1`, { replace: true });
  }

  // ONB-02 §2 B : « Partir d'une démo vide » : une démo sans étape, puis l'éditeur
  async function createBlank() {
    if (!wsId || !user) return;
    const d = await run(async () =>
      check(
        await insertDemo({
          workspace_id: wsId,
          title: t('demos.untitled'),
          created_by: user.id,
          folder_id: null,
        }),
      ),
    );
    if (d) done(`/demos/${d.id}/edit`);
  }

  const title = (id: string, text: string, after?: ReactNode) => (
    <h1 id={id} ref={heading} tabIndex={-1} className="obx-h1">
      {text}
      {after}
    </h1>
  );
  const total = steps.length;
  const jobLabel = job ? t(`onboarding.jobs.${job}`) : '';

  // ONB-02 §3 : ligne d'information en tête des étapes 4 et 5, sous 1 024 px
  // Lot B : avec l'import à l'écran, il passe d'abord ; une seule phrase, sous le bouton (voir l'étape 4)
  const desktopNote = desktopOnly ? (
    <div className="obx-desk">
      <Alert kind="info">{t('onboarding.desktopOnly')}</Alert>
    </div>
  ) : null;
  // ONB-02 §2 : étape 5 sans extension (variante B)
  const startB = step === 'capture' && (!extAvailable || noExt);
  const pickFiles = (files: File[]) => {
    const kept = orderImages(files);
    setImportError(kept.length ? null : t('demos.newImportBadType'));
    if (kept.length) void importImages(kept);
  };

  let body: ReactNode;
  let preview: ReactNode = null;
  if (step === 'profile') {
    body = (
      <>
        {title('obx-t', t('onboarding.profileTitle', { name: firstName.trim() || '' }).replace(/,\s*$/, ''))}
        <p className="obx-sub">{t('onboarding.profileSub')}</p>
        <div className="obx-fields">
          <label className="fd-field">
            <span className="fd-label">{t('onboarding.firstName')}</span>
            <input
              className="fd-input"
              autoComplete="given-name"
              name="given-name"
              maxLength={60}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </label>
          <label className="fd-field">
            <span className="fd-label">{t('onboarding.job')}</span>
            <Select value={job} onChange={(e) => setJob(e.target.value)}>
              <option value="">{t('onboarding.jobNone')}</option>
              {JOBS.map((j) => (
                <option key={j} value={j}>
                  {t(`onboarding.jobs.${j}`)}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </>
    );
    preview = (
      <div className="obx-card obx-profile">
        <span className="obx-avatar">{initials(firstName || profile?.full_name || user?.email || '?')}</span>
        <b>{firstName || '…'}</b>
        {jobLabel && <span>{jobLabel}</span>}
      </div>
    );
  } else if (step === 'space') {
    body = (
      <>
        {title('obx-t', t('onboarding.wsTitle'))}
        <p className="obx-sub">{t('onboarding.nameHelp')}</p>
        <div className="obx-fields">
          <label className="fd-field">
            <span className="fd-label">{t('onboarding.name')}</span>
            <input
              ref={nameInput}
              className="fd-input"
              maxLength={80}
              value={name}
              readOnly={!!wsId}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'obx-name-err' : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
            />
            {nameError && (
              <span className="fd-error" id="obx-name-err">
                {nameError}
              </span>
            )}
          </label>
        </div>
      </>
    );
    preview = (
      <div className="obx-card obx-side">
        <BrandMark size={28} />
        <span className="obx-ws">
          <span className="obx-ws__logo">{initials(name || '?')}</span>
          <b>{name || t('onboarding.name')}</b>
        </span>
        {[t('nav.demos'), t('nav.center'), t('nav.analytics')].map((x) => (
          <span key={x} className="obx-side__item">
            {x}
          </span>
        ))}
      </div>
    );
  } else if (step === 'use') {
    body = (
      <fieldset className="obx-fieldset">
        <legend>{title('obx-t', t('onboarding.useTitle'))}</legend>
        <p className="obx-sub">{t('onboarding.useSub')}</p>
        <div className="obx-uses">
          {USES.map(({ id, icon: Icon }) => (
            <label key={id} className={`obx-use${uses.includes(id) ? ' is-on' : ''}`}>
              <input
                type="checkbox"
                checked={uses.includes(id)}
                onChange={(e) => setUses((u) => (e.target.checked ? [...u, id] : u.filter((x) => x !== id)))}
              />
              <Icon aria-hidden="true" />
              <b>{t(`onboarding.uses.${id}`)}</b>
              <span>{t(`onboarding.uses.${id}Help`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
    preview = (
      <div className="obx-tpls">
        {orderedCategories(uses)
          .slice(0, 3)
          .map((c) => (
            <div key={c} className="obx-card obx-tpl">
              {t(`templates.cat.${c}`)}
            </div>
          ))}
      </div>
    );
  } else if (step === 'ext') {
    body = (
      <>
        {!importing && desktopNote}
        {/* ONB-02 §1 : sans extension disponible, l'étape s'ouvre directement sur l'import ; avec, comme avant */}
        {title('obx-t', t(importing ? 'onboarding.importTitle' : 'onboarding.extTitle'))}
        {importing ? (
          // COMP-01 §18.3 : en mode import, le titre et la phrase parlent de l'import, pas de l'extension
          // Lot B : sans extension disponible, la phrase le dit et propose l'import (sur ordinateur)
          <p className="obx-sub">
            {t(extAvailable || desktopOnly ? 'onboarding.importSubtitle' : 'extension.notYet')}
          </p>
        ) : (
          <p className="obx-sub">{t('onboarding.extSubtitle')}</p>
        )}
        {importing ? (
          <>
            {/* PA-02 : même champ que « Nouvelle démo » (CR-04) */}
            <div className="obx-fields">
              <div className="fd-field">
                <label className="fd-label" htmlFor="obx-demo-name">
                  {t('demos.newDemoName')}
                </label>
                <input
                  id="obx-demo-name"
                  className="fd-input"
                  maxLength={160}
                  autoComplete="off"
                  placeholder={t('demos.newDemoNamePlaceholder')}
                  aria-describedby="obx-demo-name-help"
                  value={demoName}
                  disabled={busy}
                  onChange={(e) => setDemoName(e.target.value)}
                />
                <span className="fd-help" id="obx-demo-name-help">
                  {t('demos.newDemoNameHelp')}
                </span>
              </div>
            </div>
            {/* MEDIA-01 §18.3 : zone large à la place du bloc extension, même aide que « Nouvelle démo » */}
            <FileDropzone
              className="obx-zone"
              label={t('demos.newImport')}
              inputId="onboarding-file"
              accept={IMAGE_ACCEPT}
              multiple
              icon={<ImagePlus />}
              title={t(desktopOnly ? 'onboarding.phoneTitle' : 'onboarding.dropTitle')}
              hint={t('onboarding.importHint')}
              pickLabel={t('onboarding.startImport')}
              primary
              busy={busy}
              busyLabel={t('demos.newImportSending')}
              error={importError}
              onFiles={pickFiles}
            />
          </>
        ) : narrow ? (
          <p className="obx-note">{t('onboarding.extDesktop')}</p>
        ) : (
          <ol className="obx-lines">
            <li className={extSeen ? 'is-done' : undefined}>
              <span className="obx-num" aria-hidden="true">
                {extSeen ? <Check /> : 1}
              </span>
              <span className="obx-line">
                {t('onboarding.ext1')}
                {/* C3 : extension détectée, plus de bouton d'installation */}
                {extSeen ? null : EXTENSION_URL ? (
                  <a className="fd-btn" href={EXTENSION_URL} target="_blank" rel="noopener noreferrer">
                    {t('onboarding.addToChrome')}
                    <ExternalLink aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    className="fd-btn"
                    onClick={(e) => help?.openArticle('creer-demo-extension', e.currentTarget)}
                  >
                    {t('onboarding.addToChrome')}
                  </button>
                )}
                {extSeen && (
                  <span className="obx-ok" role="status">
                    {t('onboarding.extDetected')}
                  </span>
                )}
              </span>
            </li>
            <li>
              <span className="obx-num" aria-hidden="true">
                2
              </span>
              <span className="obx-line">{t('onboarding.pinHelp')}</span>
            </li>
          </ol>
        )}
        {importing && desktopOnly && <p className="obx-foot">{t('onboarding.phoneImport')}</p>}
        <p className="obx-links">
          {extAvailable && (
            <button
              type="button"
              className="link-button"
              disabled={busy}
              aria-expanded={importing}
              onClick={() => {
                setImporting(!importing);
                setImportError(null);
              }}
            >
              {importing ? t('onboarding.extInstead') : t('onboarding.importInstead')}
            </button>
          )}
          {!extAvailable && support && (
            <a
              href={support}
              target={support.startsWith('https:') ? '_blank' : undefined}
              rel="noopener noreferrer"
            >
              {t('extension.askIt')}
            </a>
          )}
          <button type="button" className="link-button" onClick={skipToStart}>
            {importing ? t('onboarding.continueNoImport') : t('onboarding.extSkip')}
          </button>
        </p>
        {/* Navigateurs pris en charge : seulement quand l'extension peut s'installer */}
        {!importing && <p className="obx-foot">{t('onboarding.browsersShort')}</p>}
      </>
    );
    // En mode import, l'illustration de l'extension laisse la place à celle des fichiers
    preview = importing ? (
      // COMP-01 §18.3 : trois captures numérotées, dans l'ordre de leurs noms de fichiers
      <div className="obx-files">
        {['ecran-1.png', 'ecran-2.png', 'ecran-10.png'].map((name, i) => (
          <div key={name} className="obx-card obx-file">
            <span className="obx-file__shot">
              <span className="obx-file__num">{i + 1}</span>
            </span>
            <span className="obx-file__name">{name}</span>
          </div>
        ))}
      </div>
    ) : (
      <div className="obx-card obx-browser">
        <span className="obx-browser__bar">
          <span className="obx-browser__url" />
          <span className="obx-browser__ext">
            <Puzzle />
          </span>
          <span className="obx-browser__pin">
            <Pin />
          </span>
        </span>
        <span className="obx-browser__menu">
          <span>
            <BrandMark size={16} /> TutoClick
          </span>
          <Pin className="obx-browser__pinned" />
        </span>
      </div>
    );
  } else if (startB) {
    // ONB-02 §2 B : sans extension, trois façons de commencer ; chaque ligne est l'action (pas de bouton principal)
    // Lot B : l'import déjà proposé à l'étape 4 n'y revient pas ; « Partir d'une démo vide » passe en premier
    const starts = [
      ['startImport', ImagePlus, () => startFile.current?.click()],
      ['startTemplate', LayoutTemplate, () => done('/?new=modeles')],
      ['startBlank', FilePlus2, () => void createBlank()],
    ] as const;
    body = (
      <>
        {!noImport && desktopNote}
        {title('obx-t', t('onboarding.startTitle'))}
        <p className="obx-sub">{t(noImport ? 'onboarding.startSubNoImport' : 'onboarding.startSub')}</p>
        {/* L'import a déjà été proposé à l'étape 4 : ni ligne, ni champ sans bouton */}
        {!noImport && (
          <input
            ref={startFile}
            id="obx-start-file"
            type="file"
            // Comme FileDropzone : caché à l'écran (sr-only, jamais display: none), ouvert par la ligne « Importer des images »
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            accept={IMAGE_ACCEPT}
            multiple
            onChange={(e) => {
              pickFiles([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        )}
        <ul className="obx-starts">
          {(noImport ? [starts[2], starts[1]] : starts).map(([key, Icon, go]) => (
            <li key={key}>
              <button
                type="button"
                className="obx-start"
                disabled={busy}
                aria-controls={key === 'startImport' ? 'obx-start-file' : undefined}
                onClick={go}
              >
                <span className="obx-start__tile" aria-hidden="true">
                  <Icon />
                </span>
                <span className="obx-start__txt">
                  <b>{t(`onboarding.${key}`)}</b>
                  <span>{t(`onboarding.${key}Help`)}</span>
                </span>
                <ChevronRight className="obx-start__go" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {importError && (
          <p className="fd-error obx-start__err" role="alert">
            {importError}
          </p>
        )}
      </>
    );
    preview = noImport ? (
      <div className="obx-tpls">
        {orderedCategories(uses)
          .slice(0, 3)
          .map((c) => (
            <div key={c} className="obx-card obx-tpl">
              {t(`templates.cat.${c}`)}
            </div>
          ))}
      </div>
    ) : (
      <div className="obx-files">
        {['ecran-1.png', 'ecran-2.png', 'ecran-10.png'].map((name, i) => (
          <div key={name} className="obx-card obx-file">
            <span className="obx-file__shot">
              <span className="obx-file__num">{i + 1}</span>
            </span>
            <span className="obx-file__name">{name}</span>
          </div>
        ))}
      </div>
    );
  } else {
    // ONB-02 §2 A : après l'extension installée ; pas de lien vers une démo d'exemple tant qu'elle n'existe pas
    body = (
      <>
        {desktopNote}
        {title('obx-t', t('onboarding.captureTitle'))}
        <p className="obx-sub">{t('onboarding.captureSub')}</p>
        <ol className="obx-lines">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              <span className="obx-num" aria-hidden="true">
                {n}
              </span>
              <span className="obx-line">{t(`onboarding.capture${n}`)}</span>
            </li>
          ))}
        </ol>
      </>
    );
    preview = (
      <div className="obx-card obx-panel">
        <span className="obx-panel__head">
          <BrandMark size={18} />
        </span>
        <span className="obx-panel__start">{t('onboarding.popStart')}</span>
      </div>
    );
  }

  return (
    <div className="obx">
      <header className="obx-top">
        {/* LOGO-01 : logo complet de 400 px ; icône compacte quand la barre est trop étroite */}
        <span className="obx-logo" data-gap-exempt="">
          <span className="obx-logo--full">
            <BrandMark full width={400} />
          </span>
          <span className="obx-logo--compact">
            <BrandMark size={32} />
          </span>
        </span>
        {total > 1 && (
          <div
            className="obx-progress"
            role="progressbar"
            aria-label={t('onboarding.progress')}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={index + 1}
            aria-valuetext={t('onboarding.stepOf', { n: index + 1, total })}
          >
            <span
              className="obx-progress__bars"
              aria-hidden="true"
              /* §18.6 : barre de progression segmentée, segments accolés */ data-gap-exempt=""
            >
              {steps.map((s, i) => (
                <span key={s} className={i <= index ? 'on' : undefined} />
              ))}
            </span>
            <span className="obx-progress__label">{t('onboarding.stepOf', { n: index + 1, total })}</span>
          </div>
        )}
        <button type="button" className="fd-btn fd-btn--ghost" onClick={() => void skip()} disabled={busy}>
          {t('onboarding.skip')}
        </button>
      </header>
      <div className="obx-cols">
        <main className="obx-main" id="main">
          {!newSpace && <PendingInvites />}
          <form className="obx-form" onSubmit={(e) => void next(e)} noValidate aria-labelledby="obx-t">
            {error && (
              <div className="alert alert-danger" role="alert">
                <CircleAlert aria-hidden="true" />
                {error}
              </div>
            )}
            {body}
            <div className="obx-actions">
              {index > 0 ? (
                // Revue du 31/12, L1-04 : style du BackButton (NAV-03), qui ne prend qu'un lien
                <button type="button" className="fd-back obx-back" onClick={() => setIndex(index - 1)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                  <span>{t('onboarding.previous')}</span>
                </button>
              ) : (
                <span />
              )}
              {startB ? (
                // ONB-02 §2 B : pas de bouton principal, chaque choix est l'action ; N-05 : la sortie en bouton secondaire
                <button type="button" className="fd-btn" onClick={() => done()}>
                  {t('onboarding.openSpace')}
                </button>
              ) : step === 'ext' && importing ? null : (
                // ONB-02 §1 : en mode import, le « Continuer » générique (vers l'extension) disparaît
                <button type="submit" className="fd-btn fd-btn--primary fd-btn--lg" disabled={busy}>
                  {step === 'capture' || newSpace ? t('onboarding.openSpace') : t('onboarding.continue')}
                </button>
              )}
            </div>
          </form>
        </main>
        {!narrow && (
          <aside className="obx-preview" aria-hidden="true">
            {preview}
          </aside>
        )}
      </div>
    </div>
  );
}
