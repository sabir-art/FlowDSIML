/**
 * Lisibilité d'un texte sous un masque, du petit au très grand (14 à 96 px), avec du vrai texte (police du
 * système, chiffres et lettres). Le vrai code est exécuté dans un vrai navigateur.
 *  1. Masques incrustés : vidéo à l'envoi (lib/videoBurn.ts) et captures d'écran (lib/burn.ts). Zone au plus
 *     juste, zone plus haute, zone plus large.
 *  2. Vidéo, masquage en direct (lib/liveCover.ts) : la règle CSS posée sur un vrai élément de page. L'élément
 *     doit être un aplat uni (aucun écart entre ses pixels).
 * Deux mesures par cas :
 *  - ressemblance avec le texte d'origine (corrélation de l'image nette avec ce que le texte change dans l'image
 *    masquée, de -1 à 1) ;
 *  - lecture : chaque caractère masqué est comparé aux 33 caractères possibles passés par le même masque, à la
 *    même place, et on compte ceux qui sont retrouvés (au hasard : 3 %).
 * Seuils : ressemblance 0,30 au plus, lecture 15 % au plus. Témoin : sans masque, le même lecteur doit retrouver
 * au moins 90 % des caractères.
 * Usage : node e2e/masque-lisibilite.e2e.cjs (QUOI=captures ou QUOI=video pour une seule partie)
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { realpathSync } = require('node:fs');
// esbuild : celui de vite (dépendance de wxt), sans dépendance de plus
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(join(realpathSync(join(__dirname, '../node_modules/wxt')), '../vite'))],
  }),
);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const RESSEMBLANCE = 0.3;
const LECTURE = 0.15;
const TAILLES = [14, 20, 28, 40, 64, 96];
const lib = (fichier, nom) =>
  buildSync({
    entryPoints: [join(__dirname, '../lib', fichier)],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: nom,
    target: 'chrome120',
  }).outputFiles[0].text;

/** Outils de mesure, joués dans la page. */
const OUTILS = () => {
  const GLYPHS = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ';
  /** Suite de caractères fixée par `graine` (pas de hasard : le test rend toujours la même chose). */
  const texte = (n, graine) => {
    let s = '';
    let x = graine;
    for (let i = 0; i < n; i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      s += GLYPHS[(x >> 8) % GLYPHS.length];
    }
    return s;
  };
  /** Niveaux de gris de la boîte `b` d'un canvas. */
  const gris = (c, b) => {
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(b.x, b.y, b.w, b.h).data;
    const o = new Float32Array(b.w * b.h);
    for (let i = 0; i < o.length; i++) o[i] = d[i * 4];
    return o;
  };
  /** Corrélation de deux images de même taille, moyennes retirées. */
  const correlation = (a, b) => {
    let ma = 0;
    let mb = 0;
    for (let i = 0; i < a.length; i++) {
      ma += a[i];
      mb += b[i];
    }
    ma /= a.length;
    mb /= a.length;
    let sab = 0;
    let saa = 0;
    let sbb = 0;
    for (let i = 0; i < a.length; i++) {
      const x = a[i] - ma;
      const y = b[i] - mb;
      sab += x * y;
      saa += x * x;
      sbb += y * y;
    }
    return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
  };
  /** Part des cases retrouvées : chaque case est attribuée au gabarit qui lui ressemble le plus. */
  const lecture = (cases, gabarits, attendu) => {
    let bons = 0;
    cases.forEach((cell, i) => {
      let best = '';
      let score = -2;
      for (const ch of GLYPHS) {
        const s = correlation(cell, gabarits[ch]);
        if (s > score) {
          score = s;
          best = ch;
        }
      }
      if (best === attendu[i]) bons++;
    });
    return bons / cases.length;
  };
  window.M = { GLYPHS, texte, gris, correlation, lecture };
};

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  await p.setContent('<!doctype html><title>banc</title><body style="margin:0;background:#fff"></body>');
  await p.addScriptTag({ content: lib('videoBurn.ts', 'Video') });
  await p.addScriptTag({ content: lib('burn.ts', 'Capture') });
  await p.addScriptTag({ content: lib('liveCover.ts', 'Live') });
  await p.evaluate(OUTILS);

  // ===== 1. Masques incrustés : vidéo (lib/videoBurn.ts), puis captures d'écran (lib/burn.ts) =====
  /** Joué dans la page : mesure un masque incrusté (`quoi` : 'video' ou 'image') sur des textes de `tailles`. */
  const incruste = async ([quoi, tailles, nMin]) => {
    const { GLYPHS, texte, gris, correlation, lecture } = window.M;
    const W = 1240;
    const H = 340;
    const X0 = 140;
    const Y0 = 110;
    /** Image : `str` en noir sur blanc, décalé de `decalage` pixels ; avance d'un caractère et boîte du texte. */
    const image = (str, px, decalage = 0) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#111';
      g.font = `600 ${px}px monospace`;
      g.textBaseline = 'top';
      g.fillText(str, X0 + decalage, Y0);
      const avance = g.measureText('0').width;
      return {
        c,
        avance,
        boite: {
          x: X0,
          y: Y0 - Math.round(px * 0.1),
          w: Math.ceil(avance * str.length),
          h: Math.round(px * 1.2),
        },
      };
    };
    /** L'image puis son masque sur la zone `rel`, par le vrai code. */
    const masquer = async (src, rel) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (quoi === 'net') {
        // Témoin : aucun masque
        g.drawImage(src, 0, 0);
        return c;
      }
      if (quoi === 'video') {
        g.drawImage(src, 0, 0);
        window.Video.coverRect(g, rel, W, H);
        return c;
      }
      const png = await new Promise((res) => src.toBlob(res, 'image/png'));
      const { blob } = await window.Capture.burnBlurs(png, [rel], 1);
      g.drawImage(await createImageBitmap(blob), 0, 0);
      return c;
    };
    const out = [];
    for (const px of tailles) {
      // Plusieurs lignes de texte par taille, pour lire au moins `nMin` caractères (un grand texte tient peu
      // de caractères sur une ligne)
      const parLigne = Math.min(24, Math.floor(900 / (px * 0.62)));
      const lignes = [];
      for (let k = 0; lignes.join('').length < nMin; k++) lignes.push(texte(parLigne, px * 31 + k));
      const zonesDe = (bt) => ({
        'au plus juste': bt,
        'plus haute': { x: bt.x, y: bt.y - px, w: bt.w, h: bt.h + 2 * px },
        'plus large': { x: bt.x - px, y: bt.y, w: bt.w + 2 * px, h: bt.h },
      });
      for (const nom of ['au plus juste', 'plus haute', 'plus large']) {
        let lus = 0;
        let total = 0;
        let ressemblance = 0;
        for (const str of lignes) {
          const net = image(str, px);
          const bt = net.boite;
          const z = zonesDe(bt)[nom];
          const rel = { x: z.x / W, y: z.y / H, w: z.w / W, h: z.h / H };
          const masque = await masquer(net.c, rel);
          const sansTexte = await masquer(image('', px).c, rel);
          const largeur = Math.round(net.avance);
          const caseDe = (c, i) =>
            gris(c, { x: Math.round(bt.x + i * net.avance), y: bt.y, w: largeur, h: bt.h });
          // Lecture : chaque caractère seul, à la place de la case lue, passé par le même masque (les pavés ne
          // tombent pas au même endroit d'une case à l'autre). Pour la durée du test : la zone plus haute, aux
          // pavés plus gros, n'est lue que sur sa première ligne ; une capture d'écran (chaque essai encode une
          // image) n'est lue que sur la zone au plus juste, la plus exposée.
          if (quoi === 'image' ? nom === 'au plus juste' : nom !== 'plus haute' || str === lignes[0])
            for (let i = 0; i < str.length; i++) {
              const gabarits = {};
              for (const ch of GLYPHS)
                gabarits[ch] = caseDe(await masquer(image(ch, px, i * net.avance).c, rel), i);
              lus += lecture([caseDe(masque, i)], gabarits, str[i]);
              total++;
            }
          // Ressemblance : ce que le texte change dans l'image masquée. On retire le rendu du masque sur une
          // page sans texte (bords plus sombres d'un pavé, sans rapport avec le contenu). La pire ligne compte.
          const avec = gris(masque, bt);
          const sans = gris(sansTexte, bt);
          const r = correlation(
            gris(net.c, bt),
            avec.map((v, k) => v - sans[k]),
          );
          if (Math.abs(r) > Math.abs(ressemblance)) ressemblance = r;
        }
        out.push({ px, nom, ressemblance, lecture: total ? lus / total : null, lus, total });
      }
    }
    return out;
  };
  // Témoin : sans masque, le même lecteur doit retrouver le texte (sinon ses 0 % ne prouveraient rien)
  const temoin = await p.evaluate(incruste, ['net', TAILLES, 16]);
  // QUOI=captures ou QUOI=video limite le test à une partie (deux étapes en CI, pour la durée)
  const QUOI = process.env.QUOI || 'tout';
  const video = QUOI === 'captures' ? [] : await p.evaluate(incruste, ['video', TAILLES, 48]);
  // Captures d'écran : chaque essai encode une image, d'où moins de tailles
  const captures = QUOI === 'video' ? [] : await p.evaluate(incruste, ['image', [14, 40, 96], 24]);

  // ===== 2. Masquage en direct : un vrai élément de page, la règle CSS de lib/liveCover.ts =====
  const direct = [];
  for (const px of QUOI === 'captures' ? [] : TAILLES) {
    const n = Math.min(20, Math.floor(1000 / (px * 0.62)));
    const geo = await p.evaluate(
      ([px, n]) => {
        const { GLYPHS, texte } = window.M;
        const str = texte(n, px + 1);
        const marge = 3 * px + 24;
        document.body.innerHTML =
          `<style>${window.Live.coverCss('data-masque')}` +
          `.l{font:600 ${px}px monospace;color:#111;white-space:pre;line-height:1.2;display:block;margin:${marge}px;width:max-content}` +
          `.g{display:inline-block;margin-right:${marge}px}</style>` +
          `<span class="l" id="net">${str}</span>` +
          `<span class="l" id="masque"><b style="font-weight:600">${str}</b></span>` +
          // Gabarits : chaque caractère masqué seul, sur deux lignes
          `<div class="l" id="gab">${[...GLYPHS].map((ch, i) => `<span class="g" data-g="${ch}">${ch}</span>${i === 16 ? '<br><br>' : ''}`).join('')}</div>`;
        const poser = (el) => el.setAttribute('data-masque', '');
        const cible = document.getElementById('masque');
        poser(cible);
        document.querySelectorAll('.g').forEach(poser);
        const boite = (el) => {
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        };
        return {
          str,
          force: getComputedStyle(cible).filter,
          net: boite(document.getElementById('net')),
          masque: boite(cible),
          gabarits: Object.fromEntries(
            [...document.querySelectorAll('.g')].map((g) => [g.dataset.g, boite(g)]),
          ),
          hauteur: document.documentElement.scrollHeight,
          largeur: document.documentElement.scrollWidth,
        };
      },
      [px, n],
    );
    await p.setViewportSize({ width: Math.max(1400, geo.largeur), height: Math.max(900, geo.hauteur) });
    const png = (await p.screenshot({ fullPage: true })).toString('base64');
    const m = await p.evaluate(
      async ([png, geo]) => {
        const { gris, correlation, lecture } = window.M;
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        c.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0);
        const n = geo.str.length;
        const avance = geo.masque.w / n;
        const largeur = Math.round(avance);
        const cases = [...geo.str].map((_, i) =>
          gris(c, { x: Math.round(geo.masque.x + i * avance), y: geo.masque.y, w: largeur, h: geo.masque.h }),
        );
        const gabarits = {};
        for (const [ch, g] of Object.entries(geo.gabarits))
          gabarits[ch] = gris(c, { x: g.x, y: g.y, w: largeur, h: geo.masque.h });
        const taille = { w: geo.net.w, h: geo.net.h };
        // Aplat : écart entre le pixel le plus clair et le plus sombre de l'élément masqué (bord d'un pixel exclu)
        const dedans = gris(c, {
          x: geo.masque.x + 1,
          y: geo.masque.y + 1,
          w: geo.masque.w - 2,
          h: geo.masque.h - 2,
        });
        let clair = 0;
        let sombre = 255;
        for (const v of dedans) {
          clair = Math.max(clair, v);
          sombre = Math.min(sombre, v);
        }
        return {
          ecart: clair - sombre,
          gris: dedans[0],
          ressemblance: correlation(
            gris(c, { ...geo.net, ...taille }),
            gris(c, { ...geo.masque, ...taille }),
          ),
          lecture: lecture(cases, gabarits, geo.str),
        };
      },
      [png, geo],
    );
    direct.push({ px, force: geo.force, ...m });
  }
  await b.close();

  const pct = (x) => `${Math.round(x * 100)} %`;
  const r2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  for (const m of temoin.filter((x) => x.nom === 'au plus juste'))
    ok(
      m.lecture >= 0.9 && m.ressemblance >= 0.9,
      `témoin sans masque, texte de ${m.px} px : le lecteur retrouve ${pct(m.lecture)} des caractères (ressemblance ${r2(m.ressemblance)})`,
    );
  for (const m of captures) {
    ok(
      Math.abs(m.ressemblance) <= RESSEMBLANCE,
      `capture d’écran, texte de ${m.px} px, zone ${m.nom} : ressemblance ${r2(m.ressemblance)}`,
    );
    if (m.lecture !== null)
      ok(
        m.lecture <= LECTURE,
        `capture d’écran, texte de ${m.px} px, zone ${m.nom} : ${pct(m.lecture)} des caractères retrouvés (${m.lus} sur ${m.total})`,
      );
  }
  for (const m of video) {
    ok(
      Math.abs(m.ressemblance) <= RESSEMBLANCE,
      `vidéo, masque incrusté, texte de ${m.px} px, zone ${m.nom} : ressemblance ${r2(m.ressemblance)}`,
    );
    ok(
      m.lecture <= LECTURE,
      `vidéo, masque incrusté, texte de ${m.px} px, zone ${m.nom} : ${pct(m.lecture)} des caractères retrouvés (${m.lus} sur ${m.total})`,
    );
  }
  for (const m of direct) {
    ok(
      m.ecart === 0 && m.gris === 143,
      `masquage en direct, texte de ${m.px} px : aplat uni, du gris des masques (écart entre pixels : ${m.ecart}, gris ${m.gris})`,
    );
    ok(
      Math.abs(m.ressemblance) <= RESSEMBLANCE,
      `masquage en direct, texte de ${m.px} px (${m.force}) : ressemblance ${r2(m.ressemblance)}`,
    );
    ok(
      m.lecture <= LECTURE,
      `masquage en direct, texte de ${m.px} px : ${pct(m.lecture)} des caractères retrouvés`,
    );
  }
})();
