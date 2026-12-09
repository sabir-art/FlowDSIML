// Planche de décision : popup de l'extension, version et accès aux Réglages (3 options, clair et sombre)
const fs = require('fs');
const I = require('./icons.json');
const ic = (n, s = 18, sw = 2) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const css = `
@font-face{font-family:'PJS';src:url(plus-jakarta-sans-fr-wght.woff2) format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0}
body{font-family:'PJS',sans-serif;background:#eef1f5;color:#080808;padding:56px 64px 64px;width:1600px}
h1{font-size:44px;font-weight:800;letter-spacing:-.02em}
h1 em{font-style:normal;color:#a3195b}
.lead{font-size:20px;color:#3d4753;margin:12px 0 8px;max-width:1300px;line-height:1.5}
.reco{display:inline-flex;gap:10px;align-items:center;margin:14px 0 30px;padding:12px 18px;border-radius:12px;background:#fbf0f5;color:#67123b;font-size:18px;font-weight:600}
.opt{display:grid;grid-template-columns:300px 380px 380px 1fr;gap:28px;align-items:start;background:#fff;border-radius:16px;padding:28px;margin-bottom:24px;box-shadow:0 1px 2px rgb(16 24 40/6%)}
.opt.is-reco{box-shadow:0 0 0 3px #a3195b}
.opt h2{font-size:26px;font-weight:800;margin-bottom:10px}
.badge{display:inline-block;font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px;background:#a3195b;color:#fff;margin-bottom:12px}
.opt .what{font-size:17px;line-height:1.5;color:#232a33}
.opt .for{margin-top:14px;font-size:16px;line-height:1.5;color:#3d4753}
.opt .for b{color:#080808}
.col-lab{font-size:14px;font-weight:700;color:#5f6b78;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px}
.pros{font-size:16px;line-height:1.5;color:#232a33}
.pros li{margin:0 0 8px 18px}
.pros .p::marker{color:#1f7a3a}
.pros .m::marker{color:#c42b1c}
.pros h3{font-size:15px;margin:0 0 6px;color:#5f6b78;text-transform:uppercase;letter-spacing:.06em}
/* popup */
.pp{--bg:#fff;--tx:#080808;--mu:#5f6b78;--bd:#e2e8ef;--tile:#f3f5f8;--pri:#a3195b;--ok:#2f7a3a;--sh:0 12px 32px rgb(16 24 40/14%);
  width:360px;background:var(--bg);color:var(--tx);border-radius:12px;box-shadow:var(--sh);border:1px solid var(--bd);position:relative;overflow:hidden;font-size:14px}
.pp.dk{--bg:#15191f;--tx:#f3f5f8;--mu:#97a2b0;--bd:#2a313b;--tile:#1f252d;--pri:#cf86a9;--ok:#7bc98a;--sh:0 12px 32px rgb(0 0 0/45%)}
.pp-h{display:flex;align-items:center;height:52px;padding:0 10px 0 16px;border-bottom:1px solid var(--bd)}
.pp-h img{height:24px}
.pp-h .sp{flex:1}
.ib{width:32px;height:32px;display:grid;place-items:center;border-radius:8px;color:var(--tx);margin-left:4px;position:relative}
.ib.on{background:var(--tile)}
.mark{position:absolute;inset:-5px;border:2.5px solid #e0306f;border-radius:12px;pointer-events:none}
.pp-b{padding:16px}
.pp-b h4{font-size:17px;font-weight:700;margin-bottom:4px}
.site{display:flex;gap:6px;align-items:center;color:var(--mu);font-size:13px;margin-bottom:12px}
.card{display:flex;align-items:center;gap:12px;border:1px solid var(--bd);border-radius:12px;padding:10px 12px;margin-bottom:8px}
.card .t{width:38px;height:38px;border-radius:10px;background:var(--tile);display:grid;place-items:center}
.card .x{flex:1}.card b{display:block;font-weight:600;font-size:14px}.card small{color:var(--mu);font-size:12.5px}
.dest{display:flex;align-items:center;gap:8px;border:1px solid var(--bd);border-radius:12px;padding:10px 12px;font-size:13px;margin-top:4px}
.dest .l{margin-left:auto;color:var(--pri);text-decoration:underline;font-weight:600}
.hint{color:var(--mu);font-size:13px;margin-top:10px}
.pp-f{display:flex;align-items:center;gap:6px;border-top:1px solid var(--bd);padding:0 16px;height:44px;font-size:13px;color:var(--mu);position:relative}
.pp-f .r{margin-left:auto;display:flex;gap:6px;align-items:center}
.pp-f .ok{color:var(--ok)}
.pp-f .btn{display:flex;gap:6px;align-items:center;color:var(--tx);font-weight:600}
.ver{position:relative}
.menu{position:absolute;right:8px;top:46px;width:272px;background:var(--bg);border:1px solid var(--bd);border-radius:12px;box-shadow:var(--sh);padding:6px;z-index:2;font-size:14px}
.menu .lab{font-size:12px;color:var(--mu);padding:8px 10px 4px}
.menu .ws{display:flex;gap:10px;align-items:center;padding:6px 10px}
.menu .av{width:26px;height:26px;border-radius:8px;background:#fbf0f5;color:#a3195b;font-weight:700;display:grid;place-items:center;font-size:12px}
.dk .menu .av{background:#2a1a23;color:#cf86a9}
.menu .ws small{display:block;color:var(--mu);font-size:12px}
.menu .it{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:8px}
.menu .it.hl{background:var(--tile)}
.menu hr{border:0;border-top:1px solid var(--bd);margin:6px 0}
.menu .out{color:#c42b1c}.dk .menu .out{color:#f97066}
.menu .vline{color:var(--mu);font-size:12.5px;padding:6px 10px 4px;position:relative}
.dim{opacity:.35}
`;

