/**
 * BADGE-01 (INVITE-01 §8) : mesure des pastilles de statut d'une zone, à évaluer dans la page.
 * Pour chaque `.fd-status-badge` sous `root` : libellé, famille, rayon, hauteur, contraste et couleur
 * du texte comparée au jeton de la famille attendue (800 en clair, 200 en sombre).
 * Usage : const rows = await page.evaluate(measureBadges, { root: '.demo-grid', dark: false });
 */
function measureBadges({ root, dark }) {
  const FAMILY = {
    success: 'vert',
    info: 'bleu',
    attention: 'orange',
    danger: 'framboise',
    neutral: 'ardoise',
  };
  // rgb(…) en 0-255, color(srgb …) (sortie de color-mix) en 0-1
  const rgb = (c) => {
    const n = c
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number);
    return c.startsWith('color(') ? n.map((v) => v * 255) : n;
  };
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const tokenColor = (name) => {
    const s = document.createElement('span');
    s.style.color = `var(${name})`;
    document.body.append(s);
    const c = getComputedStyle(s).color;
    s.remove();
    return c;
  };
  return [...document.querySelectorAll(`${root} .fd-status-badge`)].map((el) => {
    const cs = getComputedStyle(el);
    const a = lum(rgb(cs.color));
    const b = lum(rgb(cs.backgroundColor));
    const tone = el.dataset.tone;
    const family = FAMILY[tone];
    return {
      label: el.textContent.trim(),
      tone,
      family,
      radius: cs.borderTopLeftRadius,
      height: el.offsetHeight,
      contrast: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10,
      textMatches: !!family && cs.color === tokenColor(`--fd-${family}-${dark ? 200 : 800}`),
    };
  });
}

/** Vérifie chaque pastille mesurée contre la table libellé → famille de la zone. */
function checkBadges(ok, rows, expected, tag) {
  for (const r of rows) {
    ok(
      expected[r.label] === r.family &&
        r.textMatches &&
        r.radius === '6px' &&
        r.height === 22 &&
        r.contrast >= 4.5,
      `${tag} « ${r.label} » : ${r.family} (attendu ${expected[r.label]}), rayon ${r.radius}, ${r.height} px, contraste ${r.contrast}`,
    );
  }
}

module.exports = { measureBadges, checkBadges };
