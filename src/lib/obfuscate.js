// tungvctung obfuscator - web engine.
// Runs in the browser and on the server (Vercel functions).
// Protections: per-script rolling string encryption with a generated
// decoder, integer encoding, scope-aware local renaming (AST mode),
// comment stripping and a tungvctung watermark. Luau-only syntax that
// luaparse cannot parse falls back to token mode (strings/numbers only).
import luaparse from 'luaparse';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYWORDS = new Set(['and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'export', 'type']);
const isDigit = c => c >= '0' && c <= '9';
const isAlpha = c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
const isAlnum = c => isAlpha(c) || isDigit(c);
const isHex = c => isDigit(c) || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');

function pushCodePoint(bytes, cp) {
  if (cp < 0x80) bytes.push(cp);
  else if (cp < 0x800) bytes.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
  else if (cp < 0x10000) bytes.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
  else bytes.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
}

export function decodeEncodedBytes(encoded, key, step) {
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    const v = (encoded[i] - (key + (i + 1) * step)) % 256;
    out[i] = v < 0 ? v + 256 : v;
  }
  return out;
}

// Decode a short string literal ("..." or '...', quotes included) to bytes.
function decodeShortString(raw) {
  const bytes = [];
  const quote = raw[0];
  let i = 1;
  while (i < raw.length) {
    const c = raw[i];
    if (c === quote) break;
    if (c === '\\') {
      const n = raw[i + 1];
      if (n === undefined) break;
      if (n === 'a') { bytes.push(7); i += 2; }
      else if (n === 'b') { bytes.push(8); i += 2; }
      else if (n === 'f') { bytes.push(12); i += 2; }
      else if (n === 'n') { bytes.push(10); i += 2; }
      else if (n === 'r') { bytes.push(13); i += 2; }
      else if (n === 't') { bytes.push(9); i += 2; }
      else if (n === 'v') { bytes.push(11); i += 2; }
      else if (n === '\n') { bytes.push(10); i += 2; }
      else if (n === '\r') { bytes.push(10); i += raw[i + 2] === '\n' ? 3 : 2; }
      else if (n === 'z') {
        i += 2;
        while (i < raw.length && ' \t\n\r\v\f'.includes(raw[i])) i++;
      } else if (n === 'x' && isHex(raw[i + 2]) && isHex(raw[i + 3])) {
        bytes.push(parseInt(raw.slice(i + 2, i + 4), 16)); i += 4;
      } else if (n === 'u' && raw[i + 2] === '{') {
        const close = raw.indexOf('}', i + 3);
        if (close === -1) { i += 2; continue; }
        pushCodePoint(bytes, parseInt(raw.slice(i + 3, close), 16) || 0);
        i = close + 1;
      } else if (isDigit(n)) {
        let j = i + 1, digits = '';
        while (j < raw.length && digits.length < 3 && isDigit(raw[j])) digits += raw[j++];
        bytes.push(parseInt(digits, 10) & 0xFF);
        i = j;
      } else {
        pushCodePoint(bytes, n.codePointAt(0));
        i += 2;
      }
      continue;
    }
    const cp = raw.codePointAt(i);
    pushCodePoint(bytes, cp);
    i += cp > 0xFFFF ? 2 : 1;
  }
  return bytes;
}

function decodeLongString(inner) {
  let text = inner;
  if (text.startsWith('\r\n')) text = text.slice(2);
  else if (text.startsWith('\n') || text.startsWith('\r')) text = text.slice(1);
  const bytes = [];
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i);
    pushCodePoint(bytes, cp);
    i += cp > 0xFFFF ? 2 : 1;
  }
  return bytes;
}

function longBracketAt(src, i) {
  if (src[i] !== '[') return null;
  let j = i + 1;
  while (src[j] === '=') j++;
  if (src[j] !== '[') return null;
  return { level: j - i - 1, openEnd: j + 1 };
}

function findLongClose(src, from, level) {
  const close = ']' + '='.repeat(level) + ']';
  const idx = src.indexOf(close, from);
  return idx === -1 ? -1 : idx + close.length;
}