const header = (dk, { gear, menuOpen, markGear, markMore }) => `
<div class="pp-h"><img src="${dk ? 'logo-tutoclick-compact-sombre.svg' : 'logo-tutoclick-compact.svg'}" alt=""><span class="sp"></span>
<span class="ib">${ic('circle-question-mark')}</span>
${gear ? `<span class="ib">${ic('settings')}${markGear ? '<span class="mark"></span>' : ''}</span>` : ''}
<span class="ib ${menuOpen ? 'on' : ''}">${ic('ellipsis')}${markMore ? '<span class="mark"></span>' : ''}</span></div>`;

const body = () => `
<div class="pp-b"><h4>Que voulez-vous capturer ?</h4>
<div class="site">${ic('globe', 14)} Sur ExempleCRM · app.example.com</div>
${[
  ['mouse-pointer-click', "Captures d'écran", 'Une image à chaque clic'],
  ['code', 'HTML', 'La page rejouée, nette partout'],
  ['video', 'Vidéo', "L'onglet filmé, avec votre voix"],
  ['box', 'Sandbox', 'Des pages libres à explorer'],
]
  .map(([i, t, s]) => `<div class="card"><span class="t">${ic(i)}</span><span class="x"><b>${t}</b><small>${s}</small></span>${ic('chevron-right', 16)}</div>`)
  .join('')}
<div class="dest">${ic('folder', 16)} Dans <b>Acme</b> · Nouvelle démo <span class="l">Changer</span></div>
<div class="hint">Un clic démarre la capture.</div></div>`;

const menu = (withVersion, markVer) => `
<div class="menu"><div class="lab">Espace de travail</div>
<div class="ws"><span class="av">A</span><span style="flex:1">Acme<small>1 membre · Propriétaire</small></span>${ic('check', 16)}</div><hr>
<div class="it">${ic('square-arrow-out-up-right', 16)} Ouvrir TutoClick</div>
<div class="it hl">${ic('settings', 16)} Réglages de capture</div>
<div class="it">${ic('circle-question-mark', 16)} Aide</div><hr>
<div class="it out">${ic('log-out', 16)} Se déconnecter</div>
${withVersion ? `<hr><div class="vline">Version 0.3.5${markVer ? '<span class="mark"></span>' : ''}</div>` : ''}</div>`;

