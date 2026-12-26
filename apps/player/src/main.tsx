import { render, type JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { manifestSchema, type Manifest } from '@flowdsiml/manifest';
import { computedVariables, variablesFromSearch, type VariableValues } from '@flowdsiml/core';
import {
  datasetRowOf,
  learnerResume,
  NetworkError,
  openDemo,
  takeAccessReturn,
  resolveAddress,
  resolveLink,
  submitLead,
  Tracker,
  type GateInfo,
  type ResumeInfo,
} from './api';
import { ResumeCard, resumable } from './Resume';
import { datasetKey, embedAllowed, parseRoute } from './logic';
import { strings } from './i18n';
import { APP_ORIGIN } from './config';
import { Player, type PresentState } from './Player';
import { EmailGate, PasswordGate, StartScreen, SysScreen, type SysKind } from './Gate';
import { fromCenterParams, type FromCenter } from './CenterNext';
import './fonts.css';
import '@flowdsiml/player-core/player-core.css';
import '@flowdsiml/ui/tooltip.css';
import '@flowdsiml/ui/password.css';
import './player.css';
import { installTooltips } from '@flowdsiml/ui/tooltip';
import { uiLang } from './docLang';
import { ONE_LANGUAGE, browserLocale } from './uneLangue';

type State =
  | { status: 'loading' }
  | { status: 'error'; kind: SysKind; locale: string; info?: GateInfo }
  | { status: 'gate'; demoId: string; info: GateInfo; open: (r: GateInfo) => void }
  | {
      status: 'ready';
      manifest: Manifest;
      values: VariableValues;
      linkToken: string | null;
      /** L25-13 : ligne du jeu de données choisie pour le lien personnalisé. */
      datasetRow?: number | null;
      /** Même ligne, demandée au serveur (version publiée : ses lignes ne sont pas dans le fichier). */
      dataset?: string[] | null;
      /** L26-08 : mesure des visites de l'espace. */
      visitMeasure?: boolean;
      preview: boolean;
      /** ED-04 : aperçu de l'éditeur, valeurs choisies pour les variables (Exemples ou Valeurs par défaut). */
      samples?: Samples;
      /** VE-01 : bandeau d'une version publiée relue par son équipe (« Version 2 du 20 déc. · lecture seule »). */
      note?: string;
      startQuiz?: boolean;
      /** L13 : reprise proposée (« Bon retour ») tant que l'apprenant n'a pas choisi. */
      resume?: ResumeInfo;
      startStep?: number;
      /** L22 : présentation pilotée par l'app (vue présentateur, écran public). */
      present?: PresentState;
      /** L16 : intégration avec démarrage au clic (?start=click), langue imposée (?lang=fr|en). */
      clickToStart?: boolean;
      uiLocale?: 'fr' | 'en';
      /** L19b : lecteur affiché dans la page publique (statistiques « Page publique »). */
      channel?: 'page' | null;
      /** L38-4 : module ouvert depuis le centre de formation. */
      fromCenter?: FromCenter | null;
      /** LECT-01 §3 : ouverte après la porte (mot de passe, lien d'accès par e-mail). */
      focusTitle?: boolean;
    };

const inIframe = window.parent !== window;
// L16 : intégré (widget bouton + pop-up), Échap non traité par le lecteur ferme la fenêtre hôte :
// le focus est dans l'iframe, la page hôte ne reçoit pas la touche autrement.
if (inIframe)
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Après les gestionnaires du lecteur (menu, pop-up), qui marquent la touche comme traitée
    setTimeout(() => {
      if (!e.defaultPrevented) parent.postMessage({ type: 'tutoclick:escape' }, '*');
    });
  });
const parentOrigin = (() => {
  const a = location.ancestorOrigins?.[0];
  if (a) return a;
  try {
    return document.referrer ? new URL(document.referrer).origin : null;
  } catch {
    return null;
  }
})();

