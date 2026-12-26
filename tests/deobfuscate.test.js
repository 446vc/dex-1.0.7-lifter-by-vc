import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deobfuscate, extract } from '../src/lib/deobfuscate.js';
import { tokenize } from '../src/lib/lexer.js';

for (const name of ['small', 'medium', 'gui']) {
  test(`v1.0.7 ${name}: recovered Lua matches the original`, () => {
    const source = fs.readFileSync(`public/samples/${name}.obfuscated.lua`, 'utf8');
    const expected = fs.readFileSync(`public/samples/${name}.lua`, 'utf8');
    const result = deobfuscate(source);
    const actual = tokenize(result.code).map(t => [t.type, t.value]);
    const reference = tokenize(expected).map(t => [t.type, t.value]);
    assert.deepEqual(actual, reference);
    assert.ok(result.stats.duration >= 0);
    assert.ok(result.stats.input > result.stats.output);
  });
}

test('all three v1.0.7 payloads have valid headers and complete ASTs', () => {
  for (const name of ['small', 'medium', 'gui']) {
    const source = fs.readFileSync(`public/samples/${name}.obfuscated.lua`, 'utf8');
    const data = extract(source);
    assert.equal(data.header.f, (data.keys[0] ^ data.keys[1]) >>> 0);
    assert.equal(data.pool.offset, data.header.z);
    assert.equal(data.ast.pos, data.header.l);
    assert.ok(data.pool.count > 1000);
  }
});

test('formatting can be disabled without changing recovered tokens', () => {
  const source = fs.readFileSync('public/samples/gui.obfuscated.lua', 'utf8');
  const formatted = deobfuscate(source, { guards: true, formatting: true });
  const compact = deobfuscate(source, { guards: true, formatting: false });
  assert.deepEqual(tokenize(compact.code).map(t => [t.type, t.value]), tokenize(formatted.code).map(t => [t.type, t.value]));
  assert.equal(compact.code.split('\n').length, 2);
});

test('invalid input is rejected without execution', () => {
  assert.throws(() => deobfuscate('print("not obfuscated")'), /payload marker/i);
  assert.throws(() => deobfuscate(''), /paste lua/i);
});
