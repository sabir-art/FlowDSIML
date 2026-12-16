// Planches r078 (démarrage), r077 (capture en cours) et r079 (changement dans la page, saisie, clic sans effet),
// injectées dans le vrai popup et la vraie barre de capture de l'extension (données fictives).
const I = require('./icones.json');

const POPUP_CSS = `
.xr{display:grid;gap:12px;padding:16px 12px}
.xr-ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--fd-color-surface-sunken,#f1f3f6);color:var(--fd-color-text,#1f1d24)}
.xr-ic.warn{background:#fdf0dc;color:#9a5b00}
.xr-ic svg{width:20px;height:20px}
.xr h2{margin:0;font:600 16px/1.35 var(--fd-font-sans);color:var(--fd-color-text)}
.xr p{margin:0;font:400 13px/1.5 var(--fd-font-sans);color:var(--fd-color-text-muted)}
.xr ol{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.xr li{display:grid;grid-template-columns:22px 1fr;gap:8px;align-items:start;font:400 13px/1.45 var(--fd-font-sans);color:var(--fd-color-text)}
.xr li b{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--fd-color-primary);color:#fff;font-size:12px}
.xr li.done b{background:var(--fd-color-success,#2f7d32)}
.xr .xr-btns{display:grid;gap:8px}
.xr .btn{width:100%;justify-content:center}
.xr small{font:400 12px/1.45 var(--fd-font-sans);color:var(--fd-color-text-muted)}
.xspin svg{width:16px;height:16px;animation:none}
@media (prefers-color-scheme: dark){.xr-ic{background:#22252e;color:#eceef3}.xr-ic.warn{background:#3a2a12;color:#f0b35a}}
`;

function popupCard(p, html, foot) {
  return p.evaluate(
    ([css, html, foot]) => {
      if (!document.getElementById('xr-css')) {
        const st = document.createElement('style');
        st.id = 'xr-css';
        st.textContent = css;
        document.head.append(st);
      }
      const main = document.querySelector('main.pp');
      const header = main.querySelector('header');
      for (const el of main.children) if (el !== header && el.id !== 'xr') el.hidden = true;
      let box = document.getElementById('xr');
      if (!box) {
        box = document.createElement('section');
        box.id = 'xr';
        box.className = 'xr';
        header.after(box);
      }
      box.hidden = false;
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-labelledby', 'xr-t');
      box.innerHTML = html;
      let f = document.getElementById('xr-foot');
      if (!f) {
        f = document.createElement('footer');
        f.id = 'xr-foot';
        f.className = 'ppf';
        main.append(f);
      }
      f.hidden = !foot;
      f.innerHTML = foot || '';
    },
    [POPUP_CSS, html, foot],
  );
}

// r078 A : premier clic sur « Démarrer », l'autorisation des sites manque. Un seul encart, qui dit que rien n'a
// démarré, pourquoi, et ce qui va se passer ; après « Autoriser » dans Chrome, la capture démarre seule.
module.exports.r078a = (p) =>
  popupCard(
    p,
    `<span class="xr-ic warn">${I['shield-check']}</span>
     <h2 id="xr-t">La capture n’a pas encore démarré</h2>
     <p>Pour suivre vos clics quand vous changez de page, Chrome doit autoriser TutoClick à lire les pages de ce site.</p>
     <ol>
       <li><b>1</b><span>Cliquez sur «&nbsp;Continuer&nbsp;», puis sur «&nbsp;Autoriser&nbsp;» dans la fenêtre de Chrome.</span></li>
       <li><b>2</b><span>La capture démarre toute seule. Vous n’avez pas à recliquer sur «&nbsp;Démarrer&nbsp;».</span></li>
     </ol>
     <div class="xr-btns">
       <button type="button" class="btn btn-primary">Continuer</button>
       <button type="button" class="btn">Capturer seulement cette page</button>
     </div>
     <small>Rien n’est lu en dehors d’une capture, et rien n’est envoyé avant votre vérification.</small>`,
  );

// r078 B : Chrome a refusé (ou la fenêtre de Chrome a été fermée).
module.exports.r078b = (p) =>
  popupCard(
    p,
    `<span class="xr-ic warn">${I['circle-alert']}</span>
     <h2 id="xr-t">Chrome n’a pas donné l’autorisation</h2>
     <p>La capture n’a pas démarré. Vous pouvez la démarrer quand même : elle restera sur cette page et ne suivra pas les autres pages du site.</p>
     <div class="xr-btns">
       <button type="button" class="btn btn-primary">Démarrer sur cette page</button>
       <button type="button" class="btn">Redemander l’autorisation</button>
     </div>`,
  );

// r078 C : autorisation accordée, la capture démarre (bouton en chargement, puis le popup se ferme).
module.exports.r078c = (p) =>
  popupCard(
    p,
    `<span class="xr-ic">${I['circle-check']}</span>
     <h2 id="xr-t">Autorisation accordée</h2>
     <ol>
       <li class="done"><b>✓</b><span>Chrome a autorisé TutoClick sur ce site.</span></li>
       <li><b>2</b><span>La capture démarre…</span></li>
     </ol>`,
    `<button type="button" class="btn btn-primary mv-start" aria-busy="true" aria-disabled="true" style="width:100%;justify-content:center;opacity:.85"><span class="xspin" style="display:inline-flex;margin-right:8px">${I['loader-circle']}</span>Démarrage…</button>`,
  );

