// Regression r107: build r101 (049ad8d) put closing braces inside a
// `// liveRegion101 }` line comment, so the main module script threw
// "SyntaxError: Unexpected end of input", loading stuck at 11%, and every
// later build (r102-r106) inherited the break. Nobody ran a syntax check
// before pushing, so a broken index.html reached GitHub Pages.
//
// Gate: run `node tests/index-syntax.test.mjs` BEFORE every push that
// touches index.html, sw.js, src/, tests/ or tools/. The GitHub Actions
// workflow .github/workflows/syntax-gate.yml runs the same check on push,
// but Pages publishes from main regardless of CI, so the pre-push run is
// the real prevention; CI is the alarm if it was skipped.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8');

// index.html must be complete, not truncated mid-script.
assert.match(html.trimEnd(), /<\/html>$/, 'index.html does not end with </html> (truncated?)');

const tmp = mkdtempSync(join(tmpdir(), 'ya-osta-syntax-'));
const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
assert.ok(scripts.length >= 5, `expected inline scripts in index.html, found ${scripts.length}`);

let checked = 0;
scripts.forEach(([, attrs, body], i) => {
  if (/importmap/i.test(attrs)) {
    JSON.parse(body); // importmap must stay valid JSON
    return;
  }
  const file = join(tmp, `inline-${i}.${/type="module"/i.test(attrs) ? 'mjs' : 'js'}`);
  writeFileSync(file, body);
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  checked++;
});
assert.ok(checked >= 5, `only ${checked} inline scripts syntax-checked`);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.(?:mjs|js)$/.test(entry.name)) yield path;
  }
}

let modules = 0;
for (const dir of ['src', 'tests', 'tools']) {
  for (const file of walk(join(root, dir))) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    modules++;
  }
}
execFileSync(process.execPath, ['--check', join(root, 'sw.js')], { stdio: 'pipe' });
modules++;

// Regression r148: r143-r147 hero pre-start block used `best` without
// declaring it, so boot threw "ReferenceError: best is not defined" at
// 58% on every reload, mislabelled non-fatal. Pin the declaration before
// first use, and pin fatal-code-error handling in the loader.
{
  // r315: the heroMesh call gained { wrench: true } (r245), so match the
  // declaration prefix, not the exact old call, or this gate false-fails.
  // Anchor at line start and require exactly one match, so a copy inside
  // a comment or string cannot become the block start.
  const starts = [...html.matchAll(/^const\s+heroMesh\s*=\s*makeHero\(\s*THREE(?=\s*[,)])/gm)];
  assert.equal(starts.length, 1, `expected one heroMesh declaration, found ${starts.length}`);
  const start = starts[0].index;
  const end = html.indexOf('scene.add(heroMesh);', start);
  assert.ok(end > start, 'scene.add(heroMesh); not found after heroMesh declaration');
  const block = html.slice(start, end);
  const decl = block.match(/\blet\s+best\s*=\s*null\s*;/);
  assert.ok(decl, 'hero pre-start block must declare `let best = null;`');
  assert.ok(block.search(/\bbest\b/) === decl.index + decl[0].indexOf('best'),
    '`best` used before declaration');
  assert.ok(html.includes('fatalCodeError'), 'loader must treat code errors as fatal');
}

console.log(`index-syntax: OK (${checked} inline scripts, ${modules} module files)`);