const NETWORK = Symbol('network');

/** ED-04 : valeurs d'aperçu envoyées par l'éditeur. */
type Samples = { with: 'examples' | 'fallbacks'; values: VariableValues };
function samplesOf(d: unknown): Samples | undefined {
  const m = d as { previewWith?: unknown; values?: unknown };
  if (m.previewWith !== 'examples' && m.previewWith !== 'fallbacks') return undefined;
  return {
    with: m.previewWith,
    values: Object.fromEntries(
      Object.entries((m.values ?? {}) as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string',
      ),
    ),
  };
}

/** L36 : après quelques secondes sans réponse, on dit que la connexion est lente (le chargement continue). */
const ROOT = document.getElementById('root')!;
/** Écran d'attente écrit dans index.html : repris tel quel, puis complété (VT-02). */
const SKELETON = ROOT.querySelector('.sk')?.innerHTML ?? '';
const SLOW_MS = 8000;

/** VT-02 : la forme du lecteur, au thème du visiteur ; une ligne quand la connexion est lente. */
function Loading({ text, slow, since }: { text: string; slow: string; since: number }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), Math.max(0, SLOW_MS - since));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mesuré une fois, à l'affichage
  }, []);
  return (
    <div class="sk">
      <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: SKELETON }} />
      <p role="status">{late ? slow : <span class="sr-only">{text}</span>}</p>
    </div>
  );
}

