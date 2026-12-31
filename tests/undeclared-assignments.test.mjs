// r162 (Touha seq804): slice@75% then best@58% were the same boot
// failure twice — a bare assignment to a name declared nowhere in the
// file. Syntax checks cannot see that. This gate scans every inline
// script in index.html plus src/** and sw.js for bare assignments
// (=, +=, ++, ...) to identifiers never declared in that file
// (import/var/let/const/function/class/catch/arrow/method params,
// class fields, known browser globals). It is deliberately
// scope-insensitive: a name declared in a sibling block (the h0 bug)
// still passes here and needs live play; a name declared NOWHERE
// (slice, best) now fails before push instead of on Seif's phone.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
function strip(src){
 let out='',i=0,state='code',quote='',tplDepth=[];
 while(i<src.length){const c=src[i],n=src[i+1]||'';
  if(state==='line'){if(c==='\n'){state='code';out+=c}else out+=' ';i++;continue}
  if(state==='block'){if(c==='*'&&n==='/'){out+='  ';i+=2;state='code'}else{out+=c==='\n'?c:' ';i++}continue}
  if(state==='str'){if(c==='\\'){out+='  ';i+=2;continue}if(c===quote){out+=' ';i++;state='code'}else{out+=c==='\n'?c:' ';i++}continue}
  if(state==='tpl'){if(c==='\\'){out+='  ';i+=2;continue}if(c==='`'){out+=' ';i++;state='code';continue}if(c==='$'&&n==='{'){out+='${';i+=2;tplDepth.push(1);state='code';continue}out+=c==='\n'?c:' ';i++;continue}
  if(c==='/'&&n==='/'){out+='  ';i+=2;state='line';continue}
  if(c==='/'&&n==='*'){out+='  ';i+=2;state='block';continue}
  if(c==='"'||c==="'"){out+=' ';i++;state='str';quote=c;continue}
  if(c==='`'){out+=' ';i++;state='tpl';continue}
  if(c==='{'&&tplDepth.length){tplDepth[tplDepth.length-1]++}
  if(c==='}'&&tplDepth.length){tplDepth[tplDepth.length-1]--;if(tplDepth[tplDepth.length-1]===0){tplDepth.pop();out+='}';i++;state='tpl';continue}}
  out+=c;i++;
 }
 return out;
}
const globals=new Set(('globalThis window document navigator location history localStorage sessionStorage console Math JSON Object Array String Number Boolean BigInt Symbol Promise Error TypeError RangeError ReferenceError SyntaxError RegExp Date Map Set WeakMap WeakSet Reflect Proxy Intl URL URLSearchParams Blob File FileReader FormData Headers Request Response fetch setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame performance queueMicrotask structuredClone atob btoa TextEncoder TextDecoder Uint8Array Uint16Array Uint32Array Int8Array Int16Array Int32Array Float32Array Float64Array ArrayBuffer DataView SharedArrayBuffer Atomics WebAssembly Image Audio Option Event CustomEvent KeyboardEvent MouseEvent PointerEvent TouchEvent WheelEvent ResizeObserver IntersectionObserver MutationObserver Worker SharedWorker MessageChannel BroadcastChannel CSS getComputedStyle matchMedia alert confirm prompt print open close focus blur scrollTo scrollBy innerWidth innerHeight devicePixelRatio screen orientation isNaN isFinite parseInt parseFloat encodeURIComponent decodeURIComponent encodeURI decodeURI undefined NaN Infinity eval Function importScripts self caches clients registration skipWaiting addEventListener removeEventListener dispatchEvent postMessage').split(' '));
function declared(code){
 const d=new Set(globals);
 for(const m of code.matchAll(/\bimport\s+([^;]+?)\s+from\b/g)){for(const id of m[1].matchAll(/[A-Za-z_$][\w$]*/g)){if(id[0]!=='as')d.add(id[0])}}
 // Declarator lists: parse binding patterns, skip initializers by depth.
 for(const m of code.matchAll(/\b(?:var|let|const)\s+/g)){
   let i=m.index+m[0].length;
   while(i<code.length){
     while(/\s/.test(code[i]||''))i++;
     if(code[i]==='{'||code[i]==='['){
       const open=code[i],close=open==='{'?'}':']';let depth=0,start=i;
       while(i<code.length){if(code[i]===open)depth++;else if(code[i]===close){depth--;if(!depth){i++;break}}i++}
       const pat=code.slice(start,i);
       for(const id of pat.matchAll(/(?:^|[,{\[(]\s*(?:\.\.\.)?)([A-Za-z_$][\w$]*)\s*(?::\s*([A-Za-z_$][\w$]*))?/g))d.add(id[2]||id[1]);
     }else{
       const id=/^[A-Za-z_$][\w$]*/.exec(code.slice(i)); if(!id)break; d.add(id[0]); i+=id[0].length;
     }
     let depth=0,comma=false;
     while(i<code.length){const c=code[i];if('([{'.includes(c))depth++;else if(')]}'.includes(c)){if(depth===0)break;depth--}else if(depth===0&&c===','){comma=true;i++;break}else if(depth===0&&(c===';'||/\s(?:of|in)\s/.test(code.slice(i-1,i+4))))break;i++}
     if(!comma)break;
   }
 }
 for(const m of code.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)?\s*\(/g)){
   if(m[1])d.add(m[1]);
   let i=m.index+m[0].length,depth=1,start=i;
   while(i<code.length&&depth>0){if(code[i]==='(')depth++;else if(code[i]===')'){depth--;if(!depth)break}i++}
   for(const id of code.slice(start,i).matchAll(/[A-Za-z_$][\w$]*/g))d.add(id[0]);
 }
 for(const m of code.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g))d.add(m[1]);
 for(const m of code.matchAll(/\bcatch\s*\(\s*([A-Za-z_$][\w$]*)/g))d.add(m[1]);
 for(const m of code.matchAll(/=>/g)){
   let i=m.index-1; while(i>=0&&/\s/.test(code[i]))i--;
   if(code[i]===')'){let depth=0,end=i;while(i>=0){if(code[i]===')')depth++;else if(code[i]==='('){depth--;if(!depth)break}i--}
     for(const id of code.slice(i+1,end).matchAll(/[A-Za-z_$][\w$]*/g))d.add(id[0]);}
 }
 for(const m of code.matchAll(/(?:^|[(,=:\[!&|?;{}]\s*)([A-Za-z_$][\w$]*)\s*=>/g))d.add(m[1]);
 // Method definitions (incl. class/object): name(params) { — collect param ids.
 for(const m of code.matchAll(/(?:^|[{,;]\s*)(?:async\s+|static\s+|get\s+|set\s+|\*\s*)?([A-Za-z_$][\w$]*)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*\{/gm)){
   if(['if','for','while','switch','catch','function'].includes(m[1]))continue;
   for(const id of m[2].matchAll(/[A-Za-z_$][\w$]*/g))d.add(id[0]);
 }
 // Class fields: identifiers at class-body depth 1 followed by = or ; or : type =
 for(const m of code.matchAll(/\bclass\b[^{]*\{/g)){
   let i=m.index+m[0].length,depth=1;
   while(i<code.length&&depth>0){
     if(depth===1){
       const f=/^\s*(?:static\s+|readonly\s+|public\s+|private\s+|protected\s+|#)?([A-Za-z_$][\w$]*)\s*(?::[^=;{]+)?(?=[=;])/.exec(code.slice(i));
       if(f)d.add(f[1]);
     }
     if(code[i]==='{')depth++;else if(code[i]==='}')depth--;
     i++;
   }
 }
 return d;
}
function scan(label,src){
 const code=strip(src),d=declared(code),hits=[];
 const lines=code.split('\n');
 lines.forEach((line,idx)=>{
  for(const m of line.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(\+\+|--|\+=|-=|\*=|\/=|%=|\*\*=|&&=|\|\|=|\?\?=|=(?![=>]))/g)){
   const name=m[1]; if(d.has(name))continue;
   if(['if','for','while','switch','return','typeof','case','else','do'].includes(name))continue;
   hits.push(`${label}:${idx+1}: ${name} ${m[2]} :: ${line.trim().slice(0,160)}`);
  }
  for(const m of line.matchAll(/(\+\+|--)\s*([A-Za-z_$][\w$]*)/g)){if(!d.has(m[2]))hits.push(`${label}:${idx+1}: ${m[1]}${m[2]} :: ${line.trim().slice(0,160)}`)}
 });
 return hits;
}

function* walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())yield*walk(p);else if(/\.(?:mjs|js)$/.test(e.name))yield p}}

// The gate must actually catch the two historical shapes.
assert.ok(scan('synthetic', 'slice = mount();').length === 1, 'gate misses undeclared slice assignment');
assert.ok(scan('synthetic', 'if (x < best) best = x;').length === 1, 'gate misses undeclared best assignment');
assert.equal(scan('synthetic', 'let slice = null; slice = mount(); const {a: best} = o; best2 = 1;').length, 1,
  'gate must flag only the never-declared name');
assert.ok(scan('synthetic', 'let diag = {}; // diag comment let prepX162 = 0; let sigX = 0;\nprepX162 = 2; sigX = 1;').length === 2, 'gate misses comment-swallowed declarations (Seif phone r166 prepGoalHoldUntil162)');
assert.equal(scan('synthetic', 'const f = ({now = Date.now(), explicit = false} = {}) => { explicit = true; };').length, 0,
  'gate false-positives on destructured params with call defaults');

const hits = [];
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const [i, m] of [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].entries()) {
  if (!/importmap/i.test(m[1])) hits.push(...scan(`index.html#script${i}`, m[2]));
}
let files = 0;
for (const f of walk(join(root, 'src'))) { hits.push(...scan(f.slice(root.length), readFileSync(f, 'utf8'))); files++; }
hits.push(...scan('sw.js', readFileSync(join(root, 'sw.js'), 'utf8')));
assert.deepEqual(hits, [], `undeclared assignments (boot ReferenceError risk):\n${hits.join('\n')}`);
console.log(`undeclared-assignments: OK (index inline scripts + ${files} src files + sw.js)`);