const OPTS = [
  {
    key: 'A',
    reco: true,
    title: 'A · Engrenage en haut, version en bas à gauche',
    what: "Un bouton « Réglages » (l'engrenage) rejoint l'Aide et le menu, en haut. En bas à gauche, on lit le numéro de version.",
    forYou:
      "<b>Pour vous :</b> les Réglages sont toujours au même endroit, en un clic, comme dans la plupart des applications. Le numéro de version reste visible pour le support, sans gêner.",
    pros: ['Réglages en 1 clic, à un endroit connu', 'Version toujours lisible pour le support', 'Même icône partout pour « Réglages »'],
    cons: ['Une icône de plus en haut (3 au lieu de 2)'],
    pp: (dk) => header(dk, { gear: true, markGear: true }) + body() + `<div class="pp-f"><span class="ver">Version 0.3.5<span class="mark"></span></span><span class="r"><span class="ok">${ic('shield-check', 15)}</span> Données vérifiées</span></div>`,
  },
  {
    key: 'B',
    title: 'B · Tout dans le menu «&nbsp;⋯&nbsp;»',
    what: 'Le haut ne change pas. Les Réglages et la version sont rangés dans le menu « ⋯ ». Le bas ne garde que « Données vérifiées ».',
    forYou:
      "<b>Pour vous :</b> l'écran est le plus épuré des trois. En contrepartie, il faut ouvrir le menu pour trouver les Réglages ou lire la version : 2 clics au lieu de 1.",
    pros: ['Écran le plus calme', 'Aucun bouton ajouté'],
    cons: ['Réglages en 2 clics, moins faciles à trouver', 'Version cachée : le support doit guider l\'utilisateur'],
    pp: (dk) => header(dk, { gear: false, menuOpen: true, markMore: true }) + menu(true, true) + body() + `<div class="pp-f"><span class="r"><span class="ok">${ic('shield-check', 15)}</span> Données vérifiées</span></div>`,
  },
  {
    key: 'C',
    title: 'C · Comme aujourd\'hui, version ajoutée en bas à droite',
    what: 'Le bouton « Réglages » reste en bas à gauche, comme dans la version actuelle. Le numéro de version s\'ajoute en bas à droite, à côté de « Données vérifiées ».',
    forYou:
      "<b>Pour vous :</b> rien ne bouge pour ceux qui connaissent déjà l'extension. Le bas de la fenêtre devient un peu plus chargé, et les Réglages restent loin des autres boutons.",
    pros: ['Aucune habitude à changer', 'Réglages et version visibles'],
    cons: ['Bas de fenêtre chargé (3 éléments)', 'Réglages séparés de l\'Aide et du menu'],
    pp: (dk) => header(dk, { gear: false }) + body() + `<div class="pp-f"><span class="btn">${ic('sliders-horizontal', 16)} Réglages</span><span class="r"><span class="ver">v0.3.5<span class="mark"></span></span> · <span class="ok">${ic('shield-check', 15)}</span> Données vérifiées</span></div>`,
  },
];

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head><body>
<h1>Popup de l'extension : <em>où mettre la version et les Réglages ?</em></h1>
<p class="lead">Trois façons de ranger deux petites choses : le bouton qui ouvre les Réglages de capture, et le numéro de version de l'extension (utile quand on écrit au support). Le reste de la fenêtre ne change pas. Les cadres roses montrent ce qui bouge.</p>
<div class="reco">${ic('sparkles', 20)} Notre recommandation : option A. Les Réglages sont trouvés du premier coup, et la version reste lisible.</div>
${OPTS.map(
  (o) => `<section class="opt ${o.reco ? 'is-reco' : ''}">
  <div>${o.reco ? '<span class="badge">Recommandée</span>' : ''}<h2>${o.title}</h2><p class="what">${o.what}</p><p class="for">${o.forYou}</p></div>
  <div><div class="col-lab">Thème clair</div><div class="pp">${o.pp(false)}</div></div>
  <div><div class="col-lab">Thème sombre</div><div class="pp dk">${o.pp(true)}</div></div>
  <div class="pros"><h3>Avantages</h3><ul>${o.pros.map((p) => `<li class="p">${p}</li>`).join('')}</ul><h3 style="margin-top:14px">Limites</h3><ul>${o.cons.map((p) => `<li class="m">${p}</li>`).join('')}</ul></div>
</section>`,
).join('')}
</body></html>`;
fs.writeFileSync('popup.html', html);