function scanNumber(src, i) {
  const clean = s => s.replace(/_/g, '');
  if (src[i] === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
    let j = i + 2;
    while (j < src.length && (isHex(src[j]) || src[j] === '_')) j++;
    let isFloat = false;
    if (src[j] === '.' && isHex(src[j + 1])) {
      isFloat = true; j++;
      while (j < src.length && (isHex(src[j]) || src[j] === '_')) j++;
    }
    if (src[j] === 'p' || src[j] === 'P') {
      isFloat = true; j++;
      if (src[j] === '+' || src[j] === '-') j++;
      while (j < src.length && isDigit(src[j])) j++;
    }
    return { end: j, isFloat, value: isFloat ? null : parseInt(clean(src.slice(i + 2, j)), 16) };
  }
  if (src[i] === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
    let j = i + 2;
    while (j < src.length && (src[j] === '0' || src[j] === '1' || src[j] === '_')) j++;
    return { end: j, isFloat: false, value: parseInt(clean(src.slice(i + 2, j)) || '0', 2) };
  }
  let j = i;
  while (j < src.length && (isDigit(src[j]) || src[j] === '_')) j++;
  let isFloat = src[i] === '.';
  if (src[j] === '.' && isDigit(src[j + 1])) {
    isFloat = true; j++;
    while (j < src.length && (isDigit(src[j]) || src[j] === '_')) j++;
  }
  if (src[j] === 'e' || src[j] === 'E') {
    let k = j + 1;
    if (src[k] === '+' || src[k] === '-') k++;
    if (isDigit(src[k])) {
      isFloat = true; j = k;
      while (j < src.length && isDigit(src[j])) j++;
    }
  }
  return { end: j, isFloat, value: isFloat ? null : parseInt(clean(src.slice(i, j)), 10) };
}

function collectTakenNames(source) {
  const taken = new Set();
  for (const m of source.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) taken.add(m[0]);
  return taken;
}

function pickName(rng, prefix, taken) {
  let name;
  do {
    let hex = '';
    for (let k = 0; k < 6; k++) hex += '0123456789abcdef'[Math.floor(rng() * 16)];
    name = `${prefix}_${hex}`;
  } while (taken.has(name));
  taken.add(name);
  return name;
}

// Scope-aware local renaming. Returns edits or null when luaparse cannot
// parse the source (Luau-only syntax), so the caller can use token mode.
function collectRenameEdits(source, rng, taken) {
  let ast;
  try { ast = luaparse.parse(source, { ranges: true }); } catch { return null; }
  const edits = [];
  const used = new Set(taken);
  const scopes = [];
  function junk() {
    let name;
    const chars = 'lI1O0x';
    do {
      const len = 7 + Math.floor(rng() * 5);
      name = '_';
      for (let k = 0; k < len; k++) name += chars[Math.floor(rng() * chars.length)];
    } while (used.has(name));
    used.add(name);
    return name;
  }
  function bind(name, range) {
    const j = junk();
    scopes[scopes.length - 1].set(name, { junk: j });
    if (range) edits.push({ start: range[0], end: range[1], text: j, kind: 'rename' });
  }
  function resolve(name, range) {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const b = scopes[i].get(name);
      if (b) {
        if (b.junk && range) edits.push({ start: range[0], end: range[1], text: b.junk, kind: 'rename' });
        return;
      }
    }
  }
  function walkBlock(body) { for (const s of body || []) walkStmt(s); }
  function handleFunction(node) {
    if (node.isLocal && node.identifier && node.identifier.type === 'Identifier') {
      bind(node.identifier.name, node.identifier.range);
    } else if (node.identifier) {
      walkExpr(node.identifier);
    }
    scopes.push(new Map());
    if (node.isMethod) scopes[scopes.length - 1].set('self', { junk: null });
    for (const p of node.parameters || []) if (p.type === 'Identifier') bind(p.name, p.range);
    walkBlock(node.body);
    scopes.pop();
  }
  function walkStmt(node) {
    if (!node || typeof node !== 'object') return;
    switch (node.type) {
      case 'Chunk': scopes.push(new Map()); walkBlock(node.body); scopes.pop(); break;
      case 'LocalStatement':
        for (const e of node.init || []) walkExpr(e);
        for (const v of node.variables || []) bind(v.name, v.range);
        break;
      case 'AssignmentStatement':
        for (const v of node.variables || []) walkExpr(v);
        for (const e of node.init || []) walkExpr(e);
        break;
      case 'CallStatement': walkExpr(node.expression); break;
      case 'ReturnStatement': for (const e of node.arguments || []) walkExpr(e); break;
      case 'DoStatement': scopes.push(new Map()); walkBlock(node.body); scopes.pop(); break;
      case 'WhileStatement':
        walkExpr(node.condition);
        scopes.push(new Map()); walkBlock(node.body); scopes.pop();
        break;
      case 'RepeatStatement':
        scopes.push(new Map()); walkBlock(node.body); walkExpr(node.condition); scopes.pop();
        break;
      case 'IfStatement':
        for (const clause of node.clauses || []) {
          if (clause.condition) walkExpr(clause.condition);
          scopes.push(new Map()); walkBlock(clause.body); scopes.pop();
        }
        break;
      case 'ForNumericStatement':
        walkExpr(node.start); walkExpr(node.end); if (node.step) walkExpr(node.step);
        scopes.push(new Map());
        if (node.variable) bind(node.variable.name, node.variable.range);
        walkBlock(node.body);
        scopes.pop();
        break;
      case 'ForGenericStatement':
        for (const e of node.iter || []) walkExpr(e);
        scopes.push(new Map());
        for (const v of node.variables || []) bind(v.name, v.range);
        walkBlock(node.body);
        scopes.pop();
        break;
      case 'FunctionDeclaration': handleFunction(node); break;
      case 'BreakStatement': case 'GotoStatement': case 'LabelStatement': break;
      default: genericWalk(node); break;
    }
  }
  function walkExpr(node) {
    if (!node || typeof node !== 'object') return;
    switch (node.type) {
      case 'Identifier': resolve(node.name, node.range); break;
      case 'MemberExpression': walkExpr(node.base); break;
      case 'IndexExpression': walkExpr(node.base); walkExpr(node.index); break;
      case 'CallExpression':
        walkExpr(node.base);
        for (const a of node.arguments || []) walkExpr(a);
        break;
      case 'TableConstructorExpression':
        for (const f of node.fields || []) {
          if (f.type === 'TableKey') { walkExpr(f.key); walkExpr(f.value); }
          else walkExpr(f.value);
        }
        break;
      case 'BinaryExpression': walkExpr(node.left); walkExpr(node.right); break;
      case 'UnaryExpression': walkExpr(node.argument || node.operand); break;
      case 'FunctionDeclaration': handleFunction(node); break;
      case 'StringLiteral': case 'NumericLiteral': case 'BooleanLiteral':
      case 'NilLiteral': case 'VarargLiteral': break;
      default: genericWalk(node); break;
    }
  }
  const stmtTypes = new Set(['Chunk', 'LocalStatement', 'AssignmentStatement', 'CallStatement', 'ReturnStatement', 'DoStatement', 'WhileStatement', 'RepeatStatement', 'IfStatement', 'ForNumericStatement', 'ForGenericStatement', 'FunctionDeclaration', 'BreakStatement', 'GotoStatement', 'LabelStatement']);
  function genericWalk(node) {
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item && typeof item === 'object' && item.type) {
            if (stmtTypes.has(item.type)) walkStmt(item); else walkExpr(item);
          }
        }
      } else if (value && typeof value === 'object' && value.type) {
        if (stmtTypes.has(value.type)) walkStmt(value); else walkExpr(value);
      }
    }
  }
  walkStmt(ast);
  return edits;
}

