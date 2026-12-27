/**
 * Images du faux flux d'onglet des tests et des bancs (construction WXT_E2E seulement : un Chromium sans écran n'a
 * pas de vrai flux d'onglet). Chaque image ne dépend que de son rang `n` : un banc peut la redessiner pour comparer
 * la vidéo enregistrée à son image d'origine.
 */

/** Image ordinaire, presque fixe : fond uni, un bloc qui glisse, une ligne de texte avec le rang de l'image. */
export function drawPlain(g: CanvasRenderingContext2D, w: number, h: number, n: number) {
  g.fillStyle = '#f6f3ee';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#a3195b';
  g.fillRect((n * 8) % w, 320, 120, 80);
  g.fillStyle = '#17324d';
  g.font = '32px sans-serif';
  g.fillText(`Faux flux d'onglet · image ${n}`, 40, 80);
}

/**
 * Banc du débit : image animée réaliste et très chargée, à la façon d'une vidéo plein écran sous une page qui
 * défile. Dégradé qui tourne, grands disques en mouvement, texte qui monte vite. Déterministe (image n).
 */
export function drawMotion(g: CanvasRenderingContext2D, w: number, h: number, n: number) {
  const t = n / 30;
  const bg = g.createLinearGradient(0, 0, w * Math.cos(t / 3), h);
  bg.addColorStop(0, `hsl(${(n * 2) % 360} 70% 55%)`);
  bg.addColorStop(1, `hsl(${(n * 2 + 160) % 360} 60% 35%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let k = 0; k < 7; k++) {
    const x = w * (0.5 + 0.45 * Math.sin(t * (0.7 + k * 0.23) + k));
    const y = h * (0.5 + 0.45 * Math.cos(t * (0.9 + k * 0.17) + k * 2));
    const r = h * (0.12 + 0.05 * k);
    const d = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    d.addColorStop(0, `hsl(${(k * 50 + n * 3) % 360} 90% 70% / 0.9)`);
    d.addColorStop(1, `hsl(${(k * 50 + n * 3 + 90) % 360} 80% 30% / 0)`);
    g.fillStyle = d;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Colonne de texte qui défile vite (12 px par image), sur toute la hauteur
  g.fillStyle = 'rgb(255 255 255 / 0.85)';
  g.fillRect(w * 0.06, 0, w * 0.38, h);
  g.fillStyle = '#17324d';
  g.font = `${Math.round(h / 40)}px sans-serif`;
  const line = Math.round(h / 30);
  const off = (n * 12) % line;
  for (let y = -off, i = Math.floor((n * 12) / line); y < h + line; y += line, i++)
    g.fillText(`Ligne ${i} · dossier ${(i * 7919) % 10007} · ${'mot '.repeat(3 + (i % 5))}`, w * 0.08, y);
}
