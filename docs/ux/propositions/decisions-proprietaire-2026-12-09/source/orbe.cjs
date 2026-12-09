// Planche de décision : l'état « Mouvement » de l'orbe (3 options, clair et sombre)
const fs = require('fs');
const I = require('./icons.json');
const ic = (n, s = 18, sw = 2) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const css = `
@font-face{font-family:'PJS';src:url(plus-jakarta-sans-fr-wght.woff2) format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0}
body{font-family:'PJS',sans-serif;background:#eef1f5;color:#080808;padding:56px 64px 64px;width:1728px}
h1{font-size:44px;font-weight:800;letter-spacing:-.02em}
h1 em{font-style:normal;color:#a3195b}
.lead{font-size:20px;color:#3d4753;margin:12px 0 8px;max-width:1400px;line-height:1.5}
.reco{display:inline-flex;gap:10px;align-items:center;margin:14px 0 30px;padding:12px 18px;border-radius:12px;background:#fbf0f5;color:#67123b;font-size:18px;font-weight:600}
.opt{display:grid;grid-template-columns:300px 440px 440px 1fr;gap:28px;align-items:start;background:#fff;border-radius:16px;padding:28px;margin-bottom:24px;box-shadow:0 1px 2px rgb(16 24 40/6%)}
.opt.is-reco{box-shadow:0 0 0 3px #a3195b}
.opt h2{font-size:26px;font-weight:800;margin-bottom:10px}
.badge{display:inline-block;font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px;background:#a3195b;color:#fff;margin-bottom:12px}
.what{font-size:17px;line-height:1.5;color:#232a33}
.for{margin-top:14px;font-size:16px;line-height:1.5;color:#3d4753}.for b{color:#080808}
.col-lab{font-size:14px;font-weight:700;color:#5f6b78;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px}
.pros{font-size:16px;line-height:1.5;color:#232a33}
.pros li{margin:0 0 8px 18px}.pros .p::marker{color:#1f7a3a}.pros .m::marker{color:#c42b1c}
.pros h3{font-size:15px;margin:0 0 6px;color:#5f6b78;text-transform:uppercase;letter-spacing:.06em}
/* scène */
.sc{--bg:#fff;--tx:#080808;--mu:#5f6b78;--bd:#e2e8ef;--tile:#f3f5f8;--scr:#f6f7f9;--bar:#1e2633;--pri:#a3195b;
  background:var(--bg);color:var(--tx);border:1px solid var(--bd);border-radius:14px;padding:14px}
.sc.dk{--bg:#15191f;--tx:#f3f5f8;--mu:#97a2b0;--bd:#2a313b;--tile:#1f252d;--scr:#0f1216;--bar:#2a313b;--pri:#cf86a9}
.tl{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.fr{position:relative;height:150px;border-radius:8px;background:var(--scr);border:1px solid var(--bd);overflow:hidden}
.fr .b{height:16px;background:var(--bar)}
.fr .ln{height:6px;border-radius:3px;background:var(--bd);margin:8px 10px 0}
.fr .ln.s{width:50%}
.fr .bub{position:absolute;left:10px;bottom:10px;width:58px;height:24px;border-radius:6px;background:#fff;border:1px solid #e2e8ef}
.fr .bub::after{content:'';position:absolute;left:6px;top:8px;width:30px;height:4px;border-radius:2px;background:#a3195b}
.fr.slide .pg{position:absolute;inset:16px 0 0 0}
.fr.slide .pg.old{transform:translateX(-45%);opacity:.5}
.fr.slide .pg.new{transform:translateX(55%);border-left:1px solid var(--bd);background:var(--scr)}
.orb{position:absolute;width:72px;height:72px;right:0;bottom:-2px}
.orb img{width:100%;height:100%}
.orb.mv{right:30px;bottom:22px;transform:rotate(-14deg)}
.orb.off img{filter:saturate(.25) brightness(.85);opacity:.75}
.cap{font-size:12.5px;color:var(--mu);margin-top:6px;line-height:1.35;text-align:center}
.cap b{color:var(--tx);display:block;font-size:13px}
.sf{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.chip{display:flex;gap:6px;align-items:center;border:1px solid var(--bd);border-radius:999px;padding:5px 10px;font-size:12.5px}
.chip .y{color:#2f7a3a}.dk .chip .y{color:#7bc98a}
.chip .n{color:var(--mu)}
`;

const frame = (kind, dk) => {
  const orbSrc = { parole: 'orbe-parole.png', mv: 'orbe-mouvement.png', off: 'orbe-parole.png' }[kind.orb];
  const pg = `<div class="ln"></div><div class="ln s"></div><div class="ln"></div>`;
  const inner = kind.slide
    ? `<div class="b"></div><div class="pg old">${pg}</div><div class="pg new">${pg}</div>`
    : `<div class="b"></div>${pg}<div class="bub"></div>`;
  return `<div><div class="fr ${kind.slide ? 'slide' : ''}">${inner}<span class="orb ${kind.orb === 'mv' ? 'mv' : kind.orb === 'off' ? 'off' : ''}"><img src="${orbSrc}" alt=""></span></div>
  <p class="cap"><b>${kind.t}</b>${kind.s}</p></div>`;
};

