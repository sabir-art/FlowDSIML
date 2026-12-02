// Liste (ou remplace) les chaînes d'appels qui partent de l'identifiant « supabase » dans des fichiers TS/TSX.
// usage : node chains.mjs list <fichiers…>
//         node chains.mjs apply <plan.json>   plan = { "<fichier>": { "<n° d'ordre>": "texte de remplacement", … }, … }
// La chaîne retenue est la plus longue suite .x / .x(...) partant de supabase, « .then(...) » exclu.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(process.cwd() + '/')('typescript');
export function chains(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const visit = (n) => {
    if (ts.isIdentifier(n) && n.text === 'supabase' && !ts.isImportSpecifier(n.parent)) {
      let top = n;
      for (;;) {
        const p = top.parent;
        if (ts.isPropertyAccessExpression(p) && p.expression === top) {
          if (p.name.text === 'then' || p.name.text === 'catch') break;
          top = p;
        } else if (ts.isCallExpression(p) && p.expression === top) top = p;
        else if (ts.isNonNullExpression(p)) top = p;
        else break;
      }
      out.push({ start: top.getStart(sf), end: top.getEnd(), line: sf.getLineAndCharacterOfPosition(top.getStart(sf)).line + 1, text: src.slice(top.getStart(sf), top.getEnd()) });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { src, list: out };
}
const [, , mode, ...rest] = process.argv;
if (mode === 'list') {
  for (const f of rest) {
    const { list } = chains(f);
    list.forEach((c, i) => console.log(`${f}#${i} L${c.line}: ${c.text.replace(/\s+/g, ' ')}`));
  }
} else if (mode === 'apply') {
  const plan = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
  for (const [f, reps] of Object.entries(plan)) {
    const { src, list } = chains(f);
    if (Object.keys(reps).length !== list.length) throw new Error(`${f} : ${list.length} chaînes, ${Object.keys(reps).length} remplacements`);
    let s = src;
    for (let i = list.length - 1; i >= 0; i--) s = s.slice(0, list[i].start) + reps[i] + s.slice(list[i].end);
    fs.writeFileSync(f, s);
    console.log(`${f} : ${list.length} appels remplacés`);
  }
}
