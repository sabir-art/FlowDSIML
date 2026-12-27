/* eslint-disable */
// @ts-nocheck
/**
 * Orbe v4 : moteur de rendu repris de docs/ux/orbe-v4/orbe-v4.html (main 63c97b9d), sans l'interface de
 * démonstration. Le code de la scène, des matériaux, de step() et des états est celui de la v4, tel quel ;
 * seuls changent les branchements : three.js est passé en paramètre (import dynamique par l'appelant), les
 * événements « orbe:* » deviennent des méthodes, les niveaux sonores réels remplacent la voix simulée quand
 * ils sont fournis, et tout ce qui est posé sur la page est retiré par destroy().
 * Fichier exclu de Prettier et d'ESLint pour rester comparable ligne à ligne à la v4.
 */
const STATES = ['stopped', 'connecting', 'listening', 'moving', 'receiving', 'thinking', 'searching', 'speaking', 'paused', 'error'];

export function createEngine(THREE, opts) {
const { canvas, stage } = opts;
const ui = {
  state: opts.state || 'stopped', look: opts.look || 'C', dark: !!opts.dark, voice: opts.voice || null,
  mic: { on: !!opts.listen, sample: opts.listen || (() => 0) },
};
let visible = true;
const ORDER = STATES;

/* ------------------------------------------------------------------ */
/*  Paramètres par état. Chaque paramètre appartient à une famille     */
/*  (corps, points, ligne, lumière, mouvement) qui a son propre ressort */
/*  et son propre retard : le mouvement se transmet d'un élément à     */
/*  l'autre au lieu de fondre d'un bloc.                               */
/* ------------------------------------------------------------------ */
const BASE = {
  spin:.07, rate:1, drift:0, sway:.04, flow:.32, bow:0, gaze:0,
  scale:1, breath:.012, breathRate:.8,
  gather:0, orbit:0, flatten:0, hollow:0, settle:0, vortex:0, scatter:0, pSize:1,
  amp:.2, lWave:1, lPacket:0, lHarm:0, lSine:0, lPulse:0, lHelix:0, lKink:0, len:1, gap:0, tilt:.34, halo:1, thick:1,
  bright:.95, pBright:.9, spec:1, rim:1, glow:.55, hold:0, beat:0, sweep:0, voice:0, listen:0, err:0, connect:0,
  mr:.3, mg:.45, mb:1,
};
const FAMILY = {
  spin:'motion', rate:'motion', drift:'motion', sway:'motion', flow:'motion', bow:'motion', gaze:'motion',
  scale:'body', breath:'body', breathRate:'body',
  gather:'points', orbit:'points', flatten:'points', hollow:'points', settle:'points', vortex:'points', scatter:'points', pSize:'points',
  amp:'line', lWave:'line', lPacket:'line', lHarm:'line', lSine:'line', lPulse:'line', lHelix:'line', lKink:'line', len:'line', gap:'line',
  tilt:'line', halo:'line', thick:'line',
};                                              // tout le reste : 'light'
//            pulsation rad/s, amortissement, retard (s) après le clic
const SPRING = {light:[5.2, 1, 0], body:[7.6, .5, .12], points:[5.6, .62, .18], line:[6.8, .52, .24], motion:[3.6, .85, .12]};
const P = {
  stopped:    {spin:.03, scale:.92, settle:1, amp:.08, lWave:.6, len:.4, tilt:.04, bright:.74, pBright:.66, pSize:.95, breath:.026, breathRate:1.15,
               glow:.3, rim:.75, flow:.14, spec:.75, sway:.025, mr:.42, mg:.5, mb:.8},
  connecting: {spin:.16, vortex:1, connect:1, bow:5.2, amp:.12, lWave:.5, len:.36, tilt:.34, bright:.95, flow:.42, glow:.68, rim:1.05, pBright:1.05,
               mr:.1, mg:.89, mb:1},
  listening:  {spin:.05, listen:1, bow:1, scale:1.03, amp:.24, lWave:.08, lPacket:1, tilt:0, hollow:1, breath:.018, breathRate:1.1,
               bright:1.05, pBright:1, rim:1.3, glow:.78, flow:.5, mr:.12, mg:.82, mb:1},
  moving:     {spin:.3, drift:1, sway:.1, flatten:1, scale:.96, amp:.25, lWave:.25, lHelix:1, tilt:.5, flow:.9, glow:.6, mr:.3, mg:.42, mb:1},
  receiving:  {spin:.08, beat:1, amp:.2, lWave:.1, lPulse:1, tilt:.12, bright:1.05, pBright:1, glow:.68, gather:.14, mr:.5, mg:.3, mb:1},
  thinking:   {spin:.045, orbit:1, amp:.19, lWave:0, lSine:1, tilt:.3, flow:.5, bright:.95, glow:.6, pSize:1.08, mr:.64, mg:.3, mb:1},
  searching:  {spin:.34, sweep:1, gaze:1, amp:.12, lWave:.8, len:.92, tilt:.2, flow:.9, bright:1.05, pBright:.8, glow:.7, rim:1.15,
               mr:1, mg:.2, mb:.75},
  speaking:   {spin:.14, voice:1, scale:1.05, amp:.3, lWave:.25, lHarm:1, tilt:.26, flow:.8, bright:1.25, halo:1.35, spec:1.9, rim:1.3,
               glow:.95, pBright:1.05, mr:1, mg:.32, mb:.6},
  paused:     {rate:.1, hold:1, spin:.04, scale:.955, amp:.05, lWave:.5, gap:1, len:.84, tilt:0, bright:.62, pBright:.45, breath:.014, glow:.32,
               rim:.75, spec:.6, mr:1, mg:.66, mb:.2},
  error:      {err:1, scatter:1, lKink:1, gap:1, spin:.02, scale:.97, amp:.15, lWave:.25, len:.66, tilt:-.08, bright:1, flow:.15, glow:.85,
               rim:1.15, pBright:.85, mr:1, mg:.16, mb:.25},
};
// Entrée dans un état : anticipation (retrait + écrasement), élan, étirement, hochement, roulis, impulsion de rotation,
// onde, déplacement vertical, torsion du nuage de points.
const ENTER = {
  stopped:    {ant:.5, pop:.2,  sq:-.5, nod:.5,  roll:0,   spin:-.4, wave:.35, y:-.5, tw:-.5},
  connecting: {ant:.8, pop:.7,  sq:.5,  nod:-.3, roll:0,   spin:.8,  wave:.7,  y:0,   tw:1.2},
  listening:  {ant:.7, pop:.9,  sq:.6,  nod:.9,  roll:0,   spin:.1,  wave:.65, y:.25, tw:.5},
  moving:     {ant:.9, pop:.6,  sq:.9,  nod:.2,  roll:.8,  spin:1.1, wave:.45, y:.6,  tw:.8},
  receiving:  {ant:1,  pop:1.1, sq:-.9, nod:.4,  roll:0,   spin:.2,  wave:1,   y:-.2, tw:-.4},
  thinking:   {ant:.6, pop:.5,  sq:.3,  nod:-.7, roll:.2,  spin:.3,  wave:.5,  y:.1,  tw:-1.1},
  searching:  {ant:.8, pop:.6,  sq:.4,  nod:-.2, roll:.4,  spin:1.3, wave:.6,  y:0,   tw:1},
  speaking:   {ant:1,  pop:1.2, sq:1,   nod:-.45,roll:0,   spin:.4,  wave:.9,  y:.3,  tw:.6},
  paused:     {ant:.3, pop:.1,  sq:-.6, nod:.3,  roll:0,   spin:-.5, wave:.2,  y:-.5, tw:-.3},
  error:      {ant:1,  pop:.5,  sq:-.8, nod:.25, roll:.3,  spin:-.5, wave:.85, y:-.2, tw:-.7},
};
const KEYS = Object.keys(BASE);
const TARGET = Object.fromEntries(ORDER.map(s => [s, {...BASE, ...P[s]}]));

/* ------------------------------------------------------------------ */
/*  Rendu                                                              */
/* ------------------------------------------------------------------ */
// Pas de MSAA : chaque élément est adouci dans son shader (bord du verre et du disque en analytique, points et ligne
// en gaussiennes).
const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:false, premultipliedAlpha:true, powerPreference:'high-performance'});
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR());
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const CAM_DIST = 6, SPHERE_NDC = .56;                         // rayon apparent du globe (fraction de la demi-largeur)
const halfFov = Math.atan(Math.tan(Math.asin(1 / CAM_DIST)) / SPHERE_NDC);
const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(halfFov * 2), 1, .1, 20);
camera.position.set(0, 0, CAM_DIST);

const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reducedMQ.matches;
const onReduced = (e) => (reduced = e.matches);
reducedMQ.addEventListener?.('change', onReduced);

const f = (v) => ({value:v});
const U = {
  uTime:f(0), uTheme:f(0), uDpr:f(DPR()), uRes:f(new THREE.Vector2(1, 1)), uScale:f(1),
  uCenter:f(new THREE.Vector2()), uRadius:f(SPHERE_NDC), uOuter:f(1.62), uSquash:f(new THREE.Vector2(1, 1)), uWob:f(new THREE.Vector4()), uDeform:f(0),
  uFlash:f(0), uEnergy:f(.16), uGain:f(1),
  uInk:f(0), uMood:f(new THREE.Vector3(.3, .45, 1)),
  uMoodPrev:f(new THREE.Vector3(.3, .45, 1)), uMoodNew:f(new THREE.Vector3(.3, .45, 1)), uWipe:f(1),
  uRot:f(new THREE.Matrix3()), uMotion:f(1), uVel:f(new THREE.Vector2()),
  uBreath:f(0), uGather:f(0), uOrbit:f(0), uOrbitPh:f(0), uFlatten:f(0), uHollow:f(0), uDrift:f(0), uPLag:f(0), uTwist:f(0),
  uSettle:f(0), uVortex:f(0), uVortexPh:f(0), uScatter:f(0),
  uPBright:f(1), uPSize:f(1),
  uBeat:f(new THREE.Vector4(1, 0, 1, 0)), uKick:f(0), uKickPh:f(1),
  uRingPh:f(new THREE.Vector3(1, 1, 1)), uRingAmp:f(new THREE.Vector3()), uRingDir:f(new THREE.Vector3(1, 1, 1)),
  uSweep:f(0), uSweepAng:f(0), uSearchPos:f(0), uConnect:f(0), uConnectOn:f(0), uArcAng:f(0), uConnectPos:f(0),
  uVoice:f(0), uVoiceF:f(0), uListen:f(0), uListenF:f(0), uErr:f(0), uErrPulse:f(0),
  uFlow:f(0), uAmp:f(.2), uBright:f(1), uHalo:f(1), uThick:f(1), uLWave:f(1), uLPacket:f(0), uLHarm:f(0), uLSine:f(0), uLPulse:f(0),
  uLHelix:f(0), uLKink:f(0), uLen:f(1), uGap:f(0), uTilt:f(.34), uLinePluck:f(0),
  uSpec:f(1), uRim:f(1), uGlow:f(.5), uRpx:f(100), uSlosh:f(0), uPtr:f(new THREE.Vector2()), uHover:f(0),
};

