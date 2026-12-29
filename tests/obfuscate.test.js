import test from 'node:test';
import assert from 'node:assert/strict';
import luaparse from 'luaparse';
import { decodeEncodedBytes, obfuscateLua } from '../src/lib/obfuscate.js';
import { createScript, deleteScript, fetchScript, getMeta, updateScript } from '../api/_lib/service.js';

const parses = code => assert.doesNotThrow(() => luaparse.parse(code));

function decodedStrings(code) {
  const match = code.match(/-\((\d+)\+i\*(\d+)\)/);
  assert.ok(match, 'decoder key/step present');
  const key = Number(match[1]);
  const step = Number(match[2]);
  const out = [];
  for (const m of code.matchAll(/\(\{([0-9,\n]*)\}\)/g)) {
    const bytes = m[1].trim() ? m[1].split(',').map(s => Number(s.trim())) : [];
    out.push(new TextDecoder().decode(decodeEncodedBytes(bytes, key, step)));
  }
  return out;
}

test('strings are encrypted and decode back', () => {
  const { code, stats } = obfuscateLua('print("hello 107")', { seed: 42 });
  assert.ok(!code.includes('hello 107'));
  assert.equal(stats.strings, 1);
  assert.deepEqual(decodedStrings(code), ['hello 107']);
  parses(code);
});

test('escapes and long strings round-trip', () => {
  const src = String.raw`local s = "a\n\65\x42" print(s) local l = [[x\ny]] print("done")`;
  const { code } = obfuscateLua(src, { seed: 42 });
  assert.deepEqual(decodedStrings(code), ['a\nAB', String.raw`x\ny`, 'done']);
  parses(code);
});

test('string call sugar stays a call', () => {
  const { code } = obfuscateLua('print"hi there"', { seed: 42 });
  assert.match(code, /print\(/);
  assert.ok(!code.includes('hi there'));
  parses(code);
});

test('numbers are encoded and locals renamed, globals kept', () => {
  const src = 'local total = 107 print(total, game)';
  const { code, stats } = obfuscateLua(src, { seed: 42 });
  assert.ok(!/\b107\b/.test(code));
  assert.ok(!/\blocal total\b/.test(code));
  assert.match(code, /print\([^\n]*game\)/);
  assert.ok(stats.renamed >= 2);
  parses(code);
});

test('shadowing gets separate names and method self is kept', () => {
  const src = 'local x = 1 do local x = 2 print(x) end print(x) local t = {} function t:m(a) return self, a end';
  const { code } = obfuscateLua(src, { seed: 42 });
  const names = [...code.matchAll(/local (_[A-Za-z0-9]+) =/g)].map(m => m[1]);
  assert.ok(names.length >= 3);
  assert.equal(new Set(names).size, names.length);
  assert.match(code, /return self,/);
  parses(code);
});

test('comments are stripped', () => {
  const { code } = obfuscateLua('-- secret note\nprint(1) -- tail\n--[[\nblock\n]]\nprint(2)', { seed: 42 });
  assert.ok(!code.includes('secret note'));
  assert.ok(!code.includes('block'));
  parses(code);
});

test('Luau-only syntax falls back to token mode', () => {
  const src = 'local function f(a:number) a += 1 return a end print("leakme-not")';
  const { code, stats } = obfuscateLua(src, { seed: 42 });
  assert.equal(stats.mode, 'token');
  assert.ok(!code.includes('leakme-not'));
  assert.match(code, /a \+= 1/);
});

const goodHeaders = { 'user-agent': 'Roblox/WinInet' };

test('one-time loadstring burns after the first good fetch only', async () => {
  const created = await createScript({ code: 'print("burn-after-reading")', options: { engine: 'lite' } });
  assert.ok(created.id && created.fetchToken && created.manageSecret);
  assert.equal((await fetchScript(created.id, { token: 'wrong', headers: goodHeaders })).status, 'forbidden');
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: { 'user-agent': 'curl/8.0' } })).status, 'blocked');
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: { 'user-agent': 'Mozilla/5.0', 'sec-fetch-mode': 'navigate' } })).status, 'blocked');
  const first = await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders });
  assert.equal(first.status, 'ok');
  assert.ok(!first.code.includes('burn-after-reading'));
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders })).status, 'notfound');
});

test('reusable loadstring, manage secret and delete', async () => {
  const created = await createScript({ code: 'print("keep-me")', options: { oneTime: false, engine: 'lite' } });
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders })).status, 'ok');
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders })).status, 'ok');
  assert.equal((await getMeta(created.id, 'bad')).status, 'forbidden');
  assert.equal((await getMeta(created.id, created.manageSecret)).status, 'ok');
  assert.equal((await updateScript({ id: created.id, secret: created.manageSecret, code: 'print("v2")', options: { oneTime: false, engine: 'lite' } })).status, 'ok');
  assert.equal((await deleteScript(created.id, 'bad')).status, 'forbidden');
  assert.equal((await deleteScript(created.id, created.manageSecret)).status, 'ok');
  assert.equal((await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders })).status, 'notfound');
});

test('IB engines require the IB service, and use it when configured', async () => {
  const prevUrl = process.env.IB_SERVICE_URL;
  const prevFetch = globalThis.fetch;
  try {
    delete process.env.IB_SERVICE_URL;
    await assert.rejects(
      createScript({ code: 'print(1)', options: { engine: 'ib3' } }),
      /not deployed yet/,
    );

    process.env.IB_SERVICE_URL = 'http://ib.invalid/';
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, engine: calls[0].body.engine, code: '-- fake ib3 vm output\nprint(1)', ms: 12 }),
      };
    };
    const created = await createScript({ code: 'print("real-ib-input")', options: { engine: 'ib3', oneTime: false } });
    assert.equal(created.engine, 'ib3');
    assert.match(created.code, /fake ib3 vm output/);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'http://ib.invalid/obfuscate');
    assert.equal(calls[0].body.engine, 'ib3');
    assert.equal(calls[0].body.code, 'print("real-ib-input")');
    const fetched = await fetchScript(created.id, { token: created.fetchToken, headers: goodHeaders });
    assert.equal(fetched.status, 'ok');
    assert.match(fetched.code, /fake ib3 vm output/);
    await deleteScript(created.id, created.manageSecret);
  } finally {
    if (prevUrl === undefined) delete process.env.IB_SERVICE_URL;
    else process.env.IB_SERVICE_URL = prevUrl;
    globalThis.fetch = prevFetch;
  }
});

test('hosted code never contains the plaintext and expiry is stored', async () => {
  const created = await createScript({ code: 'print("expiry-check")', options: { expireHours: 24, engine: 'lite' } });
  assert.ok(created.expiresAt > Date.now());
  assert.ok(!created.code.includes('expiry-check'));
  await deleteScript(created.id, created.manageSecret);
});
