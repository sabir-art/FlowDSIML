// Maquettes de livraison (brouillon) : popup option A et orbe option A, clair et sombre
const fs = require('fs');
const I = require('./icons.json');
const ic = (n, s = 18, sw = 2) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const base = `
@font-face{font-family:'PJS';src:url(plus-jakarta-sans-fr-wght.woff2) format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0}
body{font-family:'PJS',sans-serif;background:#eef1f5;color:#080808;padding:48px 56px 56px;width:1856px}
.draft{display:inline-block;font-size:15px;font-weight:700;padding:6px 12px;border-radius:8px;background:#fff4d6;color:#7a4b00;border:1px solid #f0c96a;margin-bottom:14px}
h1{font-size:40px;font-weight:800;letter-spacing:-.02em}
.lead{font-size:18px;color:#3d4753;margin:10px 0 26px;max-width:1500px;line-height:1.5}
.row{background:#fff;border-radius:16px;padding:24px 28px;margin-bottom:20px}
.row h2{font-size:22px;font-weight:800;margin-bottom:4px}
.row .sub{font-size:15px;color:#3d4753;margin-bottom:16px;line-height:1.45}
.grid{display:flex;gap:28px;align-items:flex-start;flex-wrap:wrap}
.cell .lab{font-size:13px;font-weight:700;color:#5f6b78;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px}
.note{font-size:13.5px;color:#3d4753;margin-top:8px;max-width:360px;line-height:1.45}
.k{display:inline-block;font:600 12px/1 'PJS';border:1px solid #c9d1db;border-bottom-width:2px;border-radius:5px;padding:3px 6px;background:#f8fafc;color:#232a33}
`;