export function obfuscateLua(source, options = {}) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Paste a script first.');
  const encryptStrings = options.encryptStrings !== false;
  const encodeNumbers = options.encodeNumbers !== false;
  const renameLocals = options.renameLocals !== false;
  const watermark = options.watermark !== false;
  const seed = (options.seed != null ? options.seed : Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  const rng = mulberry32(seed);
  const taken = collectTakenNames(source);

  let decName = null, charName = null, concatName = null, key = 0, step = 0, decoderNeeded = false;
  if (encryptStrings) {
    decName = pickName(rng, '_tung', taken);
    charName = pickName(rng, '_c', taken);
    concatName = pickName(rng, '_t', taken);
    key = 1 + Math.floor(rng() * 255);
    step = 1 + Math.floor(rng() * 255);
  }

  const edits = [];
  let strings = 0, numbers = 0;
  let prevExprEnd = false;
  let i = source.startsWith('\uFEFF') ? 1 : 0;
  const n = source.length;

  while (i < n) {
    const c = source[i];
    // Comments
    if (c === '-' && source[i + 1] === '-') {
      const lb = longBracketAt(source, i + 2);
      if (lb) {
        const end = findLongClose(source, lb.openEnd, lb.level);
        const stop = end === -1 ? n : end;
        edits.push({ start: i, end: stop, text: ' ', kind: 'comment' });
        i = stop;
      } else {
        let j = i;
        while (j < n && source[j] !== '\n') j++;
        edits.push({ start: i, end: j, text: ' ', kind: 'comment' });
        i = j;
      }
      continue;
    }
    // Long strings
    const lb = longBracketAt(source, i);
    if (lb && encryptStrings) {
      const end = findLongClose(source, lb.openEnd, lb.level);
      if (end !== -1) {
        const bytes = decodeLongString(source.slice(lb.openEnd, end - (lb.level + 2)));
        if (bytes.length) {
          decoderNeeded = true; strings++;
          edits.push({ start: i, end, text: encodeCall(bytes, prevExprEnd), kind: 'string' });
        } else {
          edits.push({ start: i, end, text: `${decName}({})`, kind: 'string' });
          decoderNeeded = true; strings++;
        }
        prevExprEnd = true;
        i = end;
        continue;
      }
    }
    if (lb && !encryptStrings) {
      const end = findLongClose(source, lb.openEnd, lb.level);
      i = end === -1 ? n : end;
      prevExprEnd = true;
      continue;
    }
    // Short strings
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n) {
        if (source[j] === '\\') { j += 2; continue; }
        if (source[j] === c) { j++; break; }
        if (source[j] === '\n') break;
        j++;
      }
      if (encryptStrings && source[j - 1] === c) {
        const bytes = decodeShortString(source.slice(i, j));
        decoderNeeded = true; strings++;
        edits.push({ start: i, end: j, text: encodeCall(bytes, prevExprEnd), kind: 'string' });
      }
      prevExprEnd = true;
      i = j;
      continue;
    }
    // Luau interpolated strings: leave untouched
    if (c === '`') {
      let j = i + 1;
      while (j < n) {
        if (source[j] === '\\') { j += 2; continue; }
        if (source[j] === '`') { j++; break; }
        j++;
      }
      prevExprEnd = true;
      i = j;
      continue;
    }
    // Numbers
    if (isDigit(c) || (c === '.' && isDigit(source[i + 1]))) {
      const num = scanNumber(source, i);
      if (encodeNumbers && !num.isFloat && Number.isSafeInteger(num.value) && num.value >= 2) {
        const a = 1 + Math.floor(rng() * (num.value - 1));
        const b = num.value - a;
        edits.push({ start: i, end: num.end, text: `((${a})+(${b}))`, kind: 'number' });
        numbers++;
      }
      prevExprEnd = true;
      i = Math.max(num.end, i + 1);
      continue;
    }
    // Identifiers / keywords
    if (isAlpha(c)) {
      let j = i + 1;
      while (j < n && isAlnum(source[j])) j++;
      const word = source.slice(i, j);
      prevExprEnd = !KEYWORDS.has(word) || word === 'end' || word === 'true' || word === 'false' || word === 'nil';
      i = j;
      continue;
    }
    // Operators and punctuation
    if (c === ')' || c === ']' || c === '}') prevExprEnd = true;
    else if (!' \t\r\n\v\f'.includes(c)) prevExprEnd = false;
    i++;
  }

  function encodeCall(bytes, sugar) {
    const encoded = bytes.map((b, idx) => (b + key + (idx + 1) * step) % 256);
    let list = '';
    for (let sLine = 0; sLine < encoded.length; sLine += 40) {
      if (list) list += '\n';
      list += encoded.slice(sLine, sLine + 40).join(',');
    }
    const call = `${decName}({${list}})`;
    return sugar ? `(${call})` : call;
  }

  let renamed = 0;
  let mode = 'token';
  if (renameLocals) {
    const renameEdits = collectRenameEdits(source, rng, taken);
    if (renameEdits) {
      mode = 'ast';
      edits.push(...renameEdits);
    }
  }

  // Apply edits back to front, skipping any overlaps.
  const sorted = edits.slice().sort((a, b) => a.start - b.start || a.end - b.end);
  const kept = [];
  let lastEnd = -1;
  for (const e of sorted) {
    if (e.start < lastEnd) continue;
    kept.push(e);
    lastEnd = e.end;
    if (e.kind === 'rename') renamed++;
  }
  let body = source;
  for (let k = kept.length - 1; k >= 0; k--) {
    const e = kept[k];
    body = body.slice(0, e.start) + e.text + body.slice(e.end);
  }

  // Header: watermark + decoder. Inserted after a shebang/BOM if present.
  const headerLines = [];
  if (watermark) headerLines.push('-- tungvctung obfuscated');
  if (decoderNeeded) {
    headerLines.push(`local ${charName}=string.char`);
    headerLines.push(`local ${concatName}=table.concat`);
    headerLines.push(`local ${decName}=function(t)local r={}for i=1,#t do r[i]=${charName}((t[i]-(${key}+i*${step}))%256)end return ${concatName}(r)end`);
  }
  let insertAt = 0;
  if (body.startsWith('\uFEFF')) insertAt = 1;
  if (body.startsWith('#!')) {
    const nl = body.indexOf('\n');
    insertAt = nl === -1 ? body.length : nl + 1;
  }
  const code = headerLines.length
    ? body.slice(0, insertAt) + headerLines.join('\n') + '\n' + body.slice(insertAt)
    : body;

  return {
    code,
    stats: {
      strings,
      numbers,
      renamed,
      mode,
      seed,
      bytesIn: new Blob([source]).size,
      bytesOut: new Blob([code]).size,
    },
  };
}
