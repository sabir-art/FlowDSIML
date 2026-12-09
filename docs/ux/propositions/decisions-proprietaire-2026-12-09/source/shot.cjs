const {chromium}=require('playwright');const path=require('path');
(async()=>{const [src,out,scale]=process.argv.slice(2);const b=await chromium.launch();const p=await b.newPage({viewport:{width:1856,height:1000},deviceScaleFactor:+(scale||1)});
await p.goto('file://'+path.resolve(src));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:out,fullPage:true});await b.close();})();
