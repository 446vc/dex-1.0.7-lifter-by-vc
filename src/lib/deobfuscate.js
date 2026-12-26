import { tokenize, outerFields, readDecoder, environment, evaluate } from './lexer.js';

const mod = (n, m) => ((n % m) + m) % m;
const ror = (n, b) => ((n >>> b) | (n << (32 - b))) >>> 0;
const rol = (n, b) => ((n << b) | (n >>> (32 - b))) >>> 0;
const xor = (a, b) => (a ^ b) >>> 0;
const u32 = (a, i) => ((a[i] || 0) + (a[i + 1] || 0) * 256 + (a[i + 2] || 0) * 65536 + (a[i + 3] || 0) * 16777216) >>> 0;

function rc4(data, key) {
  const s = Array.from({ length: 256 }, (_, i) => i);
  let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) % 256; [s[i], s[j]] = [s[j], s[i]]; }
  let a = 0; j = 0;
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) { a = (a + 1) % 256; j = (j + s[a]) % 256; [s[a], s[j]] = [s[j], s[a]]; out[i] = data[i] ^ s[(s[a] + s[j]) % 256]; }
  return out;
}

function base85(value, dictionary) {
  if (!value.startsWith('DEX&')) throw new Error('Dexfuscator payload marker not found.');
  const expanded = [...value.slice(4)].map(c => dictionary[c] ?? c).join('');
  if (expanded.length % 5 !== 0) throw new Error(`Invalid base85 payload length (${expanded.length}).`);
  const out = new Uint8Array(expanded.length / 5 * 4);
  for (let i = 0, j = 0; i < expanded.length; i += 5, j += 4) {
    let n = 0;
    for (let k = 0; k < 5; k++) { const digit = expanded.charCodeAt(i + k) - 38; if (digit < 0 || digit > 84) throw new Error(`Invalid base85 digit at ${i + k}.`); n = n * 85 + digit; }
    if (n > 0xffffffff) throw new Error('Invalid base85 group.');
    out[j] = n & 255; out[j + 1] = (n >>> 8) & 255; out[j + 2] = (n >>> 16) & 255; out[j + 3] = (n >>> 24) & 255;
  }
  return { out, expanded };
}

function constants(data, keys) {
  const count = u32(data, 0);
  if (count > 100000) throw new Error('Invalid constant pool size.');
  const offsets = new Map();
  let offset = 4;
  for (let index = 1; index <= count; index++) {
    offsets.set(index, offset);
    if (offset + 7 > data.length) throw new Error('Truncated constant pool.');
    offset += 7 + u32(data, offset + 3);
  }
  const cache = new Map();
  const get = index => {
    if (cache.has(index)) return cache.get(index);
    if (!offsets.has(index)) throw new Error(`Invalid constant index ${index}.`);
    const pos = offsets.get(index), type = data[pos], shift = data[pos + 1], keyIndex = data[pos + 2], length = u32(data, pos + 3);
    if (pos + 7 + length > data.length) throw new Error('Truncated constant data.');
    const key = keys[keyIndex - 1];
    if (key === undefined) throw new Error(`Invalid constant key ${keyIndex}.`);
    const mixed = xor(rol(key, shift), ror(mod(index * 93901, 4294967296), (shift % 7) + 1));
    let state = mixed % 268435456;
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      state = mod(829307 * state + 160273017, 268435456);
      const rotated = rol(mixed, (i % 7) + 1);
      const byte = (Math.floor(rotated / 2 ** ((i % 4) * 8)) & 255);
      const mask = ((Math.floor(state / 4096) & 255) ^ byte ^ ((i * 41) % 256)) & 255;
      bytes[i] = data[pos + 7 + i] ^ mask;
    }
    let value;
    if (type === 1) value = new TextDecoder('utf-8').decode(bytes);
    else if (type === 2) { if (length !== 8) throw new Error('Invalid numeric constant.'); value = new DataView(bytes.buffer).getFloat64(0, true); }
    else throw new Error(`Unsupported constant type ${type}.`);
    cache.set(index, value); return value;
  };
  return { count, get, offset, offsets };
}

function readMaps(source) {
  const maps = [];
  for (const match of source.matchAll(/local\s+([A-Za-z_]\w*)\s*=\s*\{((?:\s*\[\d+\]\s*=\s*\d+\s*,?)+)\}/g)) {
    const map = {};
    for (const pair of match[2].matchAll(/\[(\d+)\]\s*=\s*(\d+)/g)) map[Number(pair[1])] = Number(pair[2]);
    const values = Object.values(map).sort((a, b) => a - b);
    if (values.length >= 3 && values.every((v, i) => v === values[0] + i)) maps.push({ name: match[1], map, values });
  }
  const statement = maps.find(m => m.values.length === 15 && m.values[0] === 1)?.map;
  const expression = maps.find(m => m.values.length === 15 && m.values[0] === 20)?.map;
  const binary = maps.find(m => m.values.length === 16 && m.values[0] === 1)?.map;
  const triples = maps.filter(m => m.values.length === 3 && m.values[0] === 1);
  return statement && expression ? { statement, expression, binary, target: triples[0]?.map, unary: triples[1]?.map } : null;
}

