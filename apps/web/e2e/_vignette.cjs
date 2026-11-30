/**
 * Orbe v4 : contrôle d'une vignette Médaillon / Aura / Nacre affichée dans la page. Bitmap de 96 px (@3x)
 * affiché à 32 px (globe de 18 px et son halo) ; bordure de 1 px entièrement transparente ; aucun parent
 * ne coupe l'image (overflow autre que visible dont la boîte ne la contient pas).
 */
async function vignettes(locator) {
  // Lire les pixels d'une image pas encore décodée échoue (largeur 0) : on attend chaque vignette
  await locator.evaluateAll((imgs) =>
    Promise.all(
      imgs.map((img) => (img.complete && img.naturalWidth > 0 ? null : img.decode().catch(() => null))),
    ),
  );
  return locator.evaluateAll((imgs) =>
    imgs.map((img) => {
      if (!img.naturalWidth) return { natural: 0, shown: img.offsetWidth, edge: -1, cut: 'non décodée' };
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let edge = 0;
      for (let y = 0; y < c.height; y++)
        for (let i = 0; i < c.width; i++)
          if (y === 0 || i === 0 || y === c.height - 1 || i === c.width - 1)
            edge = Math.max(edge, d[(y * c.width + i) * 4 + 3]);
      const r = img.getBoundingClientRect();
      let cut = null;
      for (let p = img.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const q = p.getBoundingClientRect();
        if (r.left < q.left || r.top < q.top || r.right > q.right || r.bottom > q.bottom) {
          cut = p.className || p.tagName;
          break;
        }
      }
      // Taille de mise en page (offsetWidth) : la liste s'ouvre avec une petite mise à l'échelle
      return { natural: img.naturalWidth, shown: img.offsetWidth, edge, cut };
    }),
  );
}
const vignettesOk = (v) =>
  v.length > 0 && v.every((x) => x.natural === 96 && x.shown === 32 && x.edge === 0 && !x.cut);
module.exports = { vignettes, vignettesOk };
