import type { Engine } from './engine';
import { lookOf, type OrbLookName, type OrbState } from './states';

export interface OrbOptions {
  state: OrbState;
  /** Affichage sur fond clair (ignoré en sombre : l'orbe d'origine). */
  look: OrbLookName;
  dark: boolean;
  /** Diamètre du globe, en px. */
  size: number;
  /** Niveau de la voix, de 0 à 1 (état Parole). Absent : voix simulée de la v4. */
  voice?: (() => number) | null;
  /** Niveau du micro, de 0 à 1 (état Écoute). */
  listen?: (() => number) | null;
}

export interface OrbHandle {
  update(o: Partial<OrbOptions>): void;
  destroy(): void;
  /** Moteur WebGL, s'il tourne (tests : probe, manual, advance). */
  readonly engine: Engine | null;
}

/** Moteur et sa scène (canvas, globe CSS) : ils passent ensemble d'une orbe à l'autre. */
interface Scene {
  engine: Engine;
  stage: HTMLElement;
}
/**
 * Un seul moteur WebGL par page : le créer (contexte, matières) bloque la page, beaucoup sans carte graphique. La dernière orbe
 * montée le reprend. `live` : l'orbe qui l'affiche, qui garde alors un globe CSS ; `parked` : moteur sans orbe, en attente.
 */
let live: { yield(): Scene } | null = null;
let parked: (Scene & { timer: ReturnType<typeof setTimeout> }) | null = null;
/** Sans nouvelle orbe d'ici là, la carte graphique est libérée. */
const PARK_MS = 10_000;

/** Orbe retirée : aucune image dessinée ; rien n'est libéré ici, l'appel peut attendre la carte et retarder l'affichage. */
function park(scene: Scene) {
  scene.engine.manual(true);
  scene.stage.remove();
  const timer = setTimeout(() => {
    parked = null;
    scene.engine.destroy();
  }, PARK_MS);
  parked = { ...scene, timer };
}
/** Moteur déjà là, ou null : en attente, sinon repris à l'orbe qui l'affiche. */
function takeScene(): Scene | null {
  if (!parked) return live?.yield() ?? null;
  const { engine, stage, timer } = parked;
  clearTimeout(timer);
  parked = null;
  return { engine, stage };
}

/**
 * WebGL disponible ? Demandé une seule fois par page : chaque essai crée un contexte graphique, coûteux, et le navigateur
 * n'en garde qu'un petit nombre. Un contexte refusé plus tard laisse le globe CSS (échec de createEngine).
 */
let hasWebgl: boolean | null = null;
function webgl(): boolean {
  if (hasWebgl !== null) return hasWebgl;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    hasWebgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    hasWebgl = false;
  }
  return hasWebgl;
}

/** Après le prochain affichage : le moteur (scène, matières) ne retarde pas la réponse de l'écran au geste. */
const afterPaint = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));

/** three.js et le moteur sont chargés à la demande : rien n'est téléchargé tant qu'aucun orbe ne s'affiche. */
const loadEngine = () => Promise.all([import('three'), import('./engine.js')]);

function newStage() {
  const stage = document.createElement('span');
  stage.className = 'fd-orb__stage';
  const fallback = document.createElement('span');
  fallback.className = 'fd-orb__fallback';
  stage.append(fallback, document.createElement('canvas'));
  return stage;
}

/**
 * Monte l'orbe dans `host` : la scène (canvas WebGL et globe CSS de repli) est centrée sur le globe et
 * déborde pour le halo. Sans WebGL, ou si three.js ne se charge pas, le globe CSS reste, fixe, sans
 * erreur. L'état, l'affichage et le thème se changent sans remonter.
 */
export function mountOrb(host: HTMLElement, opts: OrbOptions): OrbHandle {
  let o = { ...opts };
  const root = document.createElement('span');
  root.className = 'fd-orb';
  root.setAttribute('aria-hidden', 'true');
  let stage = newStage();
  root.append(stage);
  host.append(root);

  const mark = () => {
    root.style.setProperty('--orb-size', `${o.size}px`);
    root.dataset.state = o.state;
    root.dataset.look = o.dark ? 'dark' : lookOf(o.look);
    // Repli sans WebGL : en sombre, pas d'anneau sombre après le liseré (il se fond dans tout fond sombre)
    root.style.setProperty('--orb-fallback-halo', o.dark ? 'transparent' : 'rgba(5, 6, 11, 0.9)');
  };
  mark();

  let engine: Engine | null = null;
  let dead = false;
  let io: IntersectionObserver | null = null;
  /** Sans moteur : globe CSS. Rend le moteur et sa scène, s'il y en avait un. */
  const drop = (): Scene | null => {
    io?.disconnect();
    io = null;
    root.dataset.gl = 'off';
    if (live === self) live = null;
    if (!engine) return null;
    const scene = { engine, stage };
    engine = null;
    return scene;
  };
  const self = {
    yield: () => {
      const scene = drop()!;
      stage = newStage();
      root.replaceChildren(stage);
      return scene;
    },
  };
  const run = (e: Engine) => {
    engine = e;
    live = self;
    root.dataset.gl = 'on';
    // Aucune boucle quand l'orbe sort de l'écran
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => engine?.setVisible(es.some((x) => x.isIntersecting)));
      io.observe(root);
    }
  };
  /** Reprend un moteur : même scène, à la taille et aux réglages de cette orbe. */
  const adopt = (scene: Scene) => {
    const e = scene.engine;
    stage = scene.stage;
    // Globe CSS le temps de la première image à la nouvelle taille, puis fondu, comme pour un moteur neuf
    stage.classList.remove('gl-ok', 'swap');
    root.replaceChildren(stage);
    e.manual(true);
    e.setLook(lookOf(o.look));
    e.setDark(o.dark);
    e.setVoice(o.voice ?? null);
    e.setListen(o.listen ?? null);
    e.setState(o.state);
    e.settle();
    e.setVisible(true);
    e.manual(false);
    run(e);
    const shown = stage;
    requestAnimationFrame(() => requestAnimationFrame(() => engine === e && shown.classList.add('gl-ok')));
  };

  const ready = webgl() ? takeScene() : null;
  if (ready) adopt(ready);
  else if (!webgl()) root.dataset.gl = 'off';
  else {
    root.dataset.gl = 'loading';
    loadEngine()
      .then((mods) => afterPaint().then(() => mods))
      .then(([THREE, { createEngine }]) => {
        if (dead) return;
        // Une autre orbe a pu ouvrir le moteur pendant le chargement
        const other = takeScene();
        if (other) return adopt(other);
        run(
          createEngine(THREE, {
            canvas: stage.querySelector('canvas')!,
            stage,
            state: o.state,
            look: lookOf(o.look),
            dark: o.dark,
            voice: o.voice ?? null,
            listen: o.listen ?? null,
          }),
        );
      })
      .catch(() => {
        // three.js bloqué ou contexte refusé : le globe CSS reste
        if (!dead) drop()?.engine.destroy();
      });
  }

  return {
    get engine() {
      return engine;
    },
    update(p) {
      const prev = o;
      o = { ...o, ...p };
      mark();
      if (!engine) return;
      if (o.state !== prev.state) engine.setState(o.state);
      if (o.look !== prev.look) engine.setLook(lookOf(o.look));
      if (o.dark !== prev.dark) engine.setDark(o.dark);
      if (o.voice !== prev.voice) engine.setVoice(o.voice ?? null);
      if (o.listen !== prev.listen) engine.setListen(o.listen ?? null);
    },
    destroy() {
      dead = true;
      const scene = drop();
      if (scene) park(scene);
      root.remove();
    },
  };
}