function parseAST(data, maps = null) {
  let pos = 0, nodes = 0;
  const byte = () => { if (pos >= data.length) throw new Error('Truncated AST.'); return data[pos++]; };
  const mapped = (kind, value) => { if (!maps?.[kind]) return value; const result = maps[kind][value]; if (result === undefined) throw new Error(`Invalid ${kind} opcode ${value}.`); return result; };
  const word = () => { if (pos + 4 > data.length) throw new Error('Truncated AST.'); const n = u32(data, pos); pos += 4; return n; };
  const list = fn => { const n = word(); if (n > 100000) throw new Error('Invalid AST list.'); return Array.from({ length: n }, fn); };
  const short = fn => { const n = byte(); if (n > 255) throw new Error('Invalid AST list.'); return Array.from({ length: n }, fn); };
  function target() { const type = mapped('target', byte()); if (type === 1) return [1, word()]; if (type === 2) return [2, expression(), word()]; if (type === 3) return [3, expression(), expression()]; throw new Error(`Unknown target ${type}.`); }
  function statement() {
    if (++nodes > 100000) throw new Error('AST is too complex.');
    const type = mapped('statement', byte());
    if (type === 1) return [1, short(word), short(expression)];
    if (type === 2) return [2, short(target), short(expression)];
    if (type === 3) return [3, mapped('binary', byte()), target(), expression()];
    if (type === 4) { const mode = byte(); const name = mode === 1 ? word() : target(); return [4, mode, name, short(word), byte() === 1, list(statement)]; }
    if (type === 5) { const branches = short(() => [expression(), list(statement)]); const hasElse = byte() === 1; return [5, branches, hasElse ? list(statement) : null]; }
    if (type === 6) return [6, expression(), list(statement)];
    if (type === 7) return [7, list(statement), expression()];
    if (type === 8) { const name = word(), start = expression(), end = expression(), hasStep = byte() === 1, step = hasStep ? expression() : null; return [8, name, start, end, step, list(statement)]; }
    if (type === 9) return [9, short(word), short(expression), list(statement)];
    if (type === 10) return [10, short(expression)];
    if (type === 11) return [11];
    if (type === 12) return [12];
    if (type === 13) return [13, list(statement)];
    if (type === 14) return [14, expression()];
    if (type === 15) return [15, word()];
    throw new Error(`Unknown statement type ${type}.`);
  }
  function expression() {
    if (++nodes > 100000) throw new Error('AST is too complex.');
    const type = mapped('expression', byte());
    if (type === 20) return [20];
    if (type === 21) return [21, byte() === 1];
    if (type === 22) return [22];
    if (type === 23) return [23, word()];
    if (type === 24) return [24, word()];
    if (type === 25) return [25, mapped('unary', byte()), expression()];
    if (type === 26) return [26, mapped('binary', byte()), expression(), expression()];
    if (type === 27) return [27, short(() => [expression(), expression()]), expression()];
    if (type === 28) return [28, short(word), byte() === 1, list(statement)];
    if (type === 29) return [29, list(() => { const field = byte(); if (field === 1) return [1, expression()]; if (field === 2) return [2, word(), expression()]; if (field === 3) return [3, expression(), expression()]; throw new Error(`Unknown table field ${field}.`); })];
    if (type === 30) return [30, expression(), word()];
    if (type === 31) return [31, expression(), expression()];
    if (type === 32) return [32, expression(), short(expression)];
    if (type === 33) return [33, expression(), word(), short(expression)];
    if (type === 34) return [34, expression()];
    throw new Error(`Unknown expression type ${type}.`);
  }
  const root = list(statement);
  return { root, pos, nodes };
}

const binary = { 1: '+', 2: '-', 3: '*', 4: '/', 5: '//', 6: '%', 7: '^', 8: '..', 9: '==', 10: '~=', 11: '<', 12: '<=', 13: '>', 14: '>=', 15: 'and', 16: 'or' };
const unary = { 1: 'not ', 2: '-', 3: '#' };
const keywords = new Set('and break do else elseif end false for function if in local nil not or repeat return then true until while continue'.split(' '));
const identifier = s => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !keywords.has(s);
const quote = s => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\0/g, '\\0')}"`;