const GLSL_COMMON = /* glsl */`
  const vec3 CYAN   = vec3(0.10, 0.89, 1.00);
  const vec3 BLUE   = vec3(0.17, 0.38, 1.00);
  const vec3 VIOLET = vec3(0.50, 0.22, 1.00);
  const vec3 PINK   = vec3(1.00, 0.17, 0.62);
  const vec3 AMBER  = vec3(1.00, 0.66, 0.16);
  const vec3 RED    = vec3(1.00, 0.16, 0.25);
  const vec3 PRUNE  = vec3(0.64, 0.10, 0.36);
  const float PI = 3.14159265, TAU = 6.2831853;
  // Ligne de marque : cyan -> violet -> rose -> ambre
  vec3 neon(float x){
    vec3 c = mix(CYAN, VIOLET, smoothstep(0.08, 0.42, x));
    c = mix(c, PINK, smoothstep(0.40, 0.70, x));
    return mix(c, AMBER, smoothstep(0.74, 0.97, x));
  }
  // Palette cyclique pour l'iridescence du verre (cyan, bleu, violet, rose)
  vec3 irid(float h){
    h = fract(h) * 4.0; float f = smoothstep(0.0, 1.0, fract(h));
    if (h < 1.0) return mix(CYAN, BLUE, f);
    if (h < 2.0) return mix(BLUE, VIOLET, f);
    if (h < 3.0) return mix(VIOLET, PINK, f);
    return mix(PINK, CYAN, f);
  }
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float wrapPi(float a){ return mod(a + PI, TAU) - PI; }
  // gaussiennes sans pow() : nettement moins cher en rendu logiciel
  float g2(float x){ return exp(-x * x); }
  float g4(float x){ x *= x; return exp(-x * x); }
  float max3(vec3 c){ return max(c.r, max(c.g, c.b)); }
  // Membrane : la silhouette ondule de quelques pour cent avec la voix (2 et 3 lobes qui glissent), jamais plus.
  // dir : direction unitaire dans le plan de l'écran ; w : amplitudes et phases précalculées (aucune trigonométrie par pixel).
  float wobble(vec2 dir, vec4 w){
    float c = dir.x, s = dir.y;
    return 2.0 * s * c * w.x + (c * c - s * s) * w.y + (3.0 * s - 4.0 * s * s * s) * w.z - (4.0 * c * c * c - 3.0 * c) * w.w;
  }
  // Lumière -> encre : sur un verre clair, une lumière additive devient une teinte saturée posée en transparence.
  vec4 toInk(vec3 e, float k){
    float m = max3(e); vec3 h = e / max(m, 1e-4);
    h *= mix(vec3(0.82), h, 0.55);
    float a = clamp(m * k, 0.0, 1.0);
    return vec4(h * a, a);
  }
`;

// Prémultiplié « un / un-moins-alpha » : avec alpha = 0 c'est un additif pur (lumière sur fond sombre),
// avec alpha > 0 c'est une encre posée (affichage Nacre). Un seul réglage sert donc aux deux rendus.
function lightBlend(mat){
  mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendEquationAlpha = THREE.AddEquation;
  mat.blendSrcAlpha = THREE.OneFactor; mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return mat;
}

