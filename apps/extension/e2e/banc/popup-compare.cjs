/**
 * Banc de rangement : compare deux dossiers produits par popup-captures.cjs. Images pixel par pixel, au-delà du
 * bruit de rendu du navigateur ; structures de page à l'identique. Code de sortie 1 au moindre écart.
 * Usage : node e2e/banc/popup-compare.cjs DOSSIER_AVANT DOSSIER_APRES
 */
const { chromium } = require('playwright');
const fs = require('fs');
const [A, B] = process.argv.slice(2);
// Bruit de rendu du navigateur entre deux passages du MÊME code (texte et logo) : 11 niveaux sur 255 au
// plus, sur quelques dizaines de pixels (mesuré sur trois paires de passages)
const BRUIT = 12;
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage();
  let total = 0,
    n = 0,
    nd = 0,
    dom = 0;
  const noms = [...new Set([...fs.readdirSync(A), ...fs.readdirSync(B)])].sort();
  for (const f of noms) {
    if (!fs.existsSync(`${A}/${f}`) || !fs.existsSync(`${B}/${f}`)) {
      console.log('MANQUE', f);
      total += 1;
      continue;
    }
    const a = fs.readFileSync(`${A}/${f}`),
      c = fs.readFileSync(`${B}/${f}`);
    // Le nom des fichiers construits porte une empreinte de leur contenu : elle change avec le code, pas la page
    // Comparé : l'élément qui a le focus et tout le corps de la page. L'en-tête (<head>) ne liste que les
    // fichiers construits, que l'outil de construction nomme et range selon le découpage du code.
    const net = (x) => {
      const t = x.toString();
      return t.split('\n')[0] + t.slice(t.indexOf('<body'));
    };
    if (f.endsWith('.html')) {
      nd += 1;
      if (net(a) !== net(c)) {
        console.log('STRUCTURE DIFFÉRENTE', f);
        dom += 1;
      }
      continue;
    }
    n += 1;
    if (a.equals(c)) continue;
    const d = await page.evaluate(
      async ([x, y, bruit]) => {
        const load = (s) =>
          new Promise((r) => {
            const i = new Image();
            i.onload = () => r(i);
            i.src = 'data:image/png;base64,' + s;
          });
        const [i, j] = await Promise.all([load(x), load(y)]);
        if (i.width !== j.width || i.height !== j.height)
          return `tailles ${i.width}x${i.height} / ${j.width}x${j.height}`;
        const px = (im) => {
          const cv = new OffscreenCanvas(im.width, im.height);
          const g = cv.getContext('2d');
          g.drawImage(im, 0, 0);
          return g.getImageData(0, 0, im.width, im.height).data;
        };
        const p = px(i),
          q = px(j);
        let k = 0;
        for (let t = 0; t < p.length; t += 4)
          if (
            Math.abs(p[t] - q[t]) > bruit ||
            Math.abs(p[t + 1] - q[t + 1]) > bruit ||
            Math.abs(p[t + 2] - q[t + 2]) > bruit ||
            p[t + 3] !== q[t + 3]
          )
            k++;
        return k;
      },
      [a.toString('base64'), c.toString('base64'), BRUIT],
    );
    if (d !== 0) {
      console.log('ÉCART', f, d);
      total += typeof d === 'number' ? d : 1;
    }
  }
  console.log(
    `${n} images comparées, ${total} pixel(s) d'écart au-delà du bruit de rendu (${BRUIT} niveaux sur 255) ; ${nd} structures comparées, ${dom} différente(s)`,
  );
  await b.close();
  process.exit(total || dom ? 1 : 0);
})();
