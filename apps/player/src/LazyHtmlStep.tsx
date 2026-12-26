import type { ComponentProps } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { HtmlStep } from './HtmlStep';

/**
 * Poids du lecteur : le rendu des pages HTML (cadre isolé, page vivante, zones cliquables) pèse près d'un quart du code. Il est
 * dans un fichier à part, lu seulement par une démo qui a une page HTML ; une démo d'images ne le télécharge jamais.
 */

type Module = typeof HtmlStep;
let ready: Module | null = null;
let asked: Promise<Module> | null = null;

/** Fichier de ce rendu, relatif à celui-ci : écrit par vite.scripts.ts (`htmlStepFile`), en développement comme au build. */
const FILE = '@@html-step@@';

/**
 * Second essai, à une autre adresse : selon le navigateur, un module dont le chargement a échoué reste en échec pour toute la
 * page, et la même adresse n'est jamais redemandée (Chrome 153, vu en CI le 26/12).
 */
const again = (): Promise<{ HtmlStep: Module }> =>
  import(/* @vite-ignore */ `${new URL(FILE, import.meta.url).href}?essai=2`);

/** Charge le rendu des pages HTML, une seule fois. Un échec réseau est retenté une fois, après une seconde. */
export function loadHtmlStep(): Promise<Module> {
  const keep = (m: { HtmlStep: Module }) => (ready = m.HtmlStep);
  asked ??= import('./HtmlStep')
    .catch(() => new Promise((ok) => setTimeout(ok, 1000)).then(again))
    .then(keep)
    .catch((e: unknown) => {
      asked = null;
      throw e;
    });
  return asked;
}

/** La page est demandée en même temps que le code, pas après lui. */
function preload(url: string) {
  const l = document.createElement('link');
  l.rel = 'preload';
  l.as = 'fetch';
  l.crossOrigin = 'anonymous';
  l.href = url;
  document.head.append(l);
}

export function LazyHtmlStep(props: ComponentProps<Module>) {
  const [Step, setStep] = useState<Module | null>(() => ready);
  const [failed, setFailed] = useState(false);
  const url = props.step.html?.url;
  useEffect(() => {
    if (Step) return;
    let alive = true;
    if (url) preload(url);
    loadHtmlStep().then(
      (m) => alive && setStep(() => m),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'ouverture de l'étape seulement
  }, [Step]);
  if (Step) return <Step {...props} />;
  const vp = props.step.html?.viewport;
  const state = (
    <p class="p-html-state" role={failed ? 'alert' : 'status'}>
      {failed ? props.t.html.error : props.t.html.loading}
    </p>
  );
  // Même place que la page : rien ne bouge quand elle arrive
  return props.sandbox ? (
    <div class="p-html-step">
      <div class="p-html-frame">{state}</div>
    </div>
  ) : (
    <div
      class={`p-stage p-html-frame${props.phone && !props.full ? ' is-tall' : ''}`}
      style={{ '--ratio': String((vp?.w ?? 1280) / (vp?.h ?? 800)), '--tall-h': '9999px' }}
    >
      {state}
    </div>
  );
}
