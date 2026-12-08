// Ajoute au relevé des écrans (oracle-dom.json) ce que les e2e ont vu (oracle-e2e.txt : « co a b », « lin a b »)
import { readFileSync, writeFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(new URL('./oracle-dom.json', import.meta.url), 'utf8'));
const co = new Set(d.co), lin = new Set(d.lin); const n0 = [co.size, lin.size];
for (const l of readFileSync(new URL('./oracle-e2e.txt', import.meta.url), 'utf8').split('\n')) { const [k, a, b] = l.split(' '); if (!b) continue; const key = a < b ? `${a} ${b}` : `${b} ${a}`; (k === 'co' ? co : k === 'lin' ? lin : new Set()).add(key); }
writeFileSync(new URL('./oracle-dom.json', import.meta.url), JSON.stringify({ ...d, co: [...co], lin: [...lin] }));
console.log(`même élément : ${n0[0]} → ${co.size} ; même lignée : ${n0[1]} → ${lin.size}`);
