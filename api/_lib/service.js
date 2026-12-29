// tungvctung hosted-loadstring service.
// Protections on every hosted script:
// - unguessable id + separate fetch key in the loadstring URL (?k=...)
// - one-time links (default): the server deletes the script right after
//   the first successful fetch, so it disappears once it has run
// - anti-get: known scraper/bot user-agents and direct browser
//   navigation (Sec-Fetch-Mode: navigate) are refused; refused tries do
//   NOT burn a one-time link
// - optional expiry (TTL) after which the link is dead
// - no public listing or metadata without the owner's manage secret
import { randomBytes, randomInt } from 'node:crypto';
import { obfuscateLua } from '../../src/lib/obfuscate.js';
import { persistent, storeDelete, storeGet, storeSet } from './store.js';

const MAX_CODE_CHARS = 200000;
const ID_PATTERN = /^[A-Za-z0-9]{6,40}$/;
const SCRAPER_UA = /curl|wget|python-requests|python-httpx|Go-http-client|Postman|Insomnia|axios|node-fetch|node\.js|scrapy|masscan|zgrab|httpie|libwww-perl|Java\/|okhttp|Dart\/|Deno\/|Bun\//i;

function randomToken(length) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function fail(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  throw err;
}

// Engines: 'ib3' and 'ib1' run the real IronBrew engines on the IB
// service (obfuscator/server, .NET - Vercel functions cannot run .NET).
// 'lite' is the built-in JS engine (strings/numbers/renames), kept as a
// fallback. IB_SERVICE_URL points at the deployed IB server.
export function ibServiceUrl() {
  return (process.env.IB_SERVICE_URL || process.env.TUNGVCTUNG_IB_URL || '').replace(/\/+$/, '');
}

export function normalizeEngine(options) {
  const engine = options && options.engine;
  return engine === 'ib1' || engine === 'lite' ? engine : 'ib3';
}