/* ---------- 1. Fond : sombre (inchangé), ou Médaillon / Aura / Nacre sur fond clair ---------- */
// Une variante de shader est compilée par affichage (#define LOOK) : en rendu logiciel, les branches « if (uniform) »
// sont toutes exécutées ; avec des variantes, chaque affichage ne paie que son propre calcul.
const LOOK_ID = {dark:0, B:1, C:2, D:3};
const allMaterials = [];
const keep = (m) => { allMaterials.push(m); return m; };
const makeBackdrop = (look) => keep(new THREE.ShaderMaterial({
  defines:{LOOK:look}, uniforms:U, transparent:true, depthTest:false, depthWrite:false, premultipliedAlpha:true,   // la sortie est déjà prémultipliée
  vertexShader:/* glsl */`
    varying vec2 vNdc;
    void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader:/* glsl */`
    ${GLSL_COMMON}
    uniform vec2 uCenter, uRes, uSquash; uniform vec3 uMood; uniform vec4 uWob;
    uniform float uRadius, uOuter, uTheme, uGlow, uErr, uErrPulse, uVoice, uListen, uTime, uConnect, uKick, uKickPh,
                  uDeform, uFlash, uEnergy;
    varying vec2 vNdc;
    void main(){
      vec2 q = (vNdc - uCenter); q.x *= uRes.x / uRes.y;
      // suit l'écrasement / étirement et la membrane du verre (seulement quand il y en a)
      if (uDeform > 0.5) q /= uSquash * (1.0 + wobble(q / max(length(q), 1e-5), uWob));
      float len = length(q);
      float d = len / uRadius;                           // 1.0 = bord du globe
      if (d > uOuter + 0.02) discard;
      float dither = (hash(vec3(gl_FragCoord.xy, 1.7)) - 0.5) / 255.0;

      // halo d'état, juste autour du verre ; onde de transition qui quitte le bord.
      // uFlash (éclat de transition) et uEnergy (énergie de l'état) sont calculés une fois par image, pas par pixel.
      float kr = uKick * (1.0 - uKickPh), flash = uFlash, energy = uEnergy;
      float ang = 0.0, wave = 0.0;
      vec3 tint = vec3(0.0); float ring = 0.0;
      if (d > 0.66 && d < (kr > 0.002 ? 1.6 : 1.4)) {    // le halo n'existe qu'autour du bord : inutile de le calculer ailleurs
        ang = atan(q.y, q.x);
        if (kr > 0.002) wave = kr * g2((d - 1.02 - 0.4 * uKickPh) / 0.07) * smoothstep(0.55, 0.8, uKickPh + 0.4);
        tint = mix(CYAN, PINK, 0.5 + 0.5 * sin(ang + 2.2 + uTime * 0.05));
        tint = mix(mix(tint, VIOLET, 0.35), uMood, 0.45);
        tint = mix(tint, RED, uErr);
        ring = g2((d - 1.03) / 0.13) * energy + wave * 0.5;
      }
      float inner = d < 1.0 ? (1.0 - d * d * (3.0 - 2.0 * d)) * 0.04 : 0.0;
      vec3 dark = mix(vec3(0.012, 0.014, 0.03), vec3(0.008, 0.009, 0.02), uTheme);
      vec3 body = dark + tint * ring * uGlow + vec3(0.03, 0.05, 0.12) * inner;
      vec4 o = vec4(0.0);
      // (utilisés seulement par les affichages sur fond clair)
      float px = 2.0 / (uRes.y * uRadius), along = 0.5;  // un pixel, en unités de rayon
      #if LOOK != 0
        vec2 dir = q / max(len, 1e-5);
        along = 0.5 + 0.5 * dot(dir, vec2(0.91, 0.41));  // 0 en bas à gauche, 1 en haut à droite : sens de la ligne néon
      #endif

      #if LOOK == 0
      {
        // Thème sombre : le corps sombre s'arrête au bord du verre (bord adouci d'un pixel) ; seule la lueur colorée
        // déborde, en lumière ajoutée (alpha nul) avec un long fondu. Aucune encre sombre posée sur la page : l'orbe se
        // fond dans n'importe quel fond sombre (retour du propriétaire, 08/12).
        float disc = 1.0 - smoothstep(1.0 - px, 1.0 + 2.0 * px, d);
        float s = 1.0 - smoothstep(0.99, uOuter, d);
        float fade = clamp(s * s * (3.0 - 2.0 * s) + dither, 0.0, 1.0);
        vec3 glow = tint * ring * uGlow * fade * (1.0 - disc);
        o = vec4(body * disc + glow, disc);
      }
      #endif
      #if LOOK == 1
      {
        // B. Médaillon : laque noire à bord net, liseré néon, ombre portée
        float RB = 1.1;
        float disc = 1.0 - smoothstep(RB - px, RB + px, d);
        vec3 col = body;
        float bez = smoothstep(1.0, 1.015, d);
        float lq = 0.5 + 0.5 * dot(dir, vec2(-0.6, 0.8));
        col += bez * vec3(0.05, 0.055, 0.09) * lq * lq;          // brillant de laque
        vec3 hl = mix(mix(neon(along * 0.96 + 0.02), uMood, 0.18), RED, uErr);
        // le liseré s'épaissit et s'éclaire avec l'état : il porte la voix, l'écoute et l'onde de transition
        float hw = 1.5 + 2.2 * (uVoice + 0.7 * uListen) + 2.6 * flash + 1.0 * uErr * uErrPulse;
        float hair = g2((d - (RB - (0.9 + hw) * px)) / (hw * px));
        col = mix(col, hl * (0.95 + 0.6 * energy + 0.5 * flash), hair);
        vec2 qs = q - vec2(0.0, -0.2 * uRadius);
        float ds = length(qs * vec2(1.0, 1.1)) / uRadius;
        float sh = 1.0 - smoothstep(0.7, 1.52, ds); sh = sh * sh * 0.5;
        float amb = (1.0 - smoothstep(RB, RB + 0.2, d)); amb = amb * amb * 0.3;
        float sa = clamp(max(sh, amb) + dither, 0.0, 1.0) * (1.0 - disc);
        // lueur colorée posée sur la page autour de la laque (voix, écoute, erreur, transition)
        float gl = (1.0 - smoothstep(RB, RB + 0.34, d)); gl *= gl;
        float ga = clamp(gl * (0.9 * uVoice + 0.55 * uListen + 0.5 * uErr * uErrPulse + 0.8 * flash + 0.25 * uConnect), 0.0, 0.8) * (1.0 - disc);
        vec3 sc = vec3(0.06, 0.05, 0.16) * sa * (1.0 - ga) + hl * ga;
        o = vec4(col * disc + sc, disc + sa + ga - sa * ga);
      }
      #endif
      #if LOOK == 2
      {
        // C. Aura : globe sombre, halo coloré lumineux, aucun noir autour
        float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, d);
        vec3 col = vec3(0.014, 0.014, 0.045) + tint * ring * uGlow + vec3(0.03, 0.05, 0.12) * inner;
        vec3 ac = neon(along * 0.94 + 0.03 + 0.04 * sin(uTime * 0.17));
        ac = mix(mix(ac, uMood, 0.22), RED, uErr);
        float lobes = 1.0 + 0.2 * sin(ang * 2.0 + uTime * 0.21) + 0.12 * sin(ang * 3.0 - uTime * 0.16 + 1.0);
        float e2 = clamp(uGlow + 0.5 * uVoice + 0.35 * uListen + 0.3 * uErr * uErrPulse + 0.3 * uConnect + 0.6 * flash, 0.0, 1.6);
        float w = 0.11 * lobes * (0.75 + 0.55 * e2);
        float x = max(d - 1.0, 0.0);
        float au = (0.72 + 0.2 * e2) * exp(-x / w) + 0.2 * exp(-x / (w * 2.6)) + wave * 0.55;
        au = clamp(au, 0.0, 1.0) * (1.0 - smoothstep(uOuter * 0.72, uOuter, d));
        au = clamp(au + dither * 2.0, 0.0, 1.0) * (1.0 - disc);
        o = vec4(col * disc + ac * au, disc + au);
      }
      #endif
      #if LOOK == 3
      {
        // D. Nacre : verre clair, corps nacré, ombre portée colorée
        float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, d);
        float r2 = clamp(d, 0.0, 1.0); r2 *= r2;
        vec3 wash = mix(neon(along * 0.9 + 0.05), uMood, 0.3);
        wash = mix(wash, RED, uErr);
        vec3 pearl = mix(vec3(0.985, 0.985, 1.0), mix(vec3(0.82, 0.84, 0.99), wash, 0.22 + 0.2 * uVoice + 0.12 * uListen), r2);
        pearl *= 1.0 - 0.1 * r2 * smoothstep(-0.3, 1.0, -q.y / uRadius);
        pearl += vec3(0.03) * (1.0 - r2) * energy;
        // l'onde de transition traverse la nacre comme une teinte qui passe
        if (kr > 0.002) pearl = mix(pearl, mix(pearl, wash, 0.55), kr * g2((d - uKickPh * 1.15) / 0.2));
        float bodyA = mix(0.62, 0.95, r2);
        vec2 qs = q - vec2(0.0, -0.3 * uRadius);
        float ds = length(qs * vec2(1.0, 1.14)) / uRadius;
        float sh = 1.0 - smoothstep(0.5, 1.46, ds); sh = sh * sh * (0.62 + 0.4 * energy);
        float amb = 1.0 - smoothstep(1.0, 1.12, d); amb = amb * amb * 0.3;
        vec3 shCol = mix(wash * 0.9, vec3(0.3, 0.22, 0.7), 0.25);
        float sa = clamp(max(sh, amb) + dither * 2.0, 0.0, 1.0) * (1.0 - disc);
        vec3 sc = mix(shCol, vec3(0.2, 0.16, 0.5), smoothstep(-0.06, 0.06, amb - sh)) * sa;
        // lueur colorée (jamais sombre) posée autour du verre : voix, écoute, erreur, onde de transition
        float gl = 1.0 - smoothstep(1.0, 1.36, d); gl *= gl;
        float ga = clamp(gl * (0.8 * uVoice + 0.5 * uListen + 0.35 * uErr * uErrPulse + 0.6 * flash + 0.2 * uConnect) + wave * 0.45, 0.0, 0.75) * (1.0 - disc);
        vec3 gc = mix(wash, vec3(1.0), 0.12);
        sc = sc * (1.0 - ga) + gc * ga; sa = sa + ga - sa * ga;
        o = vec4(pearl * bodyA * disc + sc, bodyA * disc + sa);
      }
      #endif
      float safe = 1.0 - smoothstep(0.9, 0.995, max(abs(vNdc.x), abs(vNdc.y)));
      gl_FragColor = (o + vec4(dither) * step(0.002, o.a)) * safe;
    }`,
}));
const backdropMats = {0:makeBackdrop(0)};
const backdrop = new THREE.Mesh(new THREE.BufferGeometry(), backdropMats[0]);
backdrop.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
backdrop.frustumCulled = false; backdrop.renderOrder = 0;
scene.add(backdrop);

/* ---------- 2. Assemblage : « rig » (position, écrasement / étirement) > « orb » (rotation) > verre ---------- */
const rig = new THREE.Group();
const orb = new THREE.Group();
scene.add(rig); rig.add(orb);

const glassVS = /* glsl */`
  ${GLSL_COMMON}
  uniform float uTime, uSlosh; uniform vec4 uWob;
  varying vec3 vN, vV, vObjN, vObjH, vWorldN;
  varying vec2 vNoise;
  void main(){
    vObjN = normalize(position);
    // les reflets ont un peu d'inertie : ils glissent légèrement dans le verre quand la rotation change
    float cs = cos(uSlosh), sn = sin(uSlosh);
    vObjH = vec3(cs * vObjN.x + sn * vObjN.z, vObjN.y, -sn * vObjN.x + cs * vObjN.z);
    vWorldN = normalize(mat3(modelMatrix) * normal);
    float t = uTime;
    vNoise = vec2(vnoise(vObjN * 1.7 + vec3(0.0, t * 0.05, t * 0.035)),
                  vnoise(vObjN * 2.6 - vec3(t * 0.04, 0.0, t * 0.03) + 7.0));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // membrane : la silhouette ondule dans le plan de l'écran (même formule que le fond, donc aucun décalage)
    vec2 c = modelViewMatrix[3].xy, dd = mv.xy - c;
    mv.xy = c + dd * (1.0 + wobble(dd / max(length(dd), 1e-5), uWob));
    vN = normalize(normalMatrix * normal); vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const glassFS = (back) => /* glsl */`
  ${GLSL_COMMON}
  uniform float uTime, uSpec, uRim, uGain, uErr, uErrPulse, uConnectOn, uArcAng, uKick, uWipe,
                uSweep, uSweepAng, uHover, uInk, uRpx;
  uniform vec2 uPtr; uniform vec3 uMoodPrev, uMoodNew;
  varying vec3 vN, vV, vObjN, vObjH, vWorldN;
  varying vec2 vNoise;
  float glint(vec3 o, vec3 L, float size){
    float a = acos(clamp(dot(o, normalize(L)), -1.0, 1.0));
    return g2(a / size);
  }
  // reflet courbe : arc d'un petit cercle à la surface (fenêtre reflétée sur une bulle)
  float streak(vec3 o, vec3 A, vec3 B, float rad, float w, float span){
    A = normalize(A);
    float c = dot(o, A);
    float band = g2((acos(clamp(c, -1.0, 1.0)) - rad) / w);
    vec3 pr = o - A * c;
    vec3 b = normalize(B - A * dot(B, A)), b2 = cross(A, b);
    float phi = atan(dot(pr, b2), dot(pr, b));
    return band * smoothstep(span, span * 0.2, abs(phi));
  }
  void main(){
    vec3 n = normalize(vN), v = normalize(vV), o = normalize(vObjH), ob = normalize(vObjN);
    float facing = abs(dot(n, v));
    float edge = 1.0 - facing;
    float radial = sqrt(max(1.0 - facing * facing, 0.0));       // 0 au centre du disque, 1 sur la silhouette
    // anticrénelage analytique de la silhouette : distance au bord, en pixels
    float aa = clamp((1.0 - radial) * uRpx, 0.0, 1.0);
    float n1 = vNoise.x, n2 = vNoise.y;
    // Changement d'état : la teinte du nouvel état gagne le verre du centre vers le bord, derrière un front lumineux
    vec3 mood = uMoodNew; float frontBand = 0.0;
    if (uWipe < 0.999) {
      float wf = uWipe * 1.5 - 0.25;
      mood = mix(uMoodPrev, uMoodNew, smoothstep(-0.2, 0.2, wf - radial));
      frontBand = uKick * (1.0 - uWipe) * g2((radial - wf) / 0.1);
    }
    vec3 film = irid(n1 * 0.9 + ob.y * 0.22 + ob.x * 0.1);
    film = mix(film, mood, 0.16);
    float patchy = smoothstep(0.28, 0.85, n2);
    // uGain (état, battements, éclat de transition) est calculé une fois par image, pas par pixel
    float gain = uGain + uRim * 0.54 * frontBand;
    vec3 C = vec3(0.0), S = vec3(0.0);        // C : lumière colorée, S : reflets blancs
    ${back ? `
      float fres = pow(edge, 1.6);
      C = film * (0.10 + 0.5 * fres) * (0.25 + 0.95 * patchy) * gain * 0.55;
      C += vec3(0.012, 0.022, 0.06) * (0.5 + 0.8 * fres) * (1.0 - uInk);
    ` : `
      float fres = pow(edge, 2.3);
      C = film * fres * (0.45 + 1.05 * patchy) * gain;
      // liseré net du bord (verre épais), teinté par l'état
      vec3 rimCol = mix(mix(film, vec3(0.80, 0.97, 1.0), 0.55 * (1.0 - uInk)), mood, 0.24);
      float e3 = edge * edge * edge;
      C += rimCol * e3 * e3 * e3 * 1.1 * gain;
      // front de transition : un anneau de lumière traverse la face du verre
      C += mix(mood, vec3(0.85, 0.95, 1.0), 0.35) * frontBand * (0.07 + 0.5 * fres);
      // reflets courbes fixés dans le verre : ils tournent avec l'orbe
      // deux jeux de reflets, aux antipodes : on n'évalue que celui de l'hémisphère où se trouve le pixel
      vec3 A1 = vec3(0.18, -0.16, 1.0);
      float hs = dot(o, A1) > 0.0 ? 1.0 : -1.0;
      float sMain = streak(o, A1 * hs, vec3(-hs, 1.0, 0.0), 1.2, 0.045, 0.75);
      float sSoft = streak(o, A1 * hs, vec3(hs, -1.0, 0.0), 1.22, 0.035, 0.55);
      float gl = glint(o, dot(o, vec3(-0.55, 0.55, 0.63)) > 0.0 ? vec3(-0.55, 0.55, 0.63) : vec3(0.55, -0.5, -0.67), 0.07);
      float sEdge = smoothstep(0.2, 0.85, edge);
      S = mix(vec3(0.9, 0.98, 1.0), CYAN, 0.35 * (1.0 - uInk)) * (sMain * 1.1 + gl * 0.7) * uSpec * (0.08 + 0.92 * sEdge);
      C += mix(PINK, VIOLET, 0.3) * sSoft * 0.3 * uSpec * sEdge;
      // survol : un reflet doux suit le pointeur (parallaxe)
      if (uHover > 0.002) {
        vec2 gp = n.xy - (vec2(-0.36, 0.4) + uPtr * 0.3);
        S += vec3(0.85, 0.95, 1.0) * exp(-dot(gp, gp) / 0.022) * uHover * 0.34;
      }
      // second liseré intérieur, comme l'épaisseur du verre
      C += mix(CYAN, film, 0.5) * g2((edge - 0.83) / 0.05) * 0.16 * gain;
      // Recherche : un méridien lumineux parcourt la coque, avec une traîne
      if (uSweep > 0.002) {
        float sd = mod(atan(vWorldN.z, vWorldN.x) - uSweepAng + PI * 0.5, PI) - PI * 0.5;
        float beam = sd > 0.0 ? exp(-sd * sd / 0.012) : exp(sd / 0.85) * 0.75;
        C += mix(mix(CYAN, VIOLET, 0.3), mood, 0.35) * beam * uSweep * (0.3 + 0.95 * fres);
      }
      // Connexion : deux arcs longent le bord en sens opposés et se rejoignent
      if (uConnectOn > 0.002) {
        float th = atan(n.x, n.y);
        float a1 = wrapPi(th - uArcAng), a2 = wrapPi(th + uArcAng);
        float arcs = exp(-a1 * a1 / 0.16) + exp(-a2 * a2 / 0.16);
        C += mix(CYAN, vec3(0.85, 0.98, 1.0), 0.35) * arcs * pow(edge, 2.6) * uConnectOn * 1.5;
      }
    `}
    C /= 1.0 + 0.32 * max3(C);                 // compression douce : le bord reste coloré, jamais brûlé
    // Erreur : la coque vire au rouge (pulsation lente)
    if (uErr > 0.002) {
      float lum = dot(C + S * 0.6, vec3(0.3, 0.5, 0.2));
      C = mix(C, mix(PRUNE, RED, 0.6) * (lum * 1.6 + 0.02), uErr * 0.85);
      S *= 1.0 - 0.6 * uErr;
      C += RED * edge * edge * edge * uErr * (0.25 + 0.35 * uErrPulse);
    }
    #if INK == 1
      vec4 ic = toInk(C, ${back ? '0.95' : '1.25'});
      float aS = clamp(max3(S) * 0.9, 0.0, 1.0);
      gl_FragColor = vec4(ic.rgb * (1.0 - aS) + vec3(aS), ic.a + aS - ic.a * aS) * aa;
    #else
      gl_FragColor = vec4((C + S) * aa, 0.0);
    #endif
  }`;

const sphereGeo = new THREE.SphereGeometry(1, 80, 56);
// Deux variantes par matériau : lumière (INK 0 : sombre, Médaillon, Aura) et encre (INK 1 : Nacre).
const makeGlass = (back, ink) => keep(lightBlend(new THREE.ShaderMaterial({
  defines:{INK:ink}, uniforms:U, transparent:true, depthTest:false, depthWrite:false, side:back ? THREE.BackSide : THREE.FrontSide,
  vertexShader:glassVS, fragmentShader:glassFS(back)})));
const inkMats = {0:{}, 1:{}};                 // remplis plus bas, la variante encre seulement si elle sert
inkMats[0].back = makeGlass(true, 0); inkMats[0].front = makeGlass(false, 0);
const glassBack = new THREE.Mesh(sphereGeo, inkMats[0].back);
glassBack.renderOrder = 1;
const glassFront = new THREE.Mesh(sphereGeo, inkMats[0].front);
glassFront.renderOrder = 4;
orb.add(glassBack, glassFront);

/* ---------- 3. Nuage de points ---------- */
const N_SHELL = 460, N_VOL = 300, N = N_SHELL + N_VOL;
const pos = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N), tone = new Float32Array(N);
let rs = 1234567; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;   // pseudo-aléatoire stable
const GOLD = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < N; i++) {
  let x, y, z, r;
  if (i < N_SHELL) {
    y = 1 - (i + .5) / N_SHELL * 2; const rr = Math.sqrt(1 - y * y), a = GOLD * i;
    r = .86 + rnd() * .07; x = Math.cos(a) * rr * r; z = Math.sin(a) * rr * r; y *= r;
    size[i] = .75 + rnd() * .6;
  } else {
    r = Math.cbrt(rnd()) * .78; const ph = Math.acos(2 * rnd() - 1), th = rnd() * Math.PI * 2;
    x = r * Math.sin(ph) * Math.cos(th); y = r * Math.cos(ph); z = r * Math.sin(ph) * Math.sin(th);
    size[i] = .55 + rnd() * .55;
  }
  if (rnd() < .06) size[i] *= 1.7;        // quelques étincelles plus grosses
  pos.set([x, y, z], i * 3); seed[i] = rnd(); tone[i] = rnd();
}
const ptsGeo = new THREE.BufferGeometry();
ptsGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
ptsGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
ptsGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
ptsGeo.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
// Les points sont calculés dans le repère du « rig » (uRot = rotation de l'orbe) : chaque comportement collectif
// (dépôt, spirale, orbites, traîne, ondes) se compose ensuite simplement.
const makePoints = (ink) => keep(lightBlend(new THREE.ShaderMaterial({
  defines:{INK:ink}, uniforms:U, transparent:true, depthTest:false, depthWrite:false,
  vertexShader:/* glsl */`
    ${GLSL_COMMON}
    attribute float aSeed, aSize, aTone;
    uniform mat3 uRot;
    uniform float uTime, uBreath, uGather, uConnect, uKick, uKickPh, uOrbit, uOrbitPh, uFlatten, uHollow, uPLag, uTwist, uSettle,
                  uVortex, uVortexPh, uScatter, uSweep, uSweepAng, uVoice, uVoiceF, uListen, uListenF, uErr, uErrPulse, uDrift,
                  uPBright, uPSize, uDpr, uScale, uInk, uMotion;
    uniform vec2 uVel; uniform vec3 uRingPh, uRingAmp, uRingDir; uniform vec4 uBeat;
    varying vec3 vColor; varying float vAlpha;
    float shock(float rr, float ph, float amp){ return g2((rr - ph * 1.3) / 0.1) * (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.06, ph) * amp; }
    void main(){
      vec3 p = position;
      float r = length(p); vec3 n = p / max(r, 1e-4);
      float t = uTime;
      float h3 = fract(aSeed * 7.13 + aTone * 3.71);
      float az = atan(n.z, n.x);
      float fade = 1.0, lift = 0.0;

      // Réflexion : gyroscope. Cinq orbites inclinées (trois grandes, deux petites) qui précessent ; un paquet de lumière les parcourt.
      if (uOrbit > 0.002) {
        float k = floor(aTone * 5.0);
        float small = step(3.0, k);
        float dir = mod(k, 2.0) * 2.0 - 1.0;
        float oa = aSeed * TAU * 3.0 + uOrbitPh * dir * (1.0 + 0.22 * k);
        float inc = 0.5 + k * 1.13 + 0.22 * sin(uOrbitPh * 0.21 + k * 1.7);
        float nd = k * 2.4 + uOrbitPh * 0.16 * dir;
        vec3 e1 = vec3(cos(nd), 0.0, sin(nd));
        vec3 e2 = vec3(-sin(nd) * cos(inc), sin(inc), cos(nd) * cos(inc));
        float rO = mix(0.88, 0.46 + 0.14 * (k - 3.0), small) + (h3 - 0.5) * 0.03;
        float w = smoothstep(0.0, 1.0, uOrbit * 1.35 - aSeed * 0.35);        // arrivée échelonnée
        p = mix(p, rO * (cos(oa) * e1 + sin(oa) * e2), w);
        float hd = wrapPi(oa - uOrbitPh * dir * 2.3 - k * 1.3);
        lift += w * (exp(-hd * hd / 0.35) * 1.5 - 0.2);
      }
      // Arrêt : comme dans une boule à neige au repos, la plupart des points se déposent au fond en une nappe qui ondule à peine.
      if (uSettle > 0.002) {
        float w = smoothstep(0.0, 1.0, uSettle * 1.4 - h3 * 0.4) * step(0.22, aTone);
        vec2 hx = p.xz * 0.8;
        float yb = -sqrt(max(0.7396 - dot(hx, hx), 0.0));
        float top = -0.42 + 0.028 * sin(hx.x * 4.0 + t * 0.55) + 0.022 * sin(hx.y * 3.3 - t * 0.41 + 1.0);
        p = mix(p, vec3(hx.x, mix(yb, max(top, yb), sqrt(aSeed)), hx.y), w);
      }
      // Mouvement : le nuage s'aplatit en disque autour de l'axe, la rotation devient lisible
      p.y *= 1.0 - uFlatten * (0.42 + 0.3 * aSeed);
      // Écoute : le cœur se dégage, les points s'ouvrent vers la coque
      float r0 = max(length(p), 1e-3);
      p *= mix(1.0, max(r0, 0.66 + 0.24 * aSeed) / r0, uHollow);
      // Connexion : aspiration en spirale. Deux bras tournent et tombent vers le cœur, puis renaissent au bord.
      if (uVortex > 0.002) {
        float fl = fract(az / TAU * 2.0 + (aSeed - 0.5) * 0.22 + uVortexPh);
        float rv = 0.06 + 0.84 * (1.0 - pow(fl, 1.6));
        float sw = 4.2 * fl * fl, ca = cos(sw), sa = sin(sw);
        vec3 d0 = normalize(vec3(n.x, n.y * 0.22, n.z));
        vec3 vp = rv * vec3(ca * d0.x - sa * d0.z, d0.y, sa * d0.x + ca * d0.z);
        float w = smoothstep(0.0, 1.0, uVortex * 1.3 - h3 * 0.3);
        p = mix(p, vp, w);
        fade = mix(1.0, smoothstep(0.0, 0.1, fl) * (1.0 - smoothstep(0.86, 1.0, fl)), w);
        lift += w * fl * fl * 0.9;
      }
      // Erreur : le nuage perd sa cohésion. Les points sont chassés vers la coque, s'affaissent un peu et tremblent lentement.
      if (uScatter > 0.002) {
        float r1 = max(length(p), 1e-3);
        vec3 q = p * (mix(r1, 0.76 + 0.16 * aSeed, 0.85) / r1);
        q.y -= 0.05;
        q += 0.011 * uMotion * vec3(sin(t * 6.3 + aSeed * 31.0), sin(t * 5.1 + aTone * 27.0), sin(t * 5.7 + h3 * 23.0));
        p = mix(p, q, uScatter);
      }
      // respiration ; Connexion et Réception : resserrement vers le cœur
      p *= (1.0 + uBreath) * (1.0 - uGather * (0.55 + 0.45 * aSeed));
      // vie propre de chaque point (toujours présente), dérive plus ample en Mouvement
      p += (0.011 + uDrift * 0.04) * vec3(sin(t * 0.55 + aSeed * 12.0), sin(t * 0.47 + aTone * 7.0 + 1.0), sin(t * 0.51 + h3 * 9.0 + 2.0));

      // ---- repère du rig : rotation de l'orbe, puis effets dans l'espace de l'écran ----
      vec3 rel = uRot * p;
      float rr = length(rel);
      // changement d'état : le nuage se tord autour de la verticale (le cœur tourne plus que le bord) et suit la coque avec retard
      float tw = uTwist * (1.15 - rr) * (0.5 + aSeed);
      float ct = cos(tw), st = sin(tw);
      rel.xz = vec2(ct * rel.x - st * rel.z, st * rel.x + ct * rel.z);
      rel *= 1.0 + uPLag * (0.35 + 1.1 * aSeed);
      // Mouvement : traîne de comète, les points les plus légers restent en arrière du déplacement
      rel.xy -= uVel * (0.2 + 0.8 * aSeed);
      // Recherche : le faisceau entraîne les points sur son passage, front net et traîne lumineuse
      float sw = 0.0;
      if (uSweep > 0.002) {
        float sd = mod(atan(rel.z, rel.x) - uSweepAng + PI * 0.5, PI) - PI * 0.5;
        sw = (sd > 0.0 ? exp(-sd * sd / 0.03) : exp(sd / 0.9) * 0.8) * uSweep;
        float da = uSweep * 0.2 * exp(-sd * sd / 0.14) * uMotion, cd = cos(da), sn2 = sin(da);
        rel.xz = vec2(cd * rel.x - sn2 * rel.z, sn2 * rel.x + cd * rel.z);
        rel *= 1.0 + 0.045 * sw * uMotion;
      }
      // ondes sphériques : transition (une) et Réception (battement double)
      rr = length(rel);
      float wave = g2((rr - uKickPh * 1.3) / 0.13) * (1.0 - uKickPh) * smoothstep(0.0, 0.08, uKickPh) * uKick * 0.8;
      wave += shock(rr, uBeat.x, uBeat.y) + shock(rr, uBeat.z, uBeat.w);
      rel += normalize(rel + 1e-5) * wave * 0.12 * uMotion;
      // Parole / Écoute : anneaux lancés à chaque syllabe, vus de face. Ils s'éloignent du centre en Parole, convergent en Écoute.
      float rho = length(rel.xy), ring = 0.0, push = 0.0;
      for (int i = 0; i < 3; i++) {
        float ph = uRingPh[i], dr = uRingDir[i];
        float at = dr > 0.0 ? ph * 1.02 : 0.98 - ph * 0.98;
        float b = g2((rho - at) / 0.085) * uRingAmp[i] * (1.0 - ph) * smoothstep(0.0, 0.12, ph);
        ring += b; push += b * dr;
      }
      rel.xy += rel.xy / max(rho, 1e-3) * push * 0.07 * uMotion;
      // relief organique porté par le niveau sonore
      float vn = 0.5 + 0.5 * sin(dot(n, vec3(3.1, 2.3, 1.7)) * 1.4 + t * 0.9 + aSeed * 2.0);
      rel += normalize(rel + 1e-5) * (uVoiceF * 0.06 + uListenF * 0.05) * vn * uMotion;
      float lp = length(rel); if (lp > 0.955) rel *= 0.955 / lp;      // jamais hors du verre

      vec4 mv = viewMatrix * modelMatrix * vec4(rel, 1.0);
      gl_Position = projectionMatrix * mv;

      float front = smoothstep(-0.95, 0.95, rel.z);
      float twinkle = 0.78 + 0.22 * sin(t * (0.5 + aSeed * 0.7) + aSeed * 40.0);
      float boost = 1.0 + wave * 2.2 + sw * 1.7 + ring * 2.3 + lift + uConnect * 0.5 + uVoice * vn * 0.4 + uListen * vn * 0.35 - uSweep * 0.25;
      gl_PointSize = (1.0 + 0.12 * uInk) * aSize * uPSize * (0.7 + 0.45 * front) * (1.0 + wave * 0.9 + sw * 0.8 + ring * 0.9 + max(lift, 0.0) * 0.35)
                     * 36.0 * uScale * uDpr / -mv.z;

      // couleur : cyan -> violet -> rose selon l'azimut (lissé, sans couture) + variation par point
      float kc = 0.5 - 0.5 * cos(az + 0.6);
      vec3 c = neon(clamp(kc * 0.68 + (aTone - 0.5) * 0.22, 0.0, 0.7));
      c = mix(c, mix(PRUNE, RED, 0.7), uErr * 0.85);
      vColor = c;
      vAlpha = uPBright * fade * (0.28 + 0.72 * front) * twinkle * max(boost, 0.0) * (1.0 - 0.25 * uErr * (1.0 - uErrPulse));
    }`,
  fragmentShader:/* glsl */`
    uniform float uInk;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float d = length(gl_PointCoord - 0.5) * 1.636;       // sprite resserré : même rendu, moins de pixels
      if (d > 0.818) discard;
      #if INK == 1
        // encre : le cyan est assombri pour rester aussi lisible que le rose sur le verre clair
        vec3 deep = vColor * (1.0 - 0.5 * vColor.g);
        float a = clamp((exp(-d * d * 6.0) * 0.22 + exp(-d * d * 20.0) * 0.95) * vAlpha * 1.2, 0.0, 1.0);
        gl_FragColor = vec4(deep * a, a);
      #else
        float glow = exp(-d * d * 7.0);
        float core = exp(-d * d * 38.0);
        vec3 col = vColor * glow * 0.9 + mix(vColor, vec3(1.0), 0.65) * core * 0.9;
        gl_FragColor = vec4(col * vAlpha, 0.0);
      #endif
    }`,
})));
inkMats[0].points = makePoints(0);
const points = new THREE.Points(ptsGeo, inkMats[0].points);
points.renderOrder = 2; points.frustumCulled = false;
rig.add(points);

