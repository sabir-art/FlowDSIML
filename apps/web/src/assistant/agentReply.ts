/**
 * AGENT-01 §3.2 : texte d'une réponse de l'agent, découpé pour l'affichage. Jamais de HTML : des paragraphes, des listes
 * numérotées ou à puces, du gras (`**Partager**`, libellés de l'interface) et de l'italique (`*titre d'article*`).
 * Aucun lien : un texte entre crochets reste du texte (§0, l'agent ne navigue jamais). Testé par agentReply.test.ts.
 */
export type Inline = { text: string; strong?: boolean; em?: boolean };
export type ReplyBlock =
  | { kind: 'p'; parts: Inline[] }
  | { kind: 'ol'; start: number; items: Inline[][] }
  | { kind: 'ul'; items: Inline[][] };

/** Gras et italique d'une ligne ; un marqueur sans fermeture reste du texte. */
export function inline(line: string): Inline[] {
  const out: Inline[] = [];
  // Marqueur collé au texte (« 2 * 3 » n'est pas de l'italique)
  const re = /\*\*([^*\s](?:[^*]*[^*\s])?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*/g;
  let at = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) });
    out.push(m[1] !== undefined ? { text: m[1], strong: true } : { text: m[2]!, em: true });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at) });
  return out;
}

export function parseReply(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const last = blocks[blocks.length - 1];
    const ol = /^\s*(\d{1,2})[.)]\s+(.*)$/.exec(line);
    const ul = /^\s*[-•]\s+(.*)$/.exec(line);
    if (ol) {
      if (last?.kind === 'ol') last.items.push(inline(ol[2]!));
      else blocks.push({ kind: 'ol', start: Number(ol[1]), items: [inline(ol[2]!)] });
    } else if (ul) {
      if (last?.kind === 'ul') last.items.push(inline(ul[1]!));
      else blocks.push({ kind: 'ul', items: [inline(ul[1]!)] });
    } else if (line.trim()) {
      // Ligne qui suit un paragraphe sans ligne vide : même paragraphe
      if (last?.kind === 'p' && !/\n$/.test(raw)) last.parts.push({ text: ' ' }, ...inline(line.trim()));
      else blocks.push({ kind: 'p', parts: inline(line.trim()) });
    } else blocks.push({ kind: 'p', parts: [] });
  }
  // Lignes vides : séparateurs seulement
  return blocks.filter((b) => b.kind !== 'p' || b.parts.length);
}
