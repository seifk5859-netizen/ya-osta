// حزمة (p) تمارا: تكستشرات AI WebP للطرق/الأرصفة/أثاث الشارع (seq466/467)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const ASSETS = [
  ['assets/textures/road-asphalt.webp', 1024, 1024],
  ['assets/textures/sidewalk-paving.webp', 1024, 512],
  ['assets/textures/street-furniture.webp', 1024, 1024],
];
function webpDims(b) {
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21);
    return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  throw new Error('unknown webp chunk ' + kind);
}
for (const [path, w, h] of ASSETS) {
  test(path + ' webp dims+size', () => {
    const b = readFileSync(new URL('../' + path, import.meta.url));
    assert.deepEqual(webpDims(b), [w, h]);
    assert.ok(statSync(new URL('../' + path, import.meta.url)).size < 256 * 1024,
      path + ' must stay under 256KiB');
  });
}
test('city.mjs wires all three textures with fallback kept', () => {
  const src = readFileSync(new URL('../src/city/city.mjs', import.meta.url), 'utf8');
  for (const [path] of ASSETS) assert.ok(src.includes(path.split('/').pop()), path);
  assert.ok(src.includes('roadTexture') && src.includes('sidewalkTexture')
    && src.includes('streetFurnitureTexture'));
  // البديل الإجرائي/اللون يفضل موجود قبل التحميل ولو فشل
  assert.ok(src.includes('map: asphaltTex') && src.includes('color: 0xcbbfa5'));
  assert.ok(src.includes('SRGBColorSpace') && src.includes('RepeatWrapping'));
});