/* ---------- 4. Ligne néon : ruban en espace écran (largeur nette en pixels), solidaire du rig ---------- */
const SEG = 400;
const lineS = new Float32Array((SEG + 1) * 2), lineSide = new Float32Array((SEG + 1) * 2), idx = [];
for (let i = 0; i <= SEG; i++) {
  lineS[i * 2] = lineS[i * 2 + 1] = i / SEG; lineSide[i * 2] = -1; lineSide[i * 2 + 1] = 1;
  if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
}
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
lineGeo.setAttribute('aS', new THREE.BufferAttribute(lineS, 1));
lineGeo.setAttribute('aSide', new THREE.BufferAttribute(lineSide, 1));
lineGeo.setIndex(idx);
// Mélange « max » sur fond sombre : évite les surbrillances là où le ruban se replie. En encre (Nacre), mélange normal.
const makeLine = (ink) => { const m = keep(new THREE.ShaderMaterial({
  defines:{INK:ink}, uniforms:U, transparent:true, depthTest:false, depthWrite:false, side:THREE.DoubleSide,
  vertexShader:/* glsl */`
    attribute float aS, aSide;
    uniform float uFlow, uAmp, uVoiceF, uListenF, uDpr, uHalo, uThick, uTime, uTilt, uInk, uSweep, uSearchPos,
                  uLWave, uLPacket, uLHarm, uLSine, uLPulse, uLHelix, uLKink, uKick, uKickPh, uLinePluck;
    uniform vec2 uRes, uVel; uniform vec4 uBeat;
    varying float vS, vSide, vW, vDepth;
    float g2(float x){ return exp(-x * x); }
    float pulse(float au, float ph){ return g2((au - ph * 1.25) / 0.13) * (1.0 - ph); }
    vec3 curve(float s){
      float u = s * 2.0 - 1.0;
      float e = pow(max(1.0 - u * u, 0.0), 0.75);
      float f = uFlow, au = abs(u);
      // 1. onde fluide de repos
      float y = uLWave * (sin(u * 2.7 + f) * 0.62 + sin(u * 5.1 - f * 1.31 + 1.2) * 0.26);
      // 2. Écoute : paquet d'ondes centré, à plat, dont la hauteur suit de près le niveau d'entrée
      float g = exp(-u * u * 4.2);
      y += uLPacket * g * (sin(u * 11.0 - f * 2.4) * (0.2 + 1.6 * uListenF) + sin(u * 17.0 + f * 3.3 + 1.0) * 0.6 * uListenF);
      // 3. Parole : grande onde à harmoniques, portée par la voix
      y += uLHarm * (sin(u * 3.6 + f * 1.2) * 0.62 + sin(u * 6.3 - f * 1.9 + 0.7) * 0.36 + sin(u * 10.4 + f * 2.6 + 0.3) * 0.3 * uVoiceF)
                  * (0.2 + 1.3 * uVoiceF);
      // 4. Réflexion : onde stationnaire régulière (nœuds fixes)
      y += uLSine * sin(u * 7.85) * cos(f * 1.5) * 0.82;
      // 5. Réception : battement double, deux impulsions quittent le centre
      y += uLPulse * (pulse(au, uBeat.x) * uBeat.y * 1.7 - pulse(au, uBeat.z) * uBeat.w * 1.5);
      // 6. Mouvement : hélice, visible en profondeur
      y += uLHelix * sin(u * 3.3 + f * 1.3) * 0.72;
      // 7. Recherche : une bosse suit l'éclat qui parcourt la ligne
      y += uSweep * g2((s - uSearchPos) / 0.07) * 1.1;
      // 8. Erreur : cassure nette au milieu, les deux moitiés ne sont plus alignées
      y += uLKink * tanh(u * 40.0) * 0.95;
      // onde de transition : le changement d'état se propage du centre vers les extrémités
      y += uKick * g2((au - uKickPh * 1.2) / 0.2) * (1.0 - uKickPh) * 0.9 * u / (au + 0.22);
      y *= e * uAmp * (1.0 + uLinePluck);
      float z = e * 0.24 * sin(u * 2.2 - f * 0.7 + 0.6) + uLHelix * e * uAmp * 0.72 * cos(u * 3.3 + f * 1.3);
      vec3 p = vec3(u * 0.94, y, z);
      float ca = cos(uTilt), sa = sin(uTilt);
      p.xy = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
      p.xy -= uVel * 0.5 * (1.0 - e);                     // en déplacement, les extrémités traînent un peu
      return p;
    }
    void main(){
      vec3 p = curve(aS), q = curve(aS + 0.0015);
      mat4 pvm = projectionMatrix * viewMatrix * modelMatrix;
      vec4 c1 = pvm * vec4(p, 1.0), c2 = pvm * vec4(q, 1.0);
      vec2 s1 = c1.xy / c1.w * uRes * 0.5, s2 = c2.xy / c2.w * uRes * 0.5;
      vec2 d = normalize(s2 - s1 + 1e-6); vec2 nrm = vec2(-d.y, d.x);
      float w = mix(26.0 * uHalo, 15.0 * max(1.0, uThick), uInk) * uDpr;
      c1.xy += nrm * aSide * w / (uRes * 0.5) * c1.w;
      gl_Position = c1;
      vS = aS; vSide = aSide; vW = w; vDepth = p.z;
    }`,
  fragmentShader:/* glsl */`
    ${GLSL_COMMON}
    uniform float uBright, uHalo, uThick, uDpr, uErr, uErrPulse, uConnect, uConnectPos, uSweep, uSearchPos, uTime,
                  uLen, uGap, uKick, uKickPh, uInk;
    uniform vec4 uBeat;
    varying float vS, vSide, vW, vDepth;
    void main(){
      float px = abs(vSide) * vW / uDpr;                 // distance au centre, en px CSS
      float a = abs(vS - 0.5) * 2.0;
      float ends = (1.0 - smoothstep(uLen - 0.32, uLen, a)) * mix(1.0, smoothstep(0.06, 0.16, a), uGap);
      vec3 c = neon(vS);
      c = mix(c, mix(RED, PRUNE, 0.25 + 0.5 * vS), uErr * 0.9);
      // éclats qui voyagent le long de la ligne selon l'état
      float hi = 0.0;
      if (uConnect > 0.002) hi += uConnect * g2((a - uConnectPos * uLen) / 0.09);
      if (uBeat.y * (1.0 - uBeat.x) > 0.002) hi += g2((a - uBeat.x * 1.25) / 0.08) * (1.0 - uBeat.x) * uBeat.y * 1.4;
      if (uBeat.w * (1.0 - uBeat.z) > 0.002) hi += g2((a - uBeat.z * 1.25) / 0.08) * (1.0 - uBeat.z) * uBeat.w * 1.4;
      if (uSweep > 0.002) hi += uSweep * g2((vS - uSearchPos) / 0.05) * 1.5;
      if (uKick * (1.0 - uKickPh) > 0.002) hi += uKick * g2((a - uKickPh * 1.2) / 0.14) * (1.0 - uKickPh) * 1.1;
      float shimmer = 0.92 + 0.08 * sin(vS * 26.0 - uTime * 0.8);
      float depth = 0.72 + 0.28 * smoothstep(-0.25, 0.25, vDepth);
      float e = ends * depth * uBright * shimmer * (1.0 + hi * 0.9) * (1.0 + 0.12 * uErr * uErrPulse);
      #if INK == 1
        vec3 deep = c * mix(vec3(0.9), c, 0.45);
        float body = g4(px / (3.1 * uThick));
        float al = clamp((g2(px / (8.0 * uThick)) * 0.3 + body * 0.96) * min(e, 1.25), 0.0, 1.0);
        vec3 col = mix(c, deep, body);
        gl_FragColor = vec4(col * al, al);
      #else
        float core = g2(px / (1.6 * uThick));
        float mid  = g2(px / (5.0 * uThick));
        float halo = g2(px / (13.0 * uHalo));
        vec3 col = c * (halo * 0.42 + mid * 0.9) + mix(c, vec3(1.0), 0.7) * core * 1.2;
        gl_FragColor = vec4(col * e, 0.0);
      #endif
    }`,
  }));
  if (ink) lightBlend(m);
  else { m.blending = THREE.CustomBlending; m.blendEquation = THREE.MaxEquation; m.blendEquationAlpha = THREE.MaxEquation; }
  return m;
};
inkMats[0].line = makeLine(0);
const neonLine = new THREE.Mesh(lineGeo, inkMats[0].line);
neonLine.renderOrder = 3; neonLine.frustumCulled = false;
rig.add(neonLine);