async function obfuscateViaIB(engine, code) {
  const base = ibServiceUrl();
  if (!base) {
    fail(`${engine.toUpperCase()} engine service is not deployed yet. Deploy obfuscator/server (see obfuscator/README.md) and set IB_SERVICE_URL, or switch the engine to Web lite.`, 503);
  }
  let response;
  try {
    response = await fetch(`${base}/obfuscate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ engine, code }),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    fail(`${engine.toUpperCase()} engine service is unreachable right now. Try again in a minute, or use Web lite.`, 502);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.code !== 'string' || !data.code) {
    const detail = data.error || `IB service failed (${response.status})`;
    fail(`${engine.toUpperCase()}: ${detail}`, response.status === 400 ? 400 : 502);
  }
  return {
    code: data.code,
    stats: {
      engine,
      mode: engine,
      strings: 0,
      numbers: 0,
      renamed: 0,
      bytesIn: Buffer.byteLength(code, 'utf8'),
      bytesOut: Buffer.byteLength(data.code, 'utf8'),
    },
  };
}

async function obfuscateForHost(code, options) {
  if (typeof code !== 'string' || !code.trim()) fail('Paste a script first.');
  if (code.length > MAX_CODE_CHARS) fail('That script is too large to host. Keep it under 200,000 characters.');
  const engine = normalizeEngine(options);
  if (engine !== 'lite') return obfuscateViaIB(engine, code);
  const result = obfuscateLua(code, {
    encryptStrings: options.encryptStrings !== false,
    encodeNumbers: options.encodeNumbers !== false,
    renameLocals: options.renameLocals !== false,
    seed: randomInt(0x7fffffff),
  });
  return { code: result.code, stats: { ...result.stats, engine: 'lite' } };
}

function expiryFrom(options, now) {
  const hours = Number(options.expireHours);
  if (!Number.isFinite(hours) || hours <= 0) return null;
  const clamped = Math.min(Math.max(hours, 1), 8760);
  return now + clamped * 3600 * 1000;
}

export function isBlockedFetch(headers = {}) {
  const ua = String(headers['user-agent'] || '');
  if (!ua) return true;
  if (SCRAPER_UA.test(ua)) return true;
  const fetchMode = String(headers['sec-fetch-mode'] || '').toLowerCase();
  if (fetchMode === 'navigate' || fetchMode === 'no-cors' && headers['sec-fetch-dest'] === 'document') return true;
  return false;
}

export function health() {
  return {
    ok: true,
    name: 'tungvctung',
    engine: 'tungvctung-js-1',
    ibService: {
      configured: Boolean(ibServiceUrl()),
      engines: ['ib3', 'ib1'],
    },
    storage: persistent ? 'kv' : 'memory',
    persistent,
    loadstring: 'GET /s/:id?k=:fetchToken',
  };
}

export async function createScript(input = {}) {
  const code = input.code;
  const options = input.options && typeof input.options === 'object' ? input.options : {};
  const { code: obfuscated, stats } = await obfuscateForHost(code, options);
  const now = Date.now();
  const id = randomToken(16);
  const record = {
    id,
    fetchToken: randomToken(16),
    manageSecret: randomBytes(16).toString('hex'),
    code: `-- tungvctung loadstring ${id}\n${obfuscated}`,
    createdAt: now,
    expiresAt: expiryFrom(options, now),
    oneTime: options.oneTime !== false,
    hits: 0,
    inputBytes: stats.bytesIn,
    outputBytes: stats.bytesOut,
  };
  await storeSet(id, record);
  return {
    id: record.id,
    fetchToken: record.fetchToken,
    manageSecret: record.manageSecret,
    path: `/s/${id}?k=${record.fetchToken}`,
    oneTime: record.oneTime,
    expiresAt: record.expiresAt,
    persistent,
    engine: stats.engine,
    stats,
    code: record.code,
  };
}

async function loadLiveRecord(id) {
  if (!ID_PATTERN.test(id || '')) return null;
  const record = await storeGet(id);
  if (!record) return null;
  if (record.expiresAt && Date.now() > record.expiresAt) {
    await storeDelete(id);
    return null;
  }
  return record;
}

export async function fetchScript(id, { token = '', headers = {} } = {}) {
  const record = await loadLiveRecord(id);
  if (!record) return { status: 'notfound' };
  if (!token || token !== record.fetchToken) return { status: 'forbidden', reason: 'token' };
  if (isBlockedFetch(headers)) return { status: 'blocked', reason: 'anti-get' };
  if (record.oneTime) {
    // Burn first, then serve from memory: the link dies the moment it runs.
    await storeDelete(record.id);
    return { status: 'ok', code: record.code, oneTime: true, hits: record.hits + 1 };
  }
  record.hits += 1;
  await storeSet(record.id, record);
  return { status: 'ok', code: record.code, oneTime: false, hits: record.hits };
}

function secretMatches(record, secret) {
  return Boolean(secret) && String(secret) === record.manageSecret;
}

export async function deleteScript(id, secret) {
  const record = await storeGet(id);
  if (!record) return { status: 'notfound' };
  if (!secretMatches(record, secret)) return { status: 'forbidden' };
  await storeDelete(id);
  return { status: 'ok' };
}

export async function updateScript(input = {}) {
  const record = await storeGet(input.id);
  if (!record) return { status: 'notfound' };
  if (!secretMatches(record, input.secret)) return { status: 'forbidden' };
  const options = input.options && typeof input.options === 'object' ? input.options : {};
  const { code: obfuscated, stats } = await obfuscateForHost(input.code, options);
  record.code = `-- tungvctung loadstring ${record.id}\n${obfuscated}`;
  record.hits = 0;
  record.inputBytes = stats.bytesIn;
  record.outputBytes = stats.bytesOut;
  if (options.oneTime !== undefined) record.oneTime = options.oneTime !== false;
  if (options.expireHours !== undefined) record.expiresAt = expiryFrom(options, Date.now());
  await storeSet(record.id, record);
  return {
    status: 'ok',
    id: record.id,
    fetchToken: record.fetchToken,
    path: `/s/${record.id}?k=${record.fetchToken}`,
    oneTime: record.oneTime,
    expiresAt: record.expiresAt,
    persistent,
    stats,
    code: record.code,
  };
}

export async function getMeta(id, secret) {
  const record = await storeGet(id);
  if (!record) return { status: 'notfound' };
  if (!secretMatches(record, secret)) return { status: 'forbidden' };
  return {
    status: 'ok',
    id: record.id,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    oneTime: record.oneTime,
    hits: record.hits,
    inputBytes: record.inputBytes,
    outputBytes: record.outputBytes,
    persistent,
  };
}
