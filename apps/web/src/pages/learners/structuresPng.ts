/**
 * F3 §2 : PNG de la carte de chaleur pour les comités. Le tableau affiché est redessiné sur un canvas, avec les
 * couleurs et les textes réellement calculés par le navigateur (thème clair ou sombre, paliers) : aucune dépendance.
 */
export async function heatmapPng(table: HTMLTableElement, filename: string): Promise<void> {
  const scale = 2;
  const box = table.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  // Fond de la carte qui contient le tableau
  const card = table.closest('.fd-card') ?? table;
  ctx.fillStyle = getComputedStyle(card).backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, box.width, box.height);
  for (const cell of Array.from(table.querySelectorAll<HTMLElement>('th, td'))) {
    const r = cell.getBoundingClientRect();
    const css = getComputedStyle(cell);
    const x = r.left - box.left;
    const y = r.top - box.top;
    if (css.backgroundColor && css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      ctx.fillStyle = css.backgroundColor;
      ctx.beginPath();
      ctx.roundRect(x, y, r.width, r.height, parseFloat(css.borderTopLeftRadius) || 0);
      ctx.fill();
    }
    // Texte visible seulement (les libellés pour lecteurs d'écran ne sont pas dessinés)
    const text =
      Array.from(cell.querySelectorAll<HTMLElement>('*'))
        .filter((n) => !n.classList.contains('sr-only') && n.children.length === 0)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim() || (cell.children.length ? '' : (cell.textContent ?? '').trim());
    if (!text) continue;
    ctx.fillStyle = css.color;
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = cell.tagName === 'TD' ? 'center' : 'left';
    const pad = parseFloat(css.paddingLeft) || 0;
    ctx.fillText(
      text,
      cell.tagName === 'TD' ? x + r.width / 2 : x + pad,
      y + r.height / 2,
      r.width - 2 * pad,
    );
  }
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