const chips = (l, a, v) =>
  `<div class="sf"><span class="chip">${l ? `<span class="y">${ic('check', 14)}</span>` : `<span class="n">—</span>`} Lecteur${l ? ' : au passage d\'écran' : ''}</span>` +
  `<span class="chip">${a ? `<span class="y">${ic('check', 14)}</span>` : `<span class="n">—</span>`} Assistant${a ? ' : quand il modifie la démo' : ''}</span>` +
  `<span class="chip">${v ? `<span class="y">${ic('check', 14)}</span>` : `<span class="n">—</span>`} Voix off${v ? ' : entre deux voix générées' : ''}</span></div>`;

const OPTS = [
  {
    reco: true,
    title: 'A · L\'orbe bouge quand quelque chose bouge',
    what: "L'orbe glisse et s'incline à trois moments : quand le visiteur passe d'un écran à l'autre, quand l'assistant modifie la démo, et quand toutes les voix d'une démo sont générées à la suite.",
    forYou:
      "<b>Pour vous :</b> l'orbe raconte ce qui se passe. Le visiteur sent qu'il avance, et l'auteur voit que l'assistant ou la voix off travaillent. Le mouvement est court (moins d'une seconde la plupart du temps) et cède toujours la place à la voix.",
    pros: ['Le visiteur sent la progression de la démo', "L'assistant et la voix off montrent qu'ils agissent", "Toujours lié à un vrai événement"],
    cons: ['Plus de travail à construire et à tester (3 endroits)'],
    frames: [
      { orb: 'parole', t: 'Étape 1', s: "L'orbe parle" },
      { orb: 'mv', slide: true, t: 'Passage', s: "L'orbe glisse avec l'écran" },
      { orb: 'parole', t: 'Étape 2', s: "L'orbe reparle" },
    ],
    l: true,
    a: true,
    v: true,
  },
  {
    l: true,
    title: 'B · Seulement dans le lecteur',
    what: "L'orbe glisse au passage d'un écran à l'autre, dans la démo que regarde le visiteur. Dans l'assistant et la voix off, elle ne prend pas cet état.",
    forYou:
      "<b>Pour vous :</b> le visiteur profite du même effet de progression. Côté auteur, l'orbe reste plus sobre. C'est plus rapide à livrer, et on pourra ajouter les deux autres moments plus tard.",
    pros: ['Le visiteur sent la progression', 'Plus simple et plus rapide à livrer', 'Extensible plus tard'],
    cons: ["L'auteur ne voit pas l'assistant ou la voix off « agir »"],
    frames: [
      { orb: 'parole', t: 'Étape 1', s: "L'orbe parle" },
      { orb: 'mv', slide: true, t: 'Passage', s: "L'orbe glisse avec l'écran" },
      { orb: 'parole', t: 'Étape 2', s: "L'orbe reparle" },
    ],
    a: false,
    v: false,
  },
  {
    l: false,
    title: 'C · Pas d\'état «&nbsp;Mouvement&nbsp;»',
    what: "On n'utilise pas cet état. Au passage d'un écran, l'orbe se met simplement au repos, puis reparle avec la voix suivante.",
    forYou:
      "<b>Pour vous :</b> l'orbe reste la plus calme possible, et rien de plus n'est à construire. En revanche, le passage d'un écran à l'autre n'est pas accompagné : l'orbe s'éteint un court instant, ce qui peut sembler être une pause.",
    pros: ['Le plus calme', 'Rien à construire'],
    cons: ["Le passage d'écran peut ressembler à une pause", "Un état de l'orbe déjà dessiné reste inutilisé"],
    frames: [
      { orb: 'parole', t: 'Étape 1', s: "L'orbe parle" },
      { orb: 'off', slide: true, t: 'Passage', s: "L'orbe se met au repos" },
      { orb: 'parole', t: 'Étape 2', s: "L'orbe reparle" },
    ],
    a: false,
    v: false,
  },
];

const scene = (o, dk) =>
  `<div class="sc ${dk ? 'dk' : ''}"><div class="tl">${o.frames.map((f) => frame(f, dk)).join('')}</div>${chips(o.l, o.a, o.v)}</div>`;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head><body>
<h1>L'orbe : <em>quand doit-elle « bouger » ?</em></h1>
<p class="lead">L'orbe est le petit personnage animé qui accompagne la voix des démos. Elle a un état « Mouvement » (elle glisse et s'incline) qui n'est encore branché nulle part. Trois choix possibles. Dans tous les cas, l'orbe ne bouge jamais sans raison, ne couvre jamais la voix, et reste immobile pour les personnes qui ont demandé moins d'animations à leur ordinateur.</p>
<div class="reco">${ic('sparkles', 20)} Notre recommandation : option A. Elle rend la démo plus vivante sans jamais gêner la voix. Si vous voulez livrer plus vite, l'option B est un bon premier pas.</div>
${OPTS.map(
  (o) => `<section class="opt ${o.reco ? 'is-reco' : ''}">
  <div>${o.reco ? '<span class="badge">Recommandée</span>' : ''}<h2>${o.title}</h2><p class="what">${o.what}</p><p class="for">${o.forYou}</p></div>
  <div><div class="col-lab">Thème clair</div>${scene(o, false)}</div>
  <div><div class="col-lab">Thème sombre</div>${scene(o, true)}</div>
  <div class="pros"><h3>Avantages</h3><ul>${o.pros.map((p) => `<li class="p">${p}</li>`).join('')}</ul><h3 style="margin-top:14px">Limites</h3><ul>${o.cons.map((p) => `<li class="m">${p}</li>`).join('')}</ul></div>
</section>`,
).join('')}
</body></html>`;
fs.writeFileSync('orbe.html', html);
