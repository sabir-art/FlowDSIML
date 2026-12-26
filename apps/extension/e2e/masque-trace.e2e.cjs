/**
 * Couverture des masques incrustés (vidéo : lib/videoBurn.ts ; captures d'écran : lib/burn.ts). Le vrai code est
 * exécuté dans un vrai navigateur, sur une image faite pour la mesure : un damier d'un pixel, noir et blanc. Une
 * zone couverte en entier ne garde aucun damier ; l'amplitude du damier qui resterait est donnée en niveaux
 * sur 255.
 *  1. Vidéo : zones aux quatre bords, aux coins, fines (6 px), grandes, image entière ; deux tailles d'image.
 *  2. Captures d'écran : les mêmes zones.
 *  3. Teinte : sur une page blanche, noire, ou un grand texte, la zone masquée reste dans le gris des masques.
 * Seuil : 1 niveau sur 255. Repères de la mesure : 255 sur le témoin sans masque, 57 sur le code d'avant la 0.4.14.
 * Usage : node e2e/masque-trace.e2e.cjs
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
const SEUIL = 1;
const lib = (fichier, nom) =>
  buildSync({
    entryPoints: [join(__dirname, '../lib', fichier)],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: nom,
    target: 'chrome120',
  }).outputFiles[0].text;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<!doctype html><title>banc</title><body></body>');
  await p.addScriptTag({ content: lib('videoBurn.ts', 'Video') });
  await p.addScriptTag({ content: lib('burn.ts', 'Image') });
  await p.addScriptTag({ content: lib('videoMasks.ts', 'Masks') });

  const mesures = await p.evaluate(async () => {
    // ===== Image de mesure : damier d'un pixel (0 ou 255) =====
    const damier = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const d = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const v = (x + y) % 2 ? 255 : 0;
          d.data.set([v, v, v, 255], (y * w + x) * 4);
        }
      g.putImageData(d, 0, 0);
      return c;
    };
    /**
     * Amplitude du damier dans la zone `b` (pixels), en niveaux sur 255 : 255 = original intact, 0 = aucun
     * reste. Mesurée ligne par ligne et colonne par colonne ; on garde la pire. Seul le détail au pixel compte :
     * chaque pixel est comparé à la moyenne de ses deux voisins, ce qui écarte les dégradés d'un flou ou d'une
     * mosaïque (ils ne viennent pas de l'original).
     */
    const trace = (data, w, b) => {
      const at = (x, y) => data[(y * w + x) * 4];
      let pire = 0;
      let ou = '';
      /** `lire(i)` : valeur du pixel de rang i de la bande ; `signe(i)` : sa case du damier. */
      const bande = (n, lire, signe, nom) => {
        if (n < 6) return;
        let s = 0;
        for (let i = 1; i < n - 1; i++) s += (lire(i) - (lire(i - 1) + lire(i + 1)) / 2) * signe(i);
        const t = Math.abs(s) / (n - 2);
        if (t > pire) {
          pire = t;
          ou = nom;
        }
      };
      for (let y = b.y; y < b.y + b.h; y++)
        bande(
          b.w,
          (i) => at(b.x + i, y),
          (i) => ((b.x + i + y) % 2 ? 1 : -1),
          `ligne ${y}`,
        );
      for (let x = b.x; x < b.x + b.w; x++)
        bande(
          b.h,
          (i) => at(x, b.y + i),
          (i) => ((x + b.y + i) % 2 ? 1 : -1),
          `colonne ${x}`,
        );
      return { niveaux: Math.round(pire * 10) / 10, ou };
    };
    // ===== Zones (fractions de l'image), pour une image w × h =====
    const zones = (w, h) => {
      const px = (x, y, zw, zh) => ({ x: x / w, y: y / h, w: zw / w, h: zh / h });
      return {
        'au milieu, grande': px(w / 4, h / 4, w / 2, h / 2),
        'au milieu, fine (6 px)': px(w / 4, h / 2, 200, 6),
        'bord haut': px(w / 4, 0, 240, 24),
        'bord haut, fine (6 px)': px(w / 4, 0, 240, 6),
        'bord bas': px(w / 4, h - 24, 240, 24),
        'bord bas, fine (6 px)': px(w / 4, h - 6, 240, 6),
        'bord gauche': px(0, h / 3, 120, 24),
        'bord gauche, fine (6 px de large)': px(0, h / 3, 6, 120),
        'bord droit': px(w - 120, h / 3, 120, 24),
        'bord droit, fine (6 px de large)': px(w - 6, h / 3, 6, 120),
        'coin haut gauche': px(0, 0, 160, 40),
        'coin bas droit': px(w - 160, h - 40, 160, 40),
        'à 10 px du bord haut': px(w / 4, 10, 240, 20),
        'image entière': px(0, 0, w, h),
      };
    };
    const tailles = [
      [1280, 720],
      [640, 360],
    ];
    const out = { video: [], image: [], temoin: 0 };

    // Témoin : sans masque, la mesure rend bien 255
    {
      const src = damier(64, 64);
      const d = src.getContext('2d').getImageData(0, 0, 64, 64).data;
      out.temoin = trace(d, 64, { x: 0, y: 0, w: 64, h: 64 }).niveaux;
    }

    // ===== 1. Vidéo : l'image puis son masque, comme drawMasked =====
    for (const [w, h] of tailles) {
      const src = damier(w, h);
      for (const [nom, r] of Object.entries(zones(w, h))) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(src, 0, 0, w, h);
        window.Video.coverRect(g, r, w, h);
        const box = window.Masks.maskBox(r, w, h);
        const t = trace(g.getImageData(0, 0, w, h).data, w, box);
        out.video.push({ taille: `${w} × ${h}`, nom, ...t });
      }
    }

    // ===== 2. Captures d'écran : burnBlurs, résultat décodé =====
    for (const [w, h] of tailles) {
      const src = damier(w, h);
      const png = await new Promise((res) => src.toBlob(res, 'image/png'));
      for (const [nom, r] of Object.entries(zones(w, h))) {
        const { blob } = await window.Image.burnBlurs(png, [r], 1);
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bmp, 0, 0);
        const box = window.Image.burnBox(r, w, h);
        const t = trace(g.getImageData(0, 0, w, h).data, w, box);
        out.image.push({ taille: `${w} × ${h}`, nom, ...t });
      }
    }
    // ===== 3. Teinte : la zone masquée se voit masquée, quelle que soit la page =====
    // Page blanche, page noire, grand texte noir sur blanc (96 px) : aucun pixel de la zone n'est blanc ni
    // noir, tous restent dans le gris des masques.
    {
      const w = 900;
      const h = 300;
      const pages = {
        'page blanche': (g) => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
        },
        'page noire': (g) => {
          g.fillStyle = '#000';
          g.fillRect(0, 0, w, h);
        },
        'grand texte noir sur blanc (96 px)': (g) => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#111';
          g.font = '600 96px sans-serif';
          g.textBaseline = 'top';
          g.fillText('Dupont 0612', 60, 90);
        },
      };
      const r = { x: 50 / w, y: 80 / h, w: 760 / w, h: 130 / h };
      const bornes = (c, box) => {
        const d = c
          .getContext('2d', { willReadFrequently: true })
          .getImageData(box.x, box.y, box.w, box.h).data;
        let clair = 0;
        let sombre = 255;
        for (let i = 0; i < d.length; i += 4)
          for (let k = 0; k < 3; k++) {
            clair = Math.max(clair, d[i + k]);
            sombre = Math.min(sombre, d[i + k]);
          }
        return { clair, sombre };
      };
      out.teinte = [];
      for (const [nom, peindre] of Object.entries(pages)) {
        const src = document.createElement('canvas');
        src.width = w;
        src.height = h;
        peindre(src.getContext('2d'));
        // Vidéo
        const v = document.createElement('canvas');
        v.width = w;
        v.height = h;
        const vg = v.getContext('2d', { willReadFrequently: true });
        vg.drawImage(src, 0, 0);
        window.Video.coverRect(vg, r, w, h);
        out.teinte.push({ quoi: 'vidéo', nom, ...bornes(v, window.Masks.maskBox(r, w, h)) });
        // Capture d'écran
        const png = await new Promise((res) => src.toBlob(res, 'image/png'));
        const { blob } = await window.Image.burnBlurs(png, [r], 1);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d', { willReadFrequently: true }).drawImage(await createImageBitmap(blob), 0, 0);
        out.teinte.push({ quoi: 'capture d’écran', nom, ...bornes(c, window.Image.burnBox(r, w, h)) });
      }
    }
    return out;
  });
  await b.close();

  ok(
    mesures.temoin >= 254,
    `témoin : sans masque, la mesure retrouve l’original entier (${mesures.temoin} / 255)`,
  );
  for (const [titre, liste] of [
    ['vidéo', mesures.video],
    ['capture d’écran', mesures.image],
  ])
    for (const m of liste)
      ok(
        m.niveaux <= SEUIL,
        `${titre}, ${m.taille}, zone ${m.nom} : reste de l’original ${m.niveaux} / 255${m.niveaux > SEUIL ? ` (pire : ${m.ou})` : ''}`,
      );
  // Avec un voile à 55 % de gris 143, toute couleur d'origine finit entre 79 et 193 ; un pixel hors de 70 à 205
  // voudrait dire une zone restée blanche ou noire
  for (const m of mesures.teinte)
    ok(
      m.sombre >= 70 && m.clair <= 205,
      `${m.quoi}, ${m.nom} : zone masquée ni blanche ni noire, dans le gris des masques (de ${m.sombre} à ${m.clair})`,
    );
})();