/* ------------------------------------------------------------------ */
/*  Taille / pixel ratio                                               */
/* ------------------------------------------------------------------ */
let R0 = SPHERE_NDC, tanHalf = Math.tan(halfFov);
function resize(){
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  renderer.setPixelRatio(DPR());
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // garde le globe entier et rond quel que soit le format
  tanHalf = Math.tan(halfFov) * Math.max(1, 1 / camera.aspect);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
  camera.updateProjectionMatrix();
  U.uDpr.value = renderer.getPixelRatio();
  U.uRes.value.set(w * U.uDpr.value, h * U.uDpr.value);
  U.uScale.value = Math.min(w, h) / 500;
  R0 = SPHERE_NDC * Math.min(1, camera.aspect);
}
const ro = new ResizeObserver(resize);
ro.observe(canvas);
resize();

/* ------------------------------------------------------------------ */
/*  Moteur de mouvement                                                */
/* ------------------------------------------------------------------ */
class Spring {                        // ressort amorti : w = pulsation (rad/s), z = amortissement (1 = sans rebond)
  constructor(x, w, z){ this.x = x; this.v = 0; this.w = w; this.z = z; }
  step(target, dt, z){
    const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, zz = z ?? this.z;
    for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (target - this.x) - 2 * zz * this.w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
const famOf = (k) => FAMILY[k] || 'light';
const springs = Object.fromEntries(KEYS.map(k => [k, new Spring(TARGET[ui.state][k], SPRING[famOf(k)][0], SPRING[famOf(k)][1])]));
const params = {...TARGET[ui.state]};

// Élan de transition : la coque d'abord, puis les points, la ligne et enfin les reflets (chaîne de ressorts).
const kick = {body:new Spring(0, 9, .42), pts:new Spring(0, 6, .46), line:new Spring(0, 7, .4), refl:new Spring(0, 3.6, .5),
  squash:new Spring(0, 10, .34), twist:new Spring(0, 5.2, .5), retract:new Spring(0, 14, .8),
  nod:new Spring(0, 5.2, .42), roll:new Spring(0, 7.2, .3), y:new Spring(0, 5, .5), boost:new Spring(0, 2.8, .75), slosh:new Spring(0, 3.4, .42),
  shake:new Spring(0, 8.4, .2), gx:new Spring(0, 9, .72), gy:new Spring(0, 9, .72)};
const ANT = .16;                                   // durée de l'anticipation (s)
let current = ui.state, previous = ui.state, sinceChange = 10, antLeft = 0, enter = ENTER[current], kickAmp = 0, kickPh = 1, wipePh = 1;
const ph = {rot:0, flow:0, breath:0, connect:0, orbit:0, vortex:0, sweep:0, search:0, err:0, time:0, swayT:0, wob:0, hold:0};
const moodOf = (s, v) => v.set(TARGET[s].mr, TARGET[s].mg, TARGET[s].mb);
moodOf(current, U.uMoodPrev.value); moodOf(current, U.uMoodNew.value);

// Événements rythmiques (tous en temps simulé, donc reproductibles image par image)
let es = 424242; const ernd = () => (es = (es * 16807) % 2147483647) / 2147483647;
const beats = [{ph:1, amp:0}, {ph:1, amp:0}];      // Réception : battement double
let beatT = 0, beatStage = 0;
const rings = [0, 1, 2].map(() => ({ph:1, amp:0, dir:1, life:1}));   // Parole / Écoute : un anneau par syllabe
let ringCool = 0, lastVF = 0, lastLF = 0;
let gazeT = 0, gazeX = 0, gazeY = 0, shakeT = 0, shakeSign = 1;

function changeState(s){
  if (s === current) return;
  // la teinte affichée devient le point de départ du prochain balayage de couleur
  U.uMoodPrev.value.lerp(U.uMoodNew.value, ease(wipePh));
  previous = current; current = s; sinceChange = 0; enter = ENTER[s];
  moodOf(s, U.uMoodNew.value); wipePh = 0;
  if (reduced) return;
  antLeft = ANT;
  kick.boost.v -= .35 * Math.sign(enter.spin || 1);          // léger contre-mouvement avant l'élan
}
function release(){
  kick.body.v += enter.pop * 5.6; kick.squash.v += enter.sq * .42; kick.twist.v += enter.tw * 5.2;
  kick.nod.v += enter.nod * 1.6; kick.roll.v += enter.roll * 1.5;
  kick.boost.v += enter.spin * 1.3; kick.y.v += enter.y * .55;
  kickAmp = enter.wave; kickPh = 0;
  ph.connect = 0; ph.search = 0; beatT = 0; beatStage = 0; gazeT = .25;    // l'action propre à l'état part sur le temps fort
  if (current === 'error') { kick.shake.v += 2.6; shakeT = 3.2; }          // « non » amorti
  if (current === 'speaking') voiceSrc.restart(.12);                       // la voix simulée commence avec l'état
  if (current === 'listening' && !ui.mic.on) userSrc.restart(.3);
}

// Bruit lisse 1D (somme de sinus incommensurables) : variations organiques, jamais périodiques à l'œil.
const organic = (t, a) => .5 * Math.sin(t * 1.0 + a) + .3 * Math.sin(t * 2.31 + a * 1.7 + 1.3) + .2 * Math.sin(t * 4.17 + a * 2.9 + 2.1);

// Voix simulée : syllabes, mots et silences (suite pseudo-aléatoire stable), puis suiveur d'enveloppe attaque / relâche.
function speech(seedN, o){
  let s = seedN, on = false, left = .25, amp = 0, syl = 0;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const next = (dt) => {
    left -= dt;
    if (left <= 0) {
      if (on) { on = false; syl--; left = syl > 0 ? o.gap[0] + r() * o.gap[1] : o.pause[0] + r() * o.pause[1]; }
      else { if (syl <= 0) syl = o.n[0] + Math.floor(r() * o.n[1]); on = true; amp = o.amp[0] + r() * o.amp[1]; left = o.dur[0] + r() * o.dur[1]; }
    }
    return on ? amp : 0;
  };
  next.restart = (delay) => { on = false; syl = 0; left = delay; };        // reprend au début d'une phrase
  return next;
}
class Envelope {
  constructor(att, rel){ this.att = att; this.rel = rel; this.x = 0; }
  step(target, dt){ const tau = target > this.x ? this.att : this.rel; this.x += (target - this.x) * (1 - Math.exp(-dt / tau)); return this.x; }
}
const voiceSrc = speech(20241, {dur:[.15, .2], gap:[.05, .09], n:[5, 7], pause:[.45, .6], amp:[.55, .45]});
const userSrc  = speech(77123, {dur:[.17, .24], gap:[.06, .1], n:[3, 6], pause:[.9, 1.1], amp:[.45, .5]});
// Enveloppe rapide : géométrie (ligne, anneaux, taille). Enveloppe lente : lumière, pour ne jamais clignoter au rythme des syllabes.
const voiceFast = new Envelope(.055, .22), voiceSlow = new Envelope(.3, .65);
const listenFast = new Envelope(.055, .24), listenSlow = new Envelope(.3, .65);

// Pointeur : léger suivi et parallaxe des reflets
const ptrTarget = {x:0, y:0, hover:0};
const ptr = {x:new Spring(0, 4.2, .9), y:new Spring(0, 4.2, .9), hover:new Spring(0, 5, 1)};
const onPointer = (e) => {
  const r = stage.getBoundingClientRect(), half = r.width / 2;
  const dx = (e.clientX - (r.left + half)) / half, dy = -(e.clientY - (r.top + r.height / 2)) / half;
  const dist = Math.hypot(dx, dy), fall = 1 - Math.min(1, Math.max(0, (dist - 1) / 1.6));       // s'éteint loin du globe
  const k = fall / Math.max(1, dist);
  ptrTarget.x = dx * k; ptrTarget.y = dy * k; ptrTarget.hover = dist < SPHERE_NDC * 1.15 ? 1 : 0;
};
window.addEventListener('pointermove', onPointer, {passive:true});
const ptrOut = () => { ptrTarget.x = ptrTarget.y = ptrTarget.hover = 0; };
document.documentElement.addEventListener('pointerleave', ptrOut); window.addEventListener('blur', ptrOut);

// Affichage : l'encre (Nacre) change le mode de mélange, on masque donc le canvas un court instant.
let lookApplied = null, swapTimer = 0;
function applyLook(){
  const k = ui.dark ? 'dark' : ui.look;
  if (k === lookApplied) return;
  const set = () => {
    lookApplied = k;
    U.uTheme.value = ui.dark ? 1 : 0;
    const look = LOOK_ID[k], ink = k === 'D' ? 1 : 0;
    backdrop.material = backdropMats[look] || (backdropMats[look] = makeBackdrop(look));
    const im = inkMats[ink];
    if (!im.back) { im.back = makeGlass(true, ink); im.front = makeGlass(false, ink); im.points = makePoints(ink); im.line = makeLine(ink); }
    glassBack.material = im.back; glassFront.material = im.front; points.material = im.points; neonLine.material = im.line;
    U.uInk.value = ink;
    stage.classList.remove('swap');
    if (!running) renderOnce();
  };
  clearTimeout(swapTimer);
  if (lookApplied === null || reduced || manual) return set();
  stage.classList.add('swap'); swapTimer = setTimeout(set, 230);
}

const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const tmpV = new THREE.Vector3();
let spinLag = 0, micShown = 0, lastX = 0, lastY = 0, velX = 0, velY = 0;

function step(dt){
  const rm = reduced ? 1 : 0, live = 1 - rm;
  sinceChange += dt;

  // 1. cibles par famille (retards échelonnés) puis ressorts
  for (const key of KEYS) {
    const [, , delay] = SPRING[famOf(key)];
    const st = (rm || sinceChange >= delay) ? current : previous;
    params[key] = springs[key].step(TARGET[st][key], dt, rm ? 1 : undefined);
  }

  // 2. élan de transition : anticipation (retrait, écrasement, contre-torsion, ligne rentrée), détente, transmission
  let bodyT = 0, sqT = 0, twT = 0, retT = 0;
  if (antLeft > 0) { antLeft -= dt; bodyT = -enter.ant; sqT = -.036 * enter.ant; twT = -.18 * enter.tw; retT = 1; if (antLeft <= 0) release(); }
  kick.body.step(bodyT, dt); kick.pts.step(kick.body.x, dt); kick.line.step(kick.pts.x, dt); kick.refl.step(kick.line.x, dt);
  kick.squash.step(sqT, dt); kick.twist.step(twT, dt); kick.retract.step(retT, dt);
  kick.nod.step(0, dt); kick.roll.step(0, dt); kick.y.step(0, dt); kick.boost.step(0, dt); kick.shake.step(0, dt);
  if (kickPh < 1) kickPh = Math.min(1, kickPh + dt / .9);
  if (wipePh < 1 && antLeft <= 0) wipePh = Math.min(1, wipePh + dt / .8);

  // 3. temps et phases intégrées (changer de vitesse ne crée jamais de saut)
  const rate = Math.max(0, params.rate) * (rm ? .35 : 1);
  const d = dt * rate;
  ph.time += d; ph.flow += d * params.flow; ph.swayT += d;
  const t = ph.time;
  ph.breath += d * params.breathRate * (1 + .25 * organic(t * .23, 1));           // souffle un peu irrégulier
  ph.connect += d / 3.6; ph.orbit += d * .85 * (1 + .15 * organic(t * .37, 5)); ph.vortex += d * .27;
  ph.hold += dt * 1.25;                                    // la veilleuse de la Pause bat en temps réel, même quand tout le reste est ralenti
  const veil = 1 + params.hold * .2 * Math.sin(ph.hold);
  ph.sweep += d * 2.2; ph.search += d * 1.1; ph.err += d * 2.0;

  // 4. niveaux sonores : simulés, ou micro réel pour l'écoute
  const vRaw = ui.voice ? ui.voice() : voiceSrc(d), uRaw = ui.mic.on ? ui.mic.sample() : userSrc(d);
  const vF = voiceFast.step(vRaw, dt), vS = voiceSlow.step(vF, dt);
  const lF = listenFast.step(uRaw, dt), lS = listenSlow.step(lF, dt);
  const voiceLight = .8 * vS + .2 * vF, voiceGeo = .35 * vS + .65 * vF;
  const listenLight = .8 * lS + .2 * lF, listenGeo = .35 * lS + .65 * lF;
  ph.wob += d * (1.2 + 2.6 * params.voice * vS + 1.4 * params.listen * lS);

  // 5. événements : un anneau par syllabe, battement double de la Réception, regard de la Recherche, « non » de l'Erreur
  ringCool -= dt;
  // attaque d'une syllabe : le niveau instantané passe nettement au-dessus de son enveloppe (vaut pour la voix simulée comme pour le micro)
  const vOn = params.voice > .5 && vRaw - lastVF > .14, lOn = params.listen > .5 && uRaw - lastLF > .14;
  lastVF = vF; lastLF = lF;
  if (ringCool <= 0 && (vOn || lOn)) {
    const r = rings.find(r => r.ph >= 1);
    if (r) { r.ph = 0; r.dir = vOn ? 1 : -1; r.amp = Math.min(1.2, .5 + .7 * (vOn ? vRaw : uRaw)); r.life = vOn ? .95 : .8; ringCool = .27; }
  }
  for (const r of rings) if (r.ph < 1) r.ph = Math.min(1, r.ph + d / r.life);
  beatT -= d;
  if (params.beat > .5 && current === 'receiving' && antLeft <= 0 && beatT <= 0) {
    const b = beats[beatStage], a = beatStage ? .7 : 1;
    b.ph = 0; b.amp = a;
    if (live) { kick.body.v += 1.5 * a; kick.squash.v -= .12 * a; kick.nod.v += .35 * a; }
    beatT = beatStage ? .95 + ernd() * .45 : .26; beatStage = 1 - beatStage;
  }
  for (const b of beats) if (b.ph < 1) b.ph = Math.min(1, b.ph + d / 1.05);
  gazeT -= d;
  if (params.gaze > .5 && current === 'searching') {
    if (gazeT <= 0) { gazeX = ernd() * 2 - 1; gazeY = ernd() * 1.6 - .8; gazeT = .55 + ernd() * .75; }
  } else gazeX = gazeY = 0;
  kick.gx.step(gazeX * live, dt); kick.gy.step(gazeY * live, dt);
  shakeT -= d;
  if (current === 'error' && live && antLeft <= 0 && shakeT <= 0 && sinceChange > 1) { shakeSign = -shakeSign; kick.shake.v += 2.2 * shakeSign; shakeT = 2.9 + ernd() * 1.3; }

  // 6. rotation du bloc verre + points, avec inertie
  const spinRate = (params.spin + params.voice * vS * .1 + kick.boost.x * .35) * (rm ? .2 : 1) * (1 + .12 * organic(t * .31, 4));
  ph.rot += dt * rate * spinRate;
  spinLag += (spinRate - spinLag) * (1 - Math.exp(-dt * 1.4));
  kick.slosh.step((spinLag - spinRate) * 1.6 - kick.refl.x * .22 + kick.gx.x * .12, dt);

  ptr.x.step(rm ? 0 : ptrTarget.x, dt); ptr.y.step(rm ? 0 : ptrTarget.y, dt); ptr.hover.step(ptrTarget.hover, dt);
  // trajectoire du Mouvement : grandes courbes lentes, jamais deux fois la même
  const drift = params.drift * live, mt = ph.swayT;
  const px = (Math.sin(mt * 1.5) * .23 + .06 * organic(mt * .9, 6)) * drift + ptr.x.x * .014 + kick.gx.x * .03;
  const py = (Math.sin(mt * 2.2 + .8) * .095 + .035 * organic(mt * 1.2, 9)) * drift + kick.y.x * .05 + ptr.y.x * .014 + kick.gy.x * .024;
  if (dt > 0) {
    const kv = 1 - Math.exp(-dt * 9);
    velX += ((px - lastX) / dt - velX) * kv; velY += ((py - lastY) / dt - velY) * kv;
  }
  lastX = px; lastY = py;
  const sway = params.sway * (rm ? .2 : 1);
  orb.rotation.set(
    .2 + params.bow * .13 * live + Math.sin(ph.swayT * .31) * sway + .025 * organic(t * .19, 2) * live + kick.nod.x * .55 - ptr.y.x * .12
       - kick.gy.x * .2 + velY * .5,
    ph.rot + ptr.x.x * .16 + kick.shake.x,
    Math.sin(ph.swayT * .23 + 1) * sway * .6 + kick.roll.x * .32 - velX * .85 - kick.gx.x * .1);
  rig.position.set(px, py, 0);
  // taille : respire avec la voix ; écrasement / étirement à volume constant pendant les transitions et les battements
  const scale = params.scale * (1 + .045 * kick.body.x) * (1 + .012 * ptr.hover.x)
              * (1 + live * (params.voice * (voiceGeo - .25) * .06 + params.listen * (listenGeo - .2) * .04));
  const sq = kick.squash.x * live, sxz = 1 - sq * .5, sy = 1 + sq;
  rig.scale.set(scale * sxz, scale * sy, scale * sxz);
  orb.updateMatrix(); U.uRot.value.setFromMatrix4(orb.matrix);

  // 7. uniforms
  const cyc = ph.connect % 1;
  const meet = Math.pow(Math.cos(cyc * Math.PI * 2) * .5 + .5, 3);                  // 1 quand les deux arcs se rejoignent (haut puis bas)
  const meet2 = Math.max(meet, Math.pow(Math.cos(cyc * Math.PI * 2 + Math.PI) * .5 + .5, 3));
  U.uTime.value = t; U.uFlow.value = ph.flow; U.uMotion.value = live;
  U.uBreath.value = Math.sin(ph.breath) * params.breath;
  U.uPLag.value = (kick.pts.x - kick.body.x) * .07 * live;
  U.uTwist.value = kick.twist.x * live;
  U.uVel.value.set(velX * .32, velY * .32);
  U.uGather.value = clamp01(params.gather + params.connect * .1 * meet2);
  U.uConnect.value = params.connect * meet2; U.uConnectOn.value = params.connect;
  U.uArcAng.value = cyc * Math.PI * 2; U.uConnectPos.value = ease(1 - Math.abs((cyc * 2) % 1 * 2 - 1));
  U.uBeat.value.set(beats[0].ph, beats[0].amp, beats[1].ph, beats[1].amp);
  U.uRingPh.value.set(rings[0].ph, rings[1].ph, rings[2].ph); U.uRingAmp.value.set(rings[0].amp, rings[1].amp, rings[2].amp);
  U.uRingDir.value.set(rings[0].dir, rings[1].dir, rings[2].dir);
  U.uKick.value = kickAmp; U.uKickPh.value = kickPh; U.uWipe.value = ease(wipePh);
  U.uOrbit.value = clamp01(params.orbit); U.uOrbitPh.value = ph.orbit;
  U.uSettle.value = clamp01(params.settle); U.uVortex.value = clamp01(params.vortex); U.uVortexPh.value = ph.vortex;
  U.uScatter.value = clamp01(params.scatter);
  U.uFlatten.value = clamp01(params.flatten); U.uHollow.value = clamp01(params.hollow);
  U.uSweep.value = Math.max(0, params.sweep); U.uSweepAng.value = ph.sweep;
  U.uSearchPos.value = .5 - .42 * Math.cos(ph.search * 2);
  U.uVoice.value = Math.max(0, params.voice) * voiceLight; U.uVoiceF.value = Math.max(0, params.voice) * voiceGeo;
  U.uListen.value = Math.max(0, params.listen) * listenLight; U.uListenF.value = Math.max(0, params.listen) * listenGeo;
  U.uErr.value = clamp01(params.err); U.uErrPulse.value = .5 + .5 * Math.sin(ph.err);
  U.uDrift.value = params.drift * (rm ? .3 : 1);
  U.uAmp.value = params.amp; U.uLinePluck.value = kick.line.x * .6;
  U.uLWave.value = params.lWave; U.uLPacket.value = params.lPacket; U.uLHarm.value = params.lHarm; U.uLSine.value = params.lSine;
  U.uLPulse.value = params.lPulse; U.uLHelix.value = params.lHelix; U.uLKink.value = params.lKink;
  // la ligne se rétracte pendant l'anticipation puis se redéploie ; en Arrêt, elle s'allonge et raccourcit avec le souffle
  U.uLen.value = Math.min(1, Math.max(.16, (params.len + params.connect * .34 * meet2 + params.settle * .07 * Math.sin(ph.breath))
                 * (1 - .6 * clamp01(kick.retract.x))));
  U.uGap.value = clamp01(params.gap);
  U.uTilt.value = params.tilt + kick.roll.x * .16 + .012 * organic(t * .27, 3) + kick.gx.x * .07 - velX * .35;
  U.uBright.value = Math.max(0, params.bright) * veil * (1 + params.voice * voiceLight * .15 + .1 * Math.max(0, kick.line.x));
  U.uHalo.value = params.halo * (1 + params.voice * vS * .2);
  U.uThick.value = Math.max(.6, params.thick * (1 + live * (U.uVoiceF.value * .75 + U.uListenF.value * .45) + .25 * Math.max(0, kick.line.x)));
  U.uPBright.value = Math.max(0, params.pBright); U.uPSize.value = params.pSize;
  U.uSpec.value = Math.max(0, params.spec) * (1 + params.voice * voiceLight * .5 + .25 * Math.abs(kick.slosh.x));
  U.uRim.value = Math.max(0, params.rim) * veil * (1 + .22 * Math.max(0, kick.body.x) + .1 * ptr.hover.x);
  U.uGlow.value = Math.max(0, params.glow) * (ui.dark ? 1.15 : 1) * (1 + .1 * Math.sin(ph.breath * .5)) * (2 * veil - 1);
  U.uSlosh.value = kick.slosh.x; U.uPtr.value.set(ptr.x.x, ptr.y.x); U.uHover.value = clamp01(ptr.hover.x) * live;
  U.uMood.value.set(params.mr, params.mg, params.mb);
  // membrane : 2 et 3 lobes qui glissent autour du bord (amplitudes et phases précalculées pour les shaders)
  const wob = live * (params.voice * voiceGeo * .034 + params.listen * listenGeo * .018 + Math.abs(kick.squash.x) * .03), wp2 = ph.wob * 1.37 - 1.1;
  U.uWob.value.set(wob * .6 * Math.cos(ph.wob), wob * .6 * Math.sin(ph.wob), wob * .4 * Math.cos(wp2), wob * .4 * Math.sin(wp2));
  U.uSquash.value.set(sxz, sy); U.uDeform.value = (wob > 2e-4 || Math.abs(sq) > 2e-4) ? 1 : 0;
  // éclats qui ne dépendent pas du pixel : calculés ici, une fois par image
  const g2 = (x) => Math.exp(-x * x);
  const flash = kickAmp * g2((kickPh * 1.35 - 1.05) / .22);
  U.uFlash.value = flash;
  U.uEnergy.value = .16 + .22 * U.uVoice.value + .14 * U.uListen.value + .18 * U.uErr.value * U.uErrPulse.value + .12 * U.uConnect.value + .22 * flash;
  const gFlash = beats[0].amp * (1 - beats[0].ph) * g2((beats[0].ph * 1.6 - 1) / .2) + beats[1].amp * (1 - beats[1].ph) * g2((beats[1].ph * 1.6 - 1) / .2)
               + kickAmp * g2((kickPh * 1.35 - 1.02) / .2);
  U.uGain.value = U.uRim.value * (1 + .6 * U.uListen.value + .5 * U.uConnect.value + .9 * gFlash + .5 * U.uVoice.value);

  // fond : centre et rayon projetés du globe
  const c = tmpV.copy(rig.position).project(camera);
  U.uCenter.value.set(c.x, c.y);
  U.uRadius.value = Math.tan(Math.asin(Math.min(.99, scale / CAM_DIST))) / tanHalf;
  const outer = Math.min(1.62 * R0, .955 - Math.max(Math.abs(c.x), Math.abs(c.y)));
  U.uOuter.value = Math.max(1.25, outer / U.uRadius.value);
  U.uRpx.value = U.uRadius.value * U.uRes.value.y * .5;
}

const clock = new THREE.Clock();
let raf = 0, running = false, manual = false;
function renderOnce(){ renderer.render(scene, camera); }
function frame(){
  raf = requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 20);
  step(dt);
  renderOnce();
}
function start(){ if (running || manual || !visible || document.hidden) return; running = true; clock.getDelta(); raf = requestAnimationFrame(frame); }
function stop(){ running = false; cancelAnimationFrame(raf); }
const onVisibility = () => (document.hidden ? stop() : start());
document.addEventListener('visibilitychange', onVisibility);

applyLook();
step(0); renderOnce();
stage.classList.add('gl-ok');
start();

// Point d'accès pour les tests et l'intégration (aucune donnée, aucun réseau).
return {
  setState(s){ if (!STATES.includes(s) || s === ui.state) return; ui.state = s; changeState(s); },
  setLook(k){ ui.look = k; applyLook(); },
  setDark(d){ ui.dark = !!d; applyLook(); },
  setVoice(fn){ ui.voice = fn || null; },
  setListen(fn){ ui.mic.on = !!fn; ui.mic.sample = fn || (() => 0); },
  /** L'orbe sort de l'écran ou y revient (IntersectionObserver) : aucune boucle hors de l'écran. */
  setVisible(v){ visible = !!v; if (visible) start(); else stop(); },
  get running(){ return running; },
  /** Moteur repris par une autre orbe, mouvement réduit : l'état en cours tout de suite, sans ressort ni balayage. */
  settle(){
    if (!reduced) return;
    for (const key of KEYS) { springs[key].x = params[key] = TARGET[current][key]; springs[key].v = 0; }
    for (const k of Object.values(kick)) { k.x = 0; k.v = 0; }
    previous = current; sinceChange = 10; antLeft = 0; kickAmp = 0; kickPh = 1; wipePh = 1;
    moodOf(current, U.uMoodPrev.value); moodOf(current, U.uMoodNew.value);
  },
  manual(on){ manual = !!on; if (manual) stop(); else start(); },
  advance(seconds){ const n = Math.max(1, Math.round(seconds * 60)); for (let i = 0; i < n; i++) step(1 / 60); renderOnce(); },
  probe(){ return {x:rig.position.x, y:rig.position.y, sx:rig.scale.x, sy:rig.scale.y, wob:U.uWob.value.length(), twist:U.uTwist.value,
    rotX:orb.rotation.x, rotY:orb.rotation.y, rotZ:orb.rotation.z, rings:rings.filter(r => r.ph < 1).length, voice:U.uVoiceF.value, listen:U.uListenF.value,
    // plus grand écart entre les réglages affichés et ceux de l'état en cours (0 : état atteint)
    gap:Math.max(...KEYS.map(k => Math.abs(params[k] - TARGET[current][k]))),
    reduced, running}; },
  destroy(){
    stop(); clearTimeout(swapTimer);
    ro.disconnect();
    reducedMQ.removeEventListener?.('change', onReduced);
    window.removeEventListener('pointermove', onPointer);
    document.documentElement.removeEventListener('pointerleave', ptrOut); window.removeEventListener('blur', ptrOut);
    document.removeEventListener('visibilitychange', onVisibility);
    [sphereGeo, ptsGeo, lineGeo, backdrop.geometry].forEach(g => g.dispose());
    allMaterials.forEach(m => m.dispose());
    renderer.dispose();
    renderer.forceContextLoss?.();
  },
};
}
