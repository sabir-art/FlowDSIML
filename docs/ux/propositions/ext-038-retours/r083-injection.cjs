// Planches r083 et r082, injectées dans la vraie page html-review de l'extension (données fictives).
// r083 : « Vérifier avant l'envoi » en mots simples. r082 : « Envoyer » montre un chargement dès le clic.
const I = require('./icones.json');

module.exports = async (v) =>
  v.evaluate((I) => {
    const nb = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
    document.querySelector('#intro').textContent =
      'Voici ce que contient votre démo, et ce que TutoClick a changé pour qu’elle se comporte comme le site sans rien publier de réel. Vous n’avez rien à faire, sauf si vous voulez garder un élément.';
    // Type : « Démo HTML »
    for (const b of document.querySelectorAll('#kind [role=radio], #kind button'))
      if (/Démo guidée/.test(b.textContent)) b.textContent = 'Démo HTML';
    // Bilan : chiffre, nom simple, une ligne d'explication
    const tiles = [
      [8, 'pages', 'copiées telles que vous les avez vues'],
      [840, 'scripts', 'gardés et rejoués\u00a0: menus et onglets réagissent comme sur le site'],
      [356, 'données personnelles', 'remplacées par des données fictives, pour ne pas les publier'],
    ];
    const sb = document.querySelector('#sumbar');
    sb.innerHTML = tiles
      .map(
        ([n, l, d]) =>
          '<div class="xs"><dt class="xs-n"><b>' + nb(n) + '</b>\u00a0<span class="xs-l">' + l +
          '</span></dt><dd class="xs-d">' + d + '</dd></div>',
      )
      .join('');
    const st = document.createElement('style');
    st.textContent =
      '.xs{display:grid;gap:4px;align-content:start}.xs-n{margin:0;color:var(--fd-color-text,inherit)}' +
      '.xs-n b{font-size:24px;font-weight:700}.xs-l{font-size:15px;font-weight:600}' +
      '.sumbar .xs-d{margin:0;font-size:13px;font-weight:400;line-height:1.45;color:var(--fd-color-text-muted,#5b6472)}';
    document.head.append(st);
    // Groupes : titres et sous-titres en mots simples, chiffres du cas du propriétaire
    const g = (id) => document.querySelector('#gt-' + id)?.closest('section.grp');
    const set = (id, title, sub, n) => {
      const s = g(id);
      if (!s) return;
      s.querySelector('h2').textContent = title;
      s.querySelector('.tx .mu').textContent = sub;
      if (n != null) s.querySelector('.cnt').textContent = nb(n);
    };
    set('pages', 'Pages copiées', 'Prêtes à l’envoi', 8);
    set('pii', 'Données personnelles remplacées', 'Noms, e-mails, numéros… remplacés par des données fictives', 356);
    set('forms', 'Formulaires', 'Ils se remplissent comme sur le site\u00a0; l’envoi est simulé, rien ne part', 1);
    set('frames', 'Contenus d’autres sites', 'Vidéos, cartes, discussions intégrées\u00a0: un encadré les remplace dans la démo', 44);
    set('externalLinks', 'Liens vers d’autres sites', 'Visibles, mais ils ne s’ouvrent pas\u00a0: le visiteur reste dans la démo', 704);
    // Nouveau groupe « Réponses du site », après Données personnelles
    const forms = g('forms');
    const pii = g('pii');
    if (forms && pii) {
      const r = forms.cloneNode(true);
      r.querySelector('h2').id = 'gt-responses';
      r.querySelector('h2').textContent = 'Réponses du site';
      r.querySelector('.tx .mu').textContent =
        'Ce que le site a répondu pendant la capture (listes, résultats), rejoué dans la démo';
      r.querySelector('.cnt').textContent = '8';
      r.querySelector('.gi').innerHTML = I['repeat-2'];
      for (const b of r.querySelectorAll('button'))
        b.setAttribute('aria-label', b.textContent.trim() + '\u00a0: Réponses du site');
      pii.after(r);
    }
  }, I);

module.exports.r082 = async (v) =>
  v.evaluate((I) => {
    const b = document.querySelector('#send');
    b.disabled = false;
    b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-busy', 'true');
    b.innerHTML = '<span class="xspin">' + I['loader-circle'] + '</span>Préparation…';
    const st = document.createElement('style');
    st.textContent =
      '.xspin{display:inline-flex;margin-right:8px}.xspin svg{width:16px;height:16px}' +
      '#send[aria-busy=true]{opacity:.85;cursor:progress}';
    document.head.append(st);
    document.querySelector('#progress').textContent = 'Préparation de l’envoi…';
  }, I);

// r076 (option) : pages qui demandent une connexion, repérées dès la capture.
module.exports.r076 = async (v) =>
  v.evaluate((I) => {
    const note = document.querySelector('#note');
    note.hidden = false;
    note.className = 'note xlog';
    note.innerHTML =
      '<span class="xli">' + I['circle-alert'] + '</span><span><b>2 pages demandent une connexion</b>' +
      '<small>Sans votre session, le site renverrait vers sa page de connexion. Ces pages sont envoyées en copie fixe\u00a0: elles s’affichent telles que vous les avez vues, sans menus ni onglets animés.</small></span>';
    const st = document.createElement('style');
    st.textContent =
      '.note.xlog{display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border-radius:12px;background:var(--fd-color-info-soft,#e1eff9);color:var(--fd-color-text,#1f1d24);margin:0 0 16px}' +
      '.xli{display:inline-flex;color:var(--fd-color-info,#1f6fa8)}.xli svg{width:18px;height:18px}' +
      '.note.xlog b{display:block;font-size:14px;font-weight:600}.note.xlog small{display:block;font-size:13px;line-height:1.45;color:var(--fd-color-text-muted,#5b6472)}' +
      '@media (prefers-color-scheme: dark){.note.xlog{background:#152b3b;color:#eceef3}.xli{color:#78b8e8}.note.xlog small{color:#a3aab8}}';
    document.head.append(st);
  }, I);
