// Outil du chantier CSS (hors dépôt) : lecture d'une feuille en éléments de premier niveau, spécificité,
// propriétés, et recherche des paires de règles dont l'ordre compte.
export function blank(css) {
  return css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) => m.replace(/[^\n]/g, ' '));
}
export function splitTop(s, sep) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
/** Éléments d'un niveau : { raw (texte exact, commentaires de tête compris), lead, prelude, body, kind } */
export function items(css, from = 0, to = css.length) {
  const t = blank(css); const out = []; let i = from;
  while (i < to) {
    let j = i;
    while (j < to && t[j] !== '{' && t[j] !== ';') j++;
    if (j >= to) { const rest = css.slice(i, to); if (rest.trim()) out.push({ kind: 'tail', raw: rest }); else if (out.length) out[out.length - 1].trail = rest; break; }
    let k = j + 1;
    if (t[j] === '{') { let d = 1; while (k < to && d > 0) { if (t[k] === '{') d++; else if (t[k] === '}') d--; k++; } }
    const preStart = i + t.slice(i, j).search(/\S/);
    const prelude = css.slice(preStart, j).trim();
    const it = { raw: css.slice(i, k), lead: css.slice(i, preStart), prelude, start: i, end: k };
    if (t[j] === ';') it.kind = 'stmt';
    else { it.bodyStart = j + 1; it.bodyEnd = k - 1; it.body = css.slice(j + 1, k - 1);
      it.kind = /^@(media|supports|container|layer)\b/.test(prelude) ? 'group' : prelude.startsWith('@') ? 'at' : 'rule'; }
    out.push(it); i = k;
  }
  return out;
}
const flat = (sel) => { let o = '', d = 0; for (const ch of sel) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; } return o; };
export const classesOf = (s) => [...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
export function subject(sel) { return flat(sel).trim().split(/\s*[>+~]\s*|\s+/).pop(); }
export function subjectFull(sel) { // dernier maillon, parenthèses comprises
  let d = 0, last = 0; const s = sel.trim();
  for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; else if (d === 0 && /[\s>+~]/.test(ch)) last = i + 1; }
  return s.slice(last);
}
/** Spécificité [a, b, c] */
export function spec(sel) {
  let a = 0, b = 0, c = 0; let s = sel;
  // pseudo-classes fonctionnelles
  const re = /:(is|not|has|where|matches|nth-child|nth-last-child|nth-of-type|nth-last-of-type|lang|dir|host|host-context|slotted)\(/;
  for (;;) {
    const m = re.exec(s); if (!m) break;
    let d = 1, k = m.index + m[0].length; while (k < s.length && d > 0) { if (s[k] === '(') d++; else if (s[k] === ')') d--; k++; }
    const inner = s.slice(m.index + m[0].length, k - 1);
    if (m[1] === 'where') { /* 0 */ }
    else if (['is', 'not', 'has', 'matches'].includes(m[1])) { const best = splitTop(inner, ',').map(spec).sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2])[0] ?? [0, 0, 0]; a += best[0]; b += best[1]; c += best[2]; }
    else b += 1;
    s = s.slice(0, m.index) + ' ' + s.slice(k);
  }
  s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' '; });
  s = s.replace(/::[\w-]+(\([^)]*\))?/g, () => { c++; return ' '; });
  s = s.replace(/:(before|after|first-line|first-letter)\b/g, () => { c++; return ' '; });
  s = s.replace(/#[\w-]+/g, () => { a++; return ' '; });
  s = s.replace(/\.-?[_a-zA-Z][\w-]*/g, () => { b++; return ' '; });
  s = s.replace(/:[\w-]+/g, () => { b++; return ' '; });
  for (const tok of s.split(/[\s>+~*]+/)) if (/^[a-zA-Z][\w-]*$/.test(tok)) c++;
  return [a, b, c];
}
export const pseudoEl = (sel) => (/(::[\w-]+|:(before|after))/.exec(subjectFull(sel)) || [''])[0].replace(/^:(?!:)/, '::');
/** Groupe de propriétés qui se recouvrent (large, donc prudent). */
export function group(p) {
  if (p.startsWith('--')) return p;
  p = p.replace(/^-(webkit|moz|ms)-/, '');
  if (p === 'all') return '*';
  if (/^(margin|padding|border|background|font|flex|outline|transition|animation|overflow|list-style|mask|scroll|overscroll|text-decoration|columns?|grid|inset|container|contain|place|text-emphasis|offset)/.test(p)) {
    const g = /^[a-z]+/.exec(p)[0];
    if (g === 'grid' && /gap/.test(p)) return 'gap';
    if (g === 'place') return 'align:' + p.split('-')[1];
    if (g === 'column' && /gap/.test(p)) return 'gap';
    return g === 'columns' ? 'column' : g;
  }
  if (/^(top|right|bottom|left)$/.test(p)) return 'inset';
  if (/^(align|justify)-(items|content|self)$/.test(p)) return 'align:' + p.split('-')[1];
  if (/gap$/.test(p)) return 'gap';
  if (p === 'line-height') return 'font';
  if (/^(min-|max-)?(width|inline-size)$/.test(p)) return (p.match(/^(min-|max-)/)?.[0] ?? '') + 'w';
  if (/^(min-|max-)?(height|block-size)$/.test(p)) return (p.match(/^(min-|max-)/)?.[0] ?? '') + 'h';
  if (/^(white-space|text-wrap)/.test(p)) return 'white-space';
  return p;
}
export function decls(body) {
  const out = [];
  for (const d of splitTop(blank(body), ';')) { const m = /^\s*([-\w]+)\s*:([\s\S]*)$/.exec(d); if (m) out.push({ prop: m[1].toLowerCase(), g: group(m[1].toLowerCase()), imp: /!important/.test(m[2]) }); }
  return out;
}
/** Aplatis : règles de style dans l'ordre, avec leur contexte (@media…). */
export function flatRules(css) {
  const out = [];
  const walk = (list, ctx, top) => { for (const it of list) {
    if (it.kind === 'group') walk(items(css, it.bodyStart, it.bodyEnd), [...ctx, it.prelude.replace(/\s+/g, ' ')], top ?? it);
    else if (it.kind === 'rule') out.push({ it, top: top ?? it, ctx, sels: splitTop(blank(it.prelude), ',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean), decls: decls(it.body) });
  } };
  walk(items(css), [], null); return out;
}
/** Deux règles peuvent-elles se disputer une propriété, à force égale ? Renvoie la raison ou null. */
export function conflict(r1, r2, mayMatch) {
  const shared = [];
  for (const d1 of r1.decls) for (const d2 of r2.decls) if ((d1.g === d2.g || d1.g === '*' || d2.g === '*') && d1.imp === d2.imp) shared.push(d1.prop === d2.prop ? d1.prop : `${d1.prop}/${d2.prop}`);
  if (!shared.length) return null;
  for (const s1 of r1.sels) for (const s2 of r2.sels) {
    const a = spec(s1), b = spec(s2);
    if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) continue;
    if (pseudoEl(s1) !== pseudoEl(s2)) continue;
    // « :is(.a, .b) » dans la cible : chaque variante est examinée (la force reste celle du sélecteur entier)
    if (mayMatch && !expandIs(s1).some((x1) => expandIs(s2).some((x2) => mayMatch(x1, x2)))) continue;
    return { s1, s2, props: [...new Set(shared)] };
  }
  return null;
}
/** Deux sélecteurs peuvent-ils viser le même élément ? Faux seulement si c'est exclu :
 *  balises différentes ; cibles à classes jamais posées ensemble (code + écrans) ; cible sans classe dont
 *  les zones (préfixes) n'ont jamais été vues sur une même lignée (écrans) ni sur un même élément. */
export const pref = (c) => c.split(/[-_]/)[0];
export function anchor(sel) { // classes du maillon à classes le plus proche de la cible, « mk » exclu
  let d = 0, parts = [], cur = '';
  for (const ch of sel.trim()) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (d === 0 && /[\s>+~]/.test(ch)) { if (cur) parts.push(cur); cur = ''; } else cur += ch; }
  if (cur) parts.push(cur);
  for (let i = parts.length - 1; i >= 0; i--) { const c = classesOf(parts[i]).filter((x) => x !== 'mk'); if (c.length) return c; }
  return [];
}
const flatSel = (sel) => { let o = '', d = 0; for (const ch of sel) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; } return o; };
export function makeMay(stat, dom, reviewed = []) {
  const key = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const never = new Set(reviewed.filter((r) => r.a).map((r) => key(r.a, r.b)));
  const apart = new Set(reviewed.filter((r) => r.x).map((r) => key(r.x, r.y))); // jamais sur un même élément
  const dead = reviewed.filter((r) => r.dead).map((r) => r.dead); // classes absentes du code : règle morte // paires relues à la main : jamais sur une même lignée
  const coSet = new Set([...stat.co, ...dom.co]);
  const linSet = new Set(dom.lin);
  for (const p of coSet) { const [a, b] = p.split(' '); linSet.add(key(pref(a), pref(b))); }
  const co = (a, b) => a === b || coSet.has(key(a, b));
  // LIN_PRUDENT : sans relevé d'écrans fiable (lecteur, extension), deux maillons peuvent toujours être sur une même lignée
  const lin = process.env.LIN_PRUDENT ? () => true : (a, b) => pref(a) === pref(b) || linSet.has(key(pref(a), pref(b)));
  // balises possibles de la cible : « img » → [img] ; « :is(button, a) » → [button, a] ; sinon null (toutes)
  const tags = (sel) => {
    const u = subjectFull(sel);
    const m = /^[a-zA-Z][\w-]*/.exec(u);
    if (m) return [m[0].toLowerCase()];
    const is = /^:(?:is|where)\(([^()]*)\)/.exec(u);
    if (is) { const l = is[1].split(',').map((x) => x.trim().toLowerCase()); if (l.every((x) => /^[a-z][\w-]*$/.test(x))) return l; }
    return null;
  };
  return (s1, s2) => {
    // paires relues : aucune classe d'un sélecteur ne peut être sur la lignée d'une classe de l'autre
    // (les maillons « frère », à gauche de + ou ~, ne sont pas sur la lignée : ils sont écartés)
    {
      const a1 = lineage(s1), a2 = lineage(s2);
      if (a1.some((a) => a2.some((b) => never.has(key(a, b))))) return false;
    }
    if (dead.some((d) => classesOf(s1).includes(d) || classesOf(s2).includes(d))) return false;
    const u1 = subject(s1), u2 = subject(s2);
    const t1 = tags(s1), t2 = tags(s2);
    if (t1 && t2 && !t1.some((x) => t2.includes(x))) return false;
    const c1 = classesOf(u1), c2 = classesOf(u2);
    if (c1.some((a) => c2.some((b) => apart.has(key(a, b))))) return false;
    if (c1.length && c2.length) return c1.every((a) => c2.every((b) => co(a, b)));
    const k1 = c1.length ? c1 : anchor(s1), k2 = c2.length ? c2 : anchor(s2);
    if (!k1.length || !k2.length) return true;
    return k1.every((a) => k2.every((b) => lin(a, b) && !never.has(key(a, b))));
  };
}

