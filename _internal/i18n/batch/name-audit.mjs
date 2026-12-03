// Batch 3 tool: find every place a locale file uses its word for "Lampang" and classify it against the same EN field
// (NAN = EN says Nan, not Lampang → mistranslation · LAMPANG = genuine · MIXED = read by hand).
// usage (repo root): node _internal/i18n/batch/name-audit.mjs <out.json>  — adapt LP / the EN regexes for other place-name mix-ups.
// For every string field in a locale file containing a "Lampang" word, compare with the EN field.
import fs from 'node:fs';
const LP={zh:/南邦/g,ja:/ランパー?ン/g,ru:/Лампанг/gi,ko:/람빵|람팡/g,hi:/ला?म्?पां?ग|लंपांग/g,he:/למפאנג|לאמפאנג|למפנג/g,ar:/لامبانغ|لامبانج|لامبانق/g};
const C='astro/src/content';
const out=[]; const sum={};
for (const loc of Object.keys(LP)) for (const col of ['articles','reviews','roundups']) {
  const dir=`${C}/${col}-${loc}`; if(!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    let tr; try { tr=JSON.parse(fs.readFileSync(`${dir}/${f}`,"utf8")); } catch(e) { console.log("UNREADABLE",dir+"/"+f,fs.statSync(dir+"/"+f).size); continue; }
    const enP=`${C}/${col}-en/${f}`; const en=fs.existsSync(enP)?JSON.parse(fs.readFileSync(enP,'utf8')):null;
    const get=(o,path)=>path.reduce((a,k)=>a==null?a:a[k],o);
    const walk=(v,path)=>{ if(Array.isArray(v)) return v.forEach((x,i)=>walk(x,[...path,i])); if(v&&typeof v==='object') return Object.keys(v).forEach(k=>walk(v[k],[...path,k]));
      if(typeof v!=='string') return; const n=(v.match(LP[loc])||[]).length; if(!n) return;
      const e=en?get(en,path):undefined; const es=typeof e==='string'?e:'';
      const enL=(es.match(/Lampang/g)||[]).length, enN=(es.match(/\bNan\b/g)||[]).length;
      const cls = !en ? 'NO-EN' : typeof e!=='string' ? 'NO-EN-FIELD' : enL===0 ? 'NAN' : enL>=n && enN===0 ? 'LAMPANG' : 'MIXED';
      out.push({loc,col,f,path:path.join('.'),n,enL,enN,cls}); const key=loc+' '+cls; sum[key]=(sum[key]||0)+n; };
    walk(tr,[]);
  }
}
fs.writeFileSync(process.argv[2],JSON.stringify(out,null,1));
console.log(sum);
const files={}; for (const o of out) { const k=`${o.loc} ${o.col}/${o.f}`; files[k]=files[k]||{}; files[k][o.cls]=(files[k][o.cls]||0)+o.n; }
for (const [k,v] of Object.entries(files)) console.log(k, JSON.stringify(v));