const BAR_CSS = `
.xbusy,.xready{display:inline-flex;align-items:center;gap:6px;font:500 13px/1 var(--fd-font-sans,system-ui);border-radius:999px;padding:6px 10px}
.xbusy{background:#fdf0dc;color:#7a4700}
.xready{background:#e3f2e1;color:#1e5d22}
.xbusy svg,.xready svg{width:14px;height:14px}
.cap[aria-disabled=true]{opacity:.5}
.card .tx small{display:block;margin-top:2px;font:400 12px/1.4 var(--fd-font-sans,system-ui);opacity:.8}
.card.xinfo .th{background:transparent}
.toast.xt{display:flex!important;align-items:center;gap:10px;text-align:left;padding:10px 14px;max-width:420px}
.toast.xt b{display:block;font:600 13px/1.3 var(--fd-font-sans,system-ui)}
.toast.xt small{display:block;font:400 12px/1.4 var(--fd-font-sans,system-ui);opacity:.85}
.xtl{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;flex:none}
.xtl svg{width:16px;height:16px}
.xbusy2{background:#fdf0dc;color:#9a5b00}
.xok2{background:#e3f2e1;color:#2f7d32}
.card .tx small{white-space:normal!important;max-width:300px;overflow:visible!important;text-overflow:clip!important}
.xadd{border:0;background:transparent;color:#a3195b;font:600 13px var(--fd-font-sans,system-ui);cursor:pointer;padding:6px 8px}
`;

function bar(page, fn, arg) {
  return page.evaluate(
    ([css, I, fnSrc, arg]) => {
      const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot);
      const r = host.shadowRoot;
      if (!r.getElementById('xb-css')) {
        const st = document.createElement('style');
        st.id = 'xb-css';
        st.textContent = css;
        r.append(st);
      }
      // eslint-disable-next-line no-new-func
      new Function('r', 'I', 'arg', fnSrc)(r, I, arg);
    },
    [BAR_CSS, I, fn, arg],
  );
}

// r077 : la bulle au-dessus de la barre reste affichée tant que la page se capture (à la première page et après
// « Ajouter cette page »), avec un indicateur ; puis « Prête » 3 s. « Ajouter cette page » est indisponible pendant ce temps.
module.exports.r077 = (page, kind) =>
  bar(
    page,
    `const t = r.querySelector('.toast'); const cap = r.querySelector('.cap'); const dot = r.querySelector('.dot');
     r.querySelector('.card').hidden = true; t.hidden = false; t.className = 'toast xt';
     if (arg === 'busy' || arg === 'busy-add') {
       t.innerHTML = '<span class="xtl xbusy2">' + I['loader-circle'] + '</span><span><b>' + (arg === 'busy' ? 'Capture de la page…' : 'Ajout de la page…') + '</b><small>Attendez la fin avant de cliquer, saisir ou changer de page.</small></span>';
       cap.setAttribute('aria-disabled','true'); dot.style.background = '#c77700';
       if (arg === 'busy') r.querySelector('.pill').textContent = '0 page';
     } else {
       t.innerHTML = '<span class="xtl xok2">' + I['circle-check'] + '</span><span><b>Prête</b><small>Cliquez, saisissez ou changez de page.</small></span>';
       cap.removeAttribute('aria-disabled'); dot.style.background = '';
       r.querySelector('.pill').textContent = '1 page';
     }`,
    kind,
  );

// r079 : cartes d'étape. « change » : un clic qui change l'écran sans changer d'adresse ; « saisie » : une saisie ;
// « vide » : un clic qui ne change rien, sans étape, avec « Ajouter quand même ».
module.exports.r079 = (page, kind) =>
  bar(
    page,
    `const c = r.querySelector('.card'); c.hidden = false; c.classList.remove('xinfo');
     { const t = r.querySelector('.toast'); t.className = 'toast'; t.hidden = true; }
     r.querySelector('.dot').style.background = ''; r.querySelector('.cap').removeAttribute('aria-disabled');
     const b = c.querySelector('.tx b'), s = c.querySelector('.tx small'), u = c.querySelector('.undo');
     const note = r.querySelector('.mnote'); note.className = 'note mnote'; note.textContent = 'Chaque clic devient une étape';
     u.hidden = false; const old = c.querySelector('.xadd'); if (old) old.remove();
     if (arg === 'change') { b.textContent = 'Étape 3 capturée'; s.hidden = false; s.textContent = 'Clic sur «\u202fImage\u202f»\u00a0: l’écran a changé'; }
     if (arg === 'saisie') { b.textContent = 'Étape 4 capturée'; s.hidden = false; s.textContent = 'Saisie «\u202fsong\u202f» dans «\u202fRechercher\u202f»'; }
     if (arg === 'vide') {
       c.classList.add('xinfo'); b.textContent = 'Ce clic n’a rien changé'; s.hidden = false; s.textContent = 'Aucune étape ajoutée';
       c.querySelector('.th').innerHTML = I['mouse-pointer-click']; u.hidden = true;
       const a = document.createElement('button'); a.type = 'button'; a.className = 'xadd'; a.textContent = 'Ajouter quand même'; c.append(a);
     }`,
    kind,
  );