function App() {
  const [state, setState] = useState<State>({ status: 'loading' });
  // L36 : chaque « Réessayer » (ou le retour du réseau) relance l'ouverture de la démo
  const [attempt, setAttempt] = useState(0);
  const t = strings(browserLocale().startsWith('en') ? 'en' : 'fr');

  useEffect(() => {
    // L39 : retour d'un lien d'accès : jeton lu une fois, adresse réécrite aussitôt (#/d/<démo>)
    const back = takeAccessReturn(location, history);
    const route = parseRoute(location.hash);
    let cancelled = false;
    const fail = (kind: SysKind, locale = browserLocale(), info?: GateInfo) =>
      !cancelled && setState({ status: 'error', kind, locale, info });
    // L36 : une adresse ou un lien qui n'a pas pu être vérifié (réseau) n'est pas pour autant inconnu
    const unreachable = (e: unknown) => (e instanceof NetworkError ? NETWORK : null);

    async function boot() {
      if (route.kind === 'preview') {
        // Aperçu : le manifeste vient de l'éditeur (origine vérifiée), rien n'est enregistré.
        const onMsg = (e: MessageEvent) => {
          if (e.origin !== APP_ORIGIN) return;
          // L22 : la vue présentateur impose l'étape, l'écran noir et le masquage des points chauds
          if ((e.data as { type?: string })?.type === 'fd:present') {
            const p = e.data as { index?: unknown; black?: unknown; hideHotspots?: unknown };
            const present: PresentState = {
              index: typeof p.index === 'number' ? p.index : 0,
              black: p.black === true,
              hideHotspots: p.hideHotspots === true,
            };
            setState((st) => (st.status === 'ready' ? { ...st, present } : st));
            return;
          }
          // ED-04 : autre choix de valeurs, sans quitter l'étape
          if ((e.data as { type?: string })?.type === 'fd:preview-values')
            return setState((st) => (st.status === 'ready' ? { ...st, samples: samplesOf(e.data) } : st));
          if ((e.data as { type?: string })?.type !== 'fd:preview') return;
          const parsed = manifestSchema.safeParse((e.data as { manifest: unknown }).manifest);
          if (parsed.success)
            setState({
              status: 'ready',
              manifest: parsed.data,
              values: {
                ...computedVariables(
                  { title: parsed.data.title, stepCount: parsed.data.steps.length },
                  parsed.data.locale,
                ),
                ...variablesFromSearch(
                  location.search,
                  parsed.data.variables.map((v) => v.key),
                ),
              },
              linkToken: null,
              preview: true,
              samples: samplesOf(e.data),
              note:
                typeof (e.data as { note?: unknown }).note === 'string'
                  ? (e.data as { note: string }).note
                  : undefined,
              // « Tester le quiz » (éditeur) : l'aperçu s'ouvre directement sur le quiz
              startQuiz: (e.data as { startQuiz?: boolean }).startQuiz === true,
              // « Lire depuis ici » (éditeur) : l'aperçu commence à l'étape choisie
              startStep:
                typeof (e.data as { startStep?: unknown }).startStep === 'number'
                  ? (e.data as { startStep: number }).startStep
                  : undefined,
            });
        };
        addEventListener('message', onMsg);
        // Aperçu en onglet (opener) ou intégré dans l'éditeur (parent)
        (window.opener ?? (window.parent !== window ? window.parent : null))?.postMessage(
          { type: 'fd:preview-ready' },
          APP_ORIGIN,
        );
        return;
      }
      let demoId: string;
      let linkVars: VariableValues = {};
      let linkToken: string | null = null;
      let linkRow: number | null = null;
      let search = '';
      if (route.kind === 'demo') {
        demoId = route.id;
        search = route.search;
      } else if (route.kind === 'address') {
        const id = await resolveAddress(route.address).catch(unreachable);
        if (id === NETWORK) return fail('network');
        if (!id) return fail('notFound');
        demoId = id;
        search = route.search;
      } else if (route.kind === 'link') {
        const link = await resolveLink(route.token).catch(unreachable);
        if (link === NETWORK) return fail('network');
        if (!link) return fail('expired');
        demoId = link.demoId;
        linkVars = link.variables ?? {};
        linkRow = typeof link.datasetRow === 'number' ? link.datasetRow : null;
        linkToken = route.token;
        search = route.search;
      } else {
        return fail('notFound');
      }
      // L13 : reprise d'un apprenant identifié par son lien personnalisé (en parallèle de l'ouverture)
      const resumeP = linkToken ? learnerResume(linkToken, demoId).catch(() => null) : Promise.resolve(null);
      // L11 : l'accès est décidé côté serveur (open-demo), qui sert le manifeste et des images signées
      const opened = await openDemo(demoId, undefined, back?.token ?? undefined);
      // Lien d'accès périmé ou déjà utilisé : écran « Ce lien d'accès a expiré »
      const gate: GateInfo =
        back && opened.status === 'email_required' ? { ...opened, status: 'link_expired' } : opened;
      // LECT-01 §3 : `viaGate` : la porte vient de s'ouvrir (mot de passe, ou retour d'un lien d'accès)
      const start = async (r: GateInfo, viaGate = false) => {
        const manifest = r.manifest;
        if (!manifest) return fail('notFound');
        // L16 : réglages d'intégration (code iframe, widget)
        const q = (k: string) =>
          new URLSearchParams(search).get(k) ?? new URLSearchParams(location.search).get(k);
        // L19b : le lecteur intégré dans la page publique (même origine) n'est pas une intégration tierce
        const onPage = q('ch') === 'page' && parentOrigin === location.origin;
        if (!onPage && !embedAllowed(manifest.allowedEmbedOrigins, inIframe, parentOrigin, manifest.demoId))
          return fail('blocked', manifest.locale);
        document.title = manifest.title;
        const keys = manifest.variables.map((v) => v.key);
        // Priorité : URL (?company=…) > lien personnalisé > valeurs par défaut
        const values = {
          // L46 : titre de la démo, nombre d'étapes et date du jour, toujours connus du lecteur
          ...computedVariables({ title: manifest.title, stepCount: manifest.steps.length }, manifest.locale),
          ...linkVars,
          ...variablesFromSearch(search, keys),
          ...variablesFromSearch(location.search, keys),
        };
        // P12 : « Ouvrir l'aperçu » depuis l'app (?preview=1) n'enregistre pas de statistiques
        const preview = [search, location.search].some((q) => new URLSearchParams(q).get('preview') === '1');
        const resume = preview ? null : await resumeP;
        const lang = q('lang');
        const ds = manifest.dataset?.remote ? manifest.dataset : null;
        const dsKey = ds ? datasetKey(ds, values) : undefined;
        const dataset =
          ds && (dsKey || linkRow !== null)
            ? await datasetRowOf(manifest.demoId, dsKey, linkRow !== null ? linkToken : null)
            : null;
        if (!cancelled)
          setState({
            status: 'ready',
            channel: onPage ? 'page' : null,
            manifest,
            values,
            linkToken,
            datasetRow: linkRow,
            dataset,
            visitMeasure: r.visitMeasure !== false,
            preview,
            resume: resumable(resume) ? resume : undefined,
            clickToStart: q('start') === 'click' && !preview,
            fromCenter: fromCenterParams(search),
            uiLocale: lang === 'fr' || lang === 'en' ? lang : undefined,
            focusTitle: viaGate,
          });
      };
      if (gate.status === 'ok') return void start(gate, !!back?.token);
      if (gate.status === 'network') return fail('network');
      if (gate.status === 'expired' || gate.status === 'unavailable')
        return fail('expired', browserLocale(), gate);
      if (
        gate.status === 'password_required' ||
        gate.status === 'password_wrong' ||
        gate.status === 'locked' ||
        gate.status === 'email_required' ||
        gate.status === 'email_not_allowed' ||
        gate.status === 'link_expired'
      ) {
        if (gate.title) document.title = gate.title;
        if (!cancelled) setState({ status: 'gate', demoId, info: gate, open: (r) => void start(r, true) });
        return;
      }
      return fail('notFound');
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // L11 : les URL d'images signées valent 1 h ; on les renouvelle avant (sessions longues), sans
  // recharger la démo (les adresses sont remplacées sur place, l'étape en cours ne bouge pas).
  useEffect(() => {
    if (state.status !== 'ready') return;
    const m = state.manifest;
    if (!m.steps.some((st) => st.image?.url.includes('/object/sign/'))) return;
    const id = setInterval(
      () => {
        void openDemo(m.demoId).then((r) => {
          if (r.status !== 'ok' || !r.manifest) return;
          const fresh = new Map(r.manifest.steps.map((st) => [st.id, st.image?.url]));
          for (const st of m.steps) {
            const u = fresh.get(st.id);
            if (st.image && u) st.image.url = u;
          }
        });
      },
      50 * 60 * 1000,
    );
    return () => clearInterval(id);
  }, [state]);

  const tracker = useMemo(
    () =>
      state.status === 'ready'
        ? Object.assign(
            new Tracker(state.manifest.demoId, state.manifest.versionId, state.linkToken, !state.preview, {
              workspaceId: state.manifest.workspaceId,
              measure: state.visitMeasure !== false && !state.preview,
            }),
            { channel: state.channel ?? null },
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.status === 'ready' ? state.manifest : null],
  );

  // Les vraies valeurs (titre, date, adresse) passent avant les exemples
  const values = useMemo(
    () => (state.status === 'ready' ? { ...state.samples?.values, ...state.values } : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.status === 'ready' && state.values, state.status === 'ready' && state.samples],
  );

  if (state.status === 'loading')
    return <Loading text={t.loading} slow={t.slow} since={attempt ? 0 : performance.now()} />;
  if (state.status === 'error')
    return (
      <SysScreen
        kind={state.kind}
        locale={state.locale}
        info={state.info}
        onRetry={() => {
          setState({ status: 'loading' });
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (state.status === 'gate')
    return state.info.mode ? (
      <EmailGate demoId={state.demoId} locale={browserLocale()} info={state.info} />
    ) : (
      <PasswordGate demoId={state.demoId} locale={browserLocale()} info={state.info} onOpen={state.open} />
    );
  const m = state.manifest;
  // D23 (r118) : interface en français, quelle que soit la langue demandée par le lien ou la démo
  const startLang = ONE_LANGUAGE ? 'fr' : (state.uiLocale ?? (m.locale === 'en' ? 'en' : 'fr'));
  if (state.clickToStart)
    return (
      <StartScreen
        t={strings(startLang)}
        lang={startLang}
        titleLang={m.locale}
        title={m.title}
        workspace={m.workspaceName}
        onStart={() => setState({ ...state, clickToStart: false })}
      />
    );
  if (state.resume) {
    const resume = state.resume;
    return (
      <ResumeCard
        t={t}
        info={resume}
        title={m.title}
        workspace={m.workspaceName}
        onResume={() => setState({ ...state, resume: undefined, startStep: resume.module!.seen })}
        onRestart={() => setState({ ...state, resume: undefined, startStep: 0 })}
      />
    );
  }
  return (
    <Player
      manifest={m}
      values={values}
      datasetRowIndex={state.datasetRow ?? null}
      datasetServed={state.dataset ?? null}
      tracker={tracker!}
      preview={state.preview}
      previewWith={state.samples?.with}
      previewNote={state.note}
      startQuiz={state.startQuiz}
      startStep={state.startStep}
      present={state.present}
      uiLocale={state.uiLocale}
      measureInfo={!state.preview && !state.present && state.visitMeasure !== false}
      fromCenter={state.preview ? null : (state.fromCenter ?? null)}
      focusTitle={state.focusTitle}
      onLead={async (_form, data) => {
        if (state.preview) return;
        await submitLead({
          demoId: m.demoId,
          versionId: m.versionId,
          email: data.email,
          fields: data.fields,
          consent: data.consent,
          visitorId: tracker!.visitorId,
          linkToken: state.linkToken,
        });
      }}
    />
  );
}

// L14 : le centre de formation a sa propre page ; passer du centre à un module (ou l'inverse) recharge
// le lecteur, qui ne démarre qu'une fois par chargement. La navigation interne au centre ne recharge pas.
const first = parseRoute(location.hash);
addEventListener('hashchange', () => {
  const next = parseRoute(location.hash);
  const sameCenter = first.kind === 'center' && next.kind === 'center' && next.slug === first.slug;
  if (!sameCenter) location.reload();
});
// L44 : infobulles des boutons à icône (Langue, Plein écran, contrôles…)
installTooltips();
// LECT-01 §1 : langue de l'interface dès le chargement (chaque écran la précise ensuite)
document.documentElement.lang = uiLang(browserLocale());
/**
 * Poids du lecteur : le Centre et la page publique sont dans des fichiers à part, code et styles ; une démo ne les télécharge
 * pas. Le fond de l'écran d'attente reste jusqu'à leur arrivée.
 */
async function apart(route: typeof first): Promise<JSX.Element | null> {
  if (route.kind === 'center') {
    const { CenterApp } = await import('./Center');
    return <CenterApp route={route} />;
  }
  if (route.kind === 'page') {
    const { PublicPage } = await import('./PublicPage');
    return <PublicPage id={route.id} code={route.code} />;
  }
  return null;
}
// Fichier absent (réseau coupé) : l'écran « Connexion impossible » ; recharger relit tout, sans l'échec gardé par le navigateur
const lost = () => <SysScreen kind="network" locale={browserLocale()} onRetry={() => location.reload()} />;
const show = (el: JSX.Element) => {
  // L'écran d'attente du HTML laisse sa place dans la même image
  ROOT.replaceChildren();
  render(el, ROOT);
};
if (first.kind === 'center' || first.kind === 'page')
  void apart(first).then(
    (el) => show(el ?? lost()),
    () => show(lost()),
  );
else show(<App />);