/** Variantes d'un sélecteur dont la cible contient « :is(x, y) » : un sélecteur par choix. */
export function expandIs(sel) {
  const u = subjectFull(sel); const head = sel.trim().slice(0, sel.trim().length - u.length);
  const m = /:is\(([^()]*)\)/.exec(u);
  if (!m) return [sel];
  return m[1].split(',').map((x) => head + u.slice(0, m.index) + x.trim() + u.slice(m.index + m[0].length));
}

/** Classes des maillons situés sur la lignée de la cible (cible et ancêtres) ; les frères (+, ~) sont exclus. */
export function lineage(sel) {
  const parts = []; let d = 0, cur = '';
  const push = (comb) => { if (cur) parts.push(cur); cur = ''; if (comb) parts.push(comb); };
  for (const ch of sel.trim().replace(/\s*([>+~])\s*/g, '$1')) {
    if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--;
    if (d === 0 && /[\s>+~]/.test(ch)) push(/\s/.test(ch) ? ' ' : ch); else cur += ch;
  }
  push();
  const out = []; let sibling = false;
  for (let i = parts.length - 1; i >= 0; i -= 2) {
    if (!sibling) { let o = '', dd = 0; for (const ch of parts[i]) { if (ch === '(' || ch === '[') dd++; if (dd === 0) o += ch; if (ch === ')' || ch === ']') dd--; } out.push(...classesOf(o)); }
    sibling = i > 0 && /[+~]/.test(parts[i - 1]);
  }
  return out;
}
