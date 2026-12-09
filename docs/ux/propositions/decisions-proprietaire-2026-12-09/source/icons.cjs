const lucide=require('/tmp/claude-0/-home-user-FlowDSIML/5f344271-73e0-55ef-bd9a-cfea23f799a0/scratchpad/dev-wt/node_modules/.pnpm/lucide@0.577.0/node_modules/lucide');
const names=process.argv.slice(2);const out={};
const toSvg=(node)=>node.map(([t,a])=>'<'+t+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('');
for(const n of names){const key=n.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join('');const ic=lucide.icons[key]||lucide[key];if(!ic){console.error('missing',n);continue}out[n]=toSvg(ic)}
console.log(JSON.stringify(out));