function render(root, get, options = {}) {
  const lines = [];
  const indent = n => '  '.repeat(n);
  const name = index => { const value = get(index); if (typeof value !== 'string') throw new Error('Invalid name constant.'); return value; };
  const target = node => node[0] === 1 ? name(node[1]) : node[0] === 2 ? `${expr(node[1])}.${identifier(name(node[2])) ? name(node[2]) : `[${quote(name(node[2]))}]`}` : `${expr(node[1])}[${expr(node[2])}]`;
  const precedence = { 1: 5, 2: 5, 3: 6, 4: 6, 5: 6, 6: 6, 7: 8, 8: 4, 9: 3, 10: 3, 11: 3, 12: 3, 13: 3, 14: 3, 15: 2, 16: 1 };
  const expr = (node, parent = 0, side = 'left', level = 0) => {
    if (!node) return 'nil';
    const wrap = (text, prec) => prec < parent ? `(${text})` : text;
    switch (node[0]) {
      case 20: return 'nil';
      case 21: return String(node[1]);
      case 22: return '...';
      case 23: { const value = get(node[1]); if (typeof value === 'string') return quote(value); if (typeof value === 'number') return Number.isFinite(value) ? String(value) : value < 0 ? '(-math.huge)' : value > 0 ? 'math.huge' : '(0/0)'; return String(value); }
      case 24: return name(node[1]);
      case 25: return wrap(`${unary[node[1]]}${expr(node[2], 7, 'right', level)}`, 7);
      case 26: { const p = precedence[node[1]]; const right = node[1] === 7 || node[1] === 8; return wrap(`${expr(node[2], p + (right ? 1 : 0), 'left', level)} ${binary[node[1]]} ${expr(node[3], p + (right ? 0 : 1), 'right', level)}`, p); }
      case 27: return `(if ${node[1].map(([condition, value]) => `${expr(condition, 0, 'left', level)} then ${expr(value, 0, 'left', level)}`).join(' elseif ')} else ${expr(node[2], 0, 'left', level)})`;
      case 28: return `function(${node[1].map(name).join(', ')}${node[2] ? `${node[1].length ? ', ' : ''}...` : ''})\n${body(node[3], level + 1)}\n${indent(level)}end`;
      case 29: return `{${node[1].map(field => field[0] === 1 ? expr(field[1], 0, 'left', level) : field[0] === 2 ? `${identifier(name(field[1])) ? name(field[1]) : `[${quote(name(field[1]))}]`} = ${expr(field[2], 0, 'left', level)}` : `[${expr(field[1], 0, 'left', level)}] = ${expr(field[2], 0, 'left', level)}`).join(', ')}}`;
      case 30: return `${expr(node[1])}.${identifier(name(node[2])) ? name(node[2]) : `[${quote(name(node[2]))}]`}`;
      case 31: return `${expr(node[1])}[${expr(node[2])}]`;
      case 32: return `${expr(node[1])}(${node[2].map(expr).join(', ')})`;
      case 33: return `${expr(node[1])}:${name(node[2])}(${node[3].map(expr).join(', ')})`;
      case 34: return `(${expr(node[1])})`;
      default: throw new Error(`Unknown expression ${node[0]}.`);
    }
  };
  const body = (nodes, level) => nodes.map(node => statement(node, level)).filter(Boolean).join('\n');
  const statement = (node, level) => {
    const pad = indent(level);
    switch (node[0]) {
      case 1: return `${pad}local ${node[1].map(name).join(', ')}${node[2].length ? ` = ${node[2].map(expr).join(', ')}` : ''}`;
      case 2: return `${pad}${node[1].map(target).join(', ')} = ${node[2].map(expr).join(', ')}`;
      case 3: return `${pad}${target(node[2])} ${binary[node[1]]}= ${expr(node[3])}`;
      case 4: if (node[1] === 1) return `${pad}local function ${name(node[2])}(${node[3].map(name).join(', ')}${node[4] ? `${node[3].length ? ', ' : ''}...` : ''})\n${body(node[5], level + 1)}\n${pad}end`; { const fn = node[1] === 2 && node[2][0] === 2 ? `${expr(node[2][1])}:${name(node[2][2])}` : target(node[2]); return `${pad}function ${fn}(${node[3].map(name).join(', ')}${node[4] ? `${node[3].length ? ', ' : ''}...` : ''})\n${body(node[5], level + 1)}\n${pad}end`; }
      case 5: return `${pad}if ${expr(node[1][0][0])} then\n${body(node[1][0][1], level + 1)}${node[1].slice(1).map(([condition, block]) => `\n${pad}elseif ${expr(condition)} then\n${body(block, level + 1)}`).join('')}${node[2] ? `\n${pad}else\n${body(node[2], level + 1)}` : ''}\n${pad}end`;
      case 6: return `${pad}while ${expr(node[1])} do\n${body(node[2], level + 1)}\n${pad}end`;
      case 7: return `${pad}repeat\n${body(node[1], level + 1)}\n${pad}until ${expr(node[2])}`;
      case 8: return `${pad}for ${name(node[1])} = ${expr(node[2])}, ${expr(node[3])}${node[4] ? `, ${expr(node[4])}` : ''} do\n${body(node[5], level + 1)}\n${pad}end`;
      case 9: return `${pad}for ${node[1].map(name).join(', ')} in ${node[2].map(expr).join(', ')} do\n${body(node[3], level + 1)}\n${pad}end`;
      case 10: return `${pad}return${node[1].length ? ` ${node[1].map(expr).join(', ')}` : ''}`;
      case 11: return `${pad}break`;
      case 12: return `${pad}continue`;
      case 13: return `${pad}do\n${body(node[1], level + 1)}\n${pad}end`;
      case 14: return `${pad}${expr(node[1])}`;
      case 15: { const text = name(node[1]); if (options.guards !== false && (text.startsWith('-- Protected by Dex Utility') || /^-- [A-Za-z0-9]{64}$/.test(text))) return ''; return `${pad}${text.startsWith('--') ? text : `-- ${text}`}`; }
      default: throw new Error(`Unknown statement ${node[0]}.`);
    }
  };
  const clean = nodes => {
    if (options.guards === false) return nodes;
    const version = nodes.findIndex(node => node[0] === 1 && node[1].some(i => name(i) === 'DEX__VERSION'));
    const gate = nodes.findIndex(node => node[0] === 1 && node[1].some(i => name(i) === '__DEX_GATE_RESULTS'));
    const guard = version >= 0 && gate >= 0 ? nodes.findIndex((node, i) => i > gate && node[0] === 13) : -1;
    return nodes.filter((node, index) => {
      if (guard >= 0 && index <= guard) return false;
      if (node[0] === 15) { const text = name(node[1]); if (text.startsWith('-- Protected by Dex Utility') || /^-- [A-Za-z0-9]{64}$/.test(text)) return false; }
      if (node[0] === 1 && node[1].some(i => name(i).startsWith('__DEX_'))) return false;
      if (node[0] === 13 && node[1].some(s => s[0] === 4 && s[2] && typeof s[2] === 'number' && name(s[2]).startsWith('__DEX_'))) return false;
      return true;
    });
  };
  const code = body(clean(root), 0);
  return code.trim() + '\n';
}

