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

/** Un seul canvas WebGL vivant par page : le dernier monté prend la main, l'autre passe au globe CSS. */
let live: { release(): void } | null = null;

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

/**
 * Moteurs retirés, pas encore libérés. Libérer le contexte graphique attend la carte (souvent occupée par la dernière image) :
 * fait après l'affichage, pour que la réponse au geste qui retire l'orbe (envoi d'un message) n'attende pas.
 */
const retired = new Set<Engine>();
const freeRetired = () => {
  for (const e of retired) {
    retired.delete(e);
    e.destroy();
  }
};
const retire = (e: Engine) => {
  // Plus aucune image dessinée d'ici là
  e.manual(true);
  retired.add(e);
  void afterPaint().then(freeRetired);
  // Onglet caché : pas d'affichage à attendre
  setTimeout(freeRetired, 1000);
};

/** three.js et le moteur sont chargés à la demande : rien n'est téléchargé tant qu'aucun orbe ne s'affiche. */
const loadEngine = () => Promise.all([import('three'), import('./engine.js')]);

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
  const stage = document.createElement('span');
  stage.className = 'fd-orb__stage';
  const fallback = document.createElement('span');
  fallback.className = 'fd-orb__fallback';
  const canvas = document.createElement('canvas');
  stage.append(fallback, canvas);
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
  const release = () => {
    io?.disconnect();
    io = null;
    engine?.destroy();
    engine = null;
    stage.classList.remove('gl-ok', 'swap');
    root.dataset.gl = 'off';
    if (live?.release === release) live = null;
  };

  if (!webgl()) root.dataset.gl = 'off';
  else {
    root.dataset.gl = 'loading';
    loadEngine()
      .then((mods) => afterPaint().then(() => mods))
      .then(([THREE, { createEngine }]) => {
        if (dead) return;
        live?.release();
        // Un seul contexte vivant : l'ancien est libéré avant d'ouvrir le suivant
        freeRetired();
        engine = createEngine(THREE, {
          canvas,
          stage,
          state: o.state,
          look: lookOf(o.look),
          dark: o.dark,
          voice: o.voice ?? null,
          listen: o.listen ?? null,
        });
        live = { release };
        root.dataset.gl = 'on';
        // Aucune boucle quand l'orbe sort de l'écran
        if (typeof IntersectionObserver !== 'undefined') {
          io = new IntersectionObserver((es) => engine?.setVisible(es.some((e) => e.isIntersecting)));
          io.observe(root);
        }
      })
      .catch(() => {
        // three.js bloqué ou contexte refusé : le globe CSS reste
        if (!dead) release();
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
      if (engine) retire(engine);
      engine = null;
      release();
      root.remove();
    },
  };
}