/* ---------- Popup ---------- */
const ppCss = `
.pp{--bg:#fff;--tx:#080808;--mu:#5f6b78;--bd:#e2e8ef;--tile:#f3f5f8;--hov:#eef1f5;--pri:#a3195b;--fo:#a3195b;--ok:#2f7a3a;--sh:0 12px 32px rgb(16 24 40/14%);
  width:360px;background:var(--bg);color:var(--tx);border-radius:12px;box-shadow:var(--sh);border:1px solid var(--bd);position:relative;font-size:14px}
.pp.dk{--bg:#15191f;--tx:#f3f5f8;--mu:#97a2b0;--bd:#2a313b;--tile:#1f252d;--hov:#232a33;--pri:#cf86a9;--fo:#cf86a9;--ok:#7bc98a;--sh:0 12px 32px rgb(0 0 0/45%)}
.pp-h{display:flex;align-items:center;height:52px;padding:0 10px 0 16px;border-bottom:1px solid var(--bd)}
.pp-h img{height:24px}.pp-h .sp{flex:1}
.ib{width:32px;height:32px;display:grid;place-items:center;border-radius:8px;margin-left:4px;position:relative}
.ib.on{background:var(--hov)}
.ib.fi{box-shadow:inset 0 0 0 2px var(--fo)}
.ib.ring{outline:2px solid var(--fo);outline-offset:2px}
.tip{position:absolute;top:40px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#141311;color:#fff;font-size:12px;padding:5px 8px;border-radius:6px;z-index:3}
.pp-b{padding:16px}
.pp-b h4{font-size:17px;font-weight:700;margin-bottom:4px}
.site{display:flex;gap:6px;align-items:center;color:var(--mu);font-size:13px;margin-bottom:12px}
.card{display:flex;align-items:center;gap:12px;border:1px solid var(--bd);border-radius:12px;padding:10px 12px;margin-bottom:8px}
.card .t{width:38px;height:38px;border-radius:10px;background:var(--tile);display:grid;place-items:center}
.card .x{flex:1}.card b{display:block;font-weight:600}.card small{color:var(--mu);font-size:12.5px}
.pp-f{display:flex;align-items:center;gap:6px;border-top:1px solid var(--bd);padding:0 16px;height:44px;font-size:12px;color:var(--mu)}
.pp-f .r{margin-left:auto;display:flex;gap:6px;align-items:center;font-size:13px}.pp-f .ok{color:var(--ok)}
.set{padding:14px 16px}
.set .bk{display:flex;gap:8px;align-items:center;font-weight:700;font-size:16px;margin-bottom:12px}
.set .ln{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--bd);font-size:13.5px}
.sw{width:34px;height:20px;border-radius:999px;background:var(--pri);position:relative}.sw::after{content:'';position:absolute;right:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff}
.sw.off{background:var(--bd)}.sw.off::after{right:auto;left:2px}
.login{padding:22px 16px;text-align:center}
.login b{display:block;font-size:16px;margin-bottom:6px}.login p{color:var(--mu);font-size:13px;margin-bottom:14px}
.login .btn{display:inline-block;background:#a3195b;color:#fff;border-radius:10px;padding:10px 18px;font-weight:600}
.dk .login .btn{background:#cf86a9;color:#080808}
`;
const hdr = (dk, o = {}) => `<div class="pp-h"><img src="${dk ? 'logo-tutoclick-compact-sombre.svg' : 'logo-tutoclick-compact.svg'}" alt="">
<span class="sp"></span><span class="ib">${ic('circle-question-mark')}</span>
${o.noGear ? '' : `<span class="ib ${o.gearOn ? 'on' : ''} ${o.gearFocus || ''}">${ic('settings')}${o.tip ? '<span class="tip">Réglages de capture</span>' : ''}</span>`}
<span class="ib">${ic('ellipsis')}</span></div>`;
const home = () => `<div class="pp-b"><h4>Que voulez-vous capturer ?</h4><div class="site">${ic('globe', 14)} Sur ExempleCRM · app.example.com</div>
${[['mouse-pointer-click', "Captures d'écran", 'Une image à chaque clic'], ['code', 'HTML', 'La page rejouée, nette partout'], ['video', 'Vidéo', "L'onglet filmé, avec votre voix"]].map(([i, t, s]) => `<div class="card"><span class="t">${ic(i)}</span><span class="x"><b>${t}</b><small>${s}</small></span>${ic('chevron-right', 16)}</div>`).join('')}</div>`;
const foot = () => `<div class="pp-f">Version 0.3.6<span class="r"><span class="ok">${ic('shield-check', 15)}</span> Données vérifiées</span></div>`;
const settings = () => `<div class="set"><div class="bk">${ic('arrow-left', 18)} Réglages de capture</div>
<div class="ln">Rédaction automatique <span class="sw"></span></div><div class="ln">Apparence <span style="color:var(--mu)">Système · Clair · Sombre</span></div><div class="ln">Taille de l'onglet <span style="color:var(--mu)">Actuelle · Mobile</span></div></div>`;
const POPUP = [
  ['Accueil, au repos', (dk) => hdr(dk) + home() + foot(), 'Trois boutons en haut, dans cet ordre : Aide, Réglages, Plus d\'options. Version en bas à gauche.'],
  ['Focus clavier sur l\'engrenage', (dk) => hdr(dk, { gearFocus: 'fi', tip: true }) + home() + foot(), 'Trait intérieur de 2 px (bouton d\'icône, §11.4). L\'info-bulle « Réglages de capture » s\'ouvre aussi au focus.'],
  ['Réglages ouverts, focus sur l\'engrenage', (dk) => hdr(dk, { gearOn: true, gearFocus: 'ring' }) + settings() + foot(), 'Engrenage enfoncé (fond gris). Au focus, anneau extérieur, comme tout élément enfoncé (§11.4 amendé).'],
  ['Non connecté', (dk) => hdr(dk, { noGear: true }) + `<div class="login"><p style="font-size:14px;color:inherit">Connectez-vous à TutoClick pour capturer.</p><span class="btn">Se connecter</span></div>`, 'Pas d\'engrenage : il n\'y a rien à régler avant la connexion. Pas de pied de version non plus.'],
];
const popupHtml = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${ppCss}</style></head><body>
<span class="draft">Brouillon, en attente de décision du propriétaire</span>
<h1>Popup de l'extension, option A : maquette de livraison</h1>
<p class="lead">Les 4 états à livrer, en clair puis en sombre. Clavier : <span class="k">Tab</span> va de l'Aide aux Réglages puis au menu ; <span class="k">Entrée</span> ou <span class="k">Espace</span> ouvre les Réglages ; <span class="k">Échap</span> ou la flèche « ← » revient à l'accueil et rend le focus à l'engrenage. Aucune animation ajoutée.</p>
${['clair', 'sombre'].map((th) => `<div class="row"><h2>Thème ${th}</h2><div class="grid">${POPUP.map(([l, f, n]) => `<div class="cell"><div class="lab">${l}</div><div class="pp ${th === 'sombre' ? 'dk' : ''}">${f(th === 'sombre')}</div><p class="note">${n}</p></div>`).join('')}</div></div>`).join('')}
</body></html>`;
fs.writeFileSync('livraison-popup.html', popupHtml);

/* ---------- Orbe ---------- */
const orbCss = `
.pn{--bg:#fff;--tx:#080808;--mu:#5f6b78;--bd:#e2e8ef;--tile:#f3f5f8;--pri:#a3195b;width:400px;background:var(--bg);color:var(--tx);border:1px solid var(--bd);border-radius:14px;padding:16px;position:relative;font-size:14px;min-height:236px}
.pn.dk{--bg:#15191f;--tx:#f3f5f8;--mu:#97a2b0;--bd:#2a313b;--tile:#1f252d;--pri:#cf86a9}
.pn .hd{display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:12px}
.pn .orbw{width:84px;height:84px;margin:6px auto 8px;position:relative}
.pn .orbw img{width:100%;height:100%}
.pn .orbw.mv img{transform:translate(10px,-4px) rotate(-14deg)}
.pn .orbw.red img{filter:brightness(1.12) saturate(1.2)}
.pn .st{display:flex;justify-content:center;gap:8px;align-items:center;font-size:13.5px;color:var(--mu)}
.pn .st b{color:var(--tx)}
.bar{height:6px;border-radius:3px;background:var(--tile);margin:12px 0 6px;overflow:hidden}.bar i{display:block;height:100%;width:38%;background:var(--pri)}
.pn .tag{position:absolute;top:12px;right:12px;font-size:12px;font-weight:700;padding:3px 8px;border-radius:999px;background:var(--tile);color:var(--mu);display:flex;gap:5px;align-items:center}
.pn .steps{display:flex;gap:6px;justify-content:center;margin-top:10px}.pn .steps span{width:26px;height:6px;border-radius:3px;background:var(--tile)}.pn .steps span.d{background:var(--pri)}
`;
const orb = (src, cls = '') => `<div class="orbw ${cls}"><img src="${src}" alt=""></div>`;
const ORB = [
  ['Assistant · il réfléchit', (dk) => `<div class="hd">${ic('sparkles', 16)} Assistant</div>${orb('orbe-parole.png')}<div class="st"><b>Réponse en cours…</b></div>`, 'Avant : Réflexion, déjà livré.'],
  ['Assistant · il applique ses changements', (dk) => `<div class="hd">${ic('sparkles', 16)} Assistant</div><span class="tag">${ic('arrow-right-left', 12)} Mouvement</span>${orb('orbe-mouvement.png', 'mv')}<div class="st"><b>Traduction des textes…</b></div><div class="bar"><i></i></div>`, 'Nouveau : Mouvement tant qu\'une action tourne (texte existant agent.act.running.*), 0,6 s au moins, 4 s au plus par action.'],
  ['Voix off · « Générer toute la démo »', (dk) => `<div class="hd">${ic('audio-lines', 16)} Voix off</div><span class="tag">${ic('arrow-right-left', 12)} Mouvement</span>${orb('orbe-mouvement.png', 'mv')}<div class="st"><b>Génération de la voix off</b> · 3 sur 8 · environ 1 min</div><div class="steps"><span class="d"></span><span class="d"></span><span class="d"></span><span></span><span></span><span></span><span></span><span></span></div>`, 'Nouveau : Réflexion pendant une voix, Mouvement au passage à la suivante (0,6 s).'],
  ['Mouvement réduit', (dk) => `<div class="hd">${ic('audio-lines', 16)} Voix off</div><span class="tag">${ic('arrow-right-left', 12)} Mouvement</span>${orb('orbe-parole.png', 'red')}<div class="st"><b>Génération de la voix off</b> · 3 sur 8 · environ 1 min</div><div class="steps"><span class="d"></span><span class="d"></span><span class="d"></span><span></span><span></span><span></span><span></span><span></span></div>`, 'L\'orbe ne bouge pas : seul son éclairage change. Le texte, déjà annoncé aux lecteurs d\'écran, dit ce qui se passe.'],
];
const orbHtml = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${orbCss}</style></head><body>
<span class="draft">Brouillon, en attente de décision du propriétaire</span>
<h1>Orbe, option A : maquette de livraison</h1>
<p class="lead">Le lecteur est déjà livré (Mouvement au changement d'écran). L'option A ajoute deux moments : l'assistant qui applique ses changements, et la voix off qui génère toute la démo. La pastille « Mouvement » n'est qu'un repère de maquette, elle n'est pas affichée. Dans ces deux panneaux, l'orbe est décorative : le clavier ne s'y arrête pas, et les lecteurs d'écran entendent le texte d'état existant.</p>
${['clair', 'sombre'].map((th) => `<div class="row"><h2>Thème ${th}</h2><div class="grid">${ORB.map(([l, f, n]) => `<div class="cell"><div class="lab">${l}</div><div class="pn ${th === 'sombre' ? 'dk' : ''}">${f(th === 'sombre')}</div><p class="note">${n}</p></div>`).join('')}</div></div>`).join('')}
</body></html>`;
fs.writeFileSync('livraison-orbe.html', orbHtml);