export function extract(source) {
  const decoder = readDecoder(source), env = environment(decoder), fields = outerFields(tokenize(source));
  let payload, dictionary, keys;
  for (const field of fields) {
    if (field.value.some(t => t.type === 'string' && t.value.startsWith('DEX&'))) { payload = evaluate(field.value, env); continue; }
    if (field.value[0]?.value === '{') {
      try { const value = evaluate(field.value, env); if (value['}'] && value['~'] && value['%']) dictionary = value; if (value[1] !== undefined && value[16] !== undefined && Object.keys(value).length === 16 && typeof value[1] === 'number') keys = Array.from({ length: 16 }, (_, i) => value[i + 1]); } catch { /* not a data field */ }
    }
  }
  if (!payload || !dictionary || !keys) throw new Error('Could not locate the payload, shorthand dictionary, or encryption keys.');
  const { out, expanded } = base85(payload, dictionary);
  const header = { f: u32(out, 0), e: u32(out, 4), z: u32(out, 8), l: u32(out, 12), w: u32(out, 16) };
  if (header.f !== xor(keys[0], keys[1])) throw new Error('Payload integrity check failed (header/key mismatch).');
  const declared = 20 + header.z + header.l + header.w;
  if (out.length < declared || out.length - declared > 3) throw new Error(`Unexpected payload size (${out.length} vs ${declared}).`);
  const stream = rc4(out.slice(20, declared), keys.map((k, i) => ((k ^ (header.e >>> ((i % 4) * 8))) & 255)));
  const pool = constants(stream.slice(0, header.z), keys);
  const astData = rc4(stream.slice(header.z, header.z + header.l), keys.map((k, i) => (k >>> ((i % 4) * 8)) & 255));
  const ast = parseAST(astData, readMaps(source));
  return { header, expanded, pool, ast, keys, payload, stream };
}

export function deobfuscate(source, options = { guards: true, formatting: true }) {
  const start = performance.now();
  if (!source.trim()) throw new Error('Paste Lua code or upload a file to get started.');
  if (source.length > 5 * 1024 * 1024) throw new Error('Please choose a file smaller than 5 MB.');
  const data = extract(source);
  let code = render(data.ast.root, data.pool.get, options);
  if (options.formatting === false) code = tokenize(code).map(t => code.slice(t.start, t.end)).join(' ') + '\n';
  return { code, stats: { input: new Blob([source]).size, output: new Blob([code]).size, duration: Math.round(performance.now() - start), statements: data.ast.root.length, constants: data.pool.count } };
}
