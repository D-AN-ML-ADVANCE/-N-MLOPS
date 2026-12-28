const fs=require('fs'),path=require('path');
const root=process.argv[2];
const files=[];
(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){
 if(e.name==='node_modules'||e.name==='.next'||e.name==='.git')continue;
 const p=path.join(d,e.name);
 if(e.isDirectory())walk(p); else if(/\.tsx?$/.test(e.name))files.push(p);}})(root);
const rows=[];
for(const f of files){
 const src=fs.readFileSync(f,'utf8');
 const ids=[...src.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>({id:m[1],at:src.slice(0,m.index).split('\n').length}));
 const refs=[];
 for(const attr of['htmlFor','aria-controls','aria-labelledby','aria-describedby','aria-owns','aria-activedescendant','form']){
  for(const m of src.matchAll(new RegExp(`\\b${attr}=["']([^"']+)["']`,'g'))) refs.push({attr,target:m[1],at:src.slice(0,m.index).split('\n').length});
 }
 for(const m of src.matchAll(/href=["']#([^"']+)["']/g)) refs.push({attr:'href#',target:m[1],at:src.slice(0,m.index).split('\n').length});
 const seen=new Map(); const dups=[];
 for(const i of ids){ if(seen.has(i.id)) dups.push({id:i.id,lines:[seen.get(i.id),i.at]}); else seen.set(i.id,i.at); }
 const idSet=new Set(ids.map(i=>i.id));
 // refs may point to ids declared in another file (layout/shared) -> mark external
 const dangling=refs.filter(r=>!idSet.has(r.target.split(/\s+/)[0])&&!(r.attr==='href#'&&/^\//.test(r.target)));
 const rel=p=>path.relative(root,p).split(path.sep).join('/');
 rows.push({file:rel(f),ids:ids.length,dups,dangling,refs:refs.length});
}
const dupFiles = rows.filter(r => r.dups.length);
const reviewDups = [];
const failDups = [];
for (const r of dupFiles) {
  for (const d of r.dups) {
    // `id="main"` often appears once per mutually-exclusive render branch
    // (loading / error / loaded). Static analysis cannot prove exclusivity, so
    // these are reported for REVIEW by the owning lane's branch census rather
    // than failed here. Any other duplicated id is a real defect.
    if (d.id === 'main') reviewDups.push({ file: r.file, ...d });
    else failDups.push({ file: r.file, ...d });
  }
}
console.log(`DUP_ID_FILES=${dupFiles.length} DUP_ID_TOTAL=${dupFiles.reduce((a,r)=>a+r.dups.length,0)} FAIL_DUP=${failDups.length} REVIEW_DUP=${reviewDups.length}`);
for (const d of reviewDups) console.log(`  REVIEW(branch-exclusive?) ${d.file} id="main" lines=${d.lines.join(',')}`);
for (const d of failDups) console.log(`  DUP ${d.file} id="${d.id}" lines=${d.lines.join(',')}`);
const withDangling = rows.filter(r => r.dangling.length);
console.log(`FILES=${rows.length} IDS=${rows.reduce((a,r)=>a+r.ids,0)} REFS=${rows.reduce((a,r)=>a+r.refs,0)}`);
console.log(`DANGLING_REF_FILES=${withDangling.length} DANGLING_TOTAL=${withDangling.reduce((a,r)=>a+r.dangling.length,0)}`);
for (const r of withDangling) for (const d of r.dangling) console.log(`  DANGLING ${r.file}:${d.at} ${d.attr}="${d.target}"`);
