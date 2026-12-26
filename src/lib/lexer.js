// A deliberately small Lua lexer. It only reads source; it never evaluates Lua.
export function tokenize(source) {
  const tokens = [];
  let i = 0;
  const add = (type, value, start) => tokens.push({ type, value, start, end: i });
  const long = (start) => {
    const match = source.slice(start).match(/^\[(=*)\[/);
    if (!match) return null;
    const close = `]${match[1]}]`;
    const end = source.indexOf(close, start + match[0].length);
    if (end === -1) throw new Error('Unterminated long Lua string or comment.');
    return { end: end + close.length, contentStart: start + match[0].length, contentEnd: end };
  };
  while (i < source.length) {
    const start = i;
    const c = source[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '-' && source[i + 1] === '-') {
      const block = long(i + 2);
      i = block ? block.end : (source.indexOf('\n', i + 2) < 0 ? source.length : source.indexOf('\n', i + 2));
      continue;
    }
    if (c === '[') {
      const block = long(i);
      if (block) {
        let value = source.slice(block.contentStart, block.contentEnd);
        if (value.startsWith('\r\n')) value = value.slice(2);
        else if (value.startsWith('\n')) value = value.slice(1);
        i = block.end; add('string', value, start); continue;
      }
    }
    if (c === '"' || c === "'") {
      const quote = c; i++;
      let value = '';
      while (i < source.length && source[i] !== quote) {
        if (source[i] !== '\\') { value += source[i++]; continue; }
        i++;
        if (i >= source.length) throw new Error('Unterminated Lua string escape.');
        const esc = source[i++];
        const escapes = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n' };
        if (esc === 'z') { while (/\s/.test(source[i] || '') && i < source.length) i++; continue; }
        if (esc === 'x' && /^[0-9a-f]{2}/i.test(source.slice(i, i + 2))) { value += String.fromCharCode(parseInt(source.slice(i, i + 2), 16)); i += 2; continue; }
        if (/\d/.test(esc)) {
          let digits = esc;
          while (digits.length < 3 && /\d/.test(source[i] || '') && i < source.length) digits += source[i++];
          value += String.fromCharCode(Number(digits) & 255); continue;
        }
        if (esc === 'u' && source[i] === '{') {
          const end = source.indexOf('}', i + 1);
          if (end !== -1) { value += String.fromCodePoint(parseInt(source.slice(i + 1, end), 16)); i = end + 1; continue; }
        }
        value += escapes[esc] ?? esc;
      }
      if (source[i] !== quote) throw new Error('Unterminated Lua string.');
      i++; add('string', value, start); continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      i++;
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) i++;
      add('id', source.slice(start, i), start); continue;
    }
    if (/\d/.test(c)) {
      const match = source.slice(i).match(/^(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/);
      i += match[0].length; add('number', Number(match[0]), start); continue;
    }
    const pair = source.slice(i, i + 2);
    if (['..', '==', '~=', '<=', '>=', '::', '+=', '-=', '*=', '/=', '%=', '^=', '..='].includes(pair)) { i += 2; add('punct', pair, start); continue; }
    i++; add('punct', c, start);
  }
  return tokens;
}

const openers = new Set(['function', 'if', 'for', 'while', 'do', 'repeat']);
const matching = { ')': '(', ']': '[', '}': '{' };

export function outerFields(tokens) {
  const stack = [];
  const pairs = new Map();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'punct') continue;
    if (['(', '[', '{'].includes(t.value)) stack.push({ value: t.value, index: i });
    else if (matching[t.value]) {
      const top = stack.pop();
      if (top?.value === matching[t.value]) pairs.set(top.index, i);
    }
  }
  const marker = tokens.findIndex(t => t.type === 'string' && t.value.startsWith('DEX&'));
  if (marker < 0) throw new Error('Dexfuscator payload marker not found.');
  let best = null;
  for (const [start, end] of pairs) {
    if (tokens[start].value !== '{' || start > marker || end < marker) continue;
    const fields = [];
    const blocks = [];
    let fieldStart = start + 1;
    for (let j = start + 1; j < end; j++) {
      const t = tokens[j];
      if (t.type === 'id') {
        if (t.value === 'do') {
          const top = blocks.at(-1);
          if (top && (top.value === 'for' || top.value === 'while') && top.awaitingDo) top.awaitingDo = false;
          else blocks.push({ value: 'do' });
        } else if (openers.has(t.value) && t.value !== 'do') blocks.push({ value: t.value, awaitingDo: t.value === 'for' || t.value === 'while' });
        else if (t.value === 'end' && blocks.length) blocks.pop();
        else if (t.value === 'until' && blocks.at(-1)?.value === 'repeat') blocks.pop();
      }
      if (t.type === 'punct' && ['(', '[', '{'].includes(t.value) && pairs.has(j)) { j = pairs.get(j); continue; }
      if (t.type === 'punct' && t.value === ',' && blocks.length === 0) {
        fields.push(tokens.slice(fieldStart, j)); fieldStart = j + 1;
      }
    }
    if (fieldStart < end) fields.push(tokens.slice(fieldStart, end));
    const assignments = fields.filter(f => f.some(t => t.value === '='));
    if (assignments.length > (best?.fields.length || 0)) best = { start, end, fields: assignments };
  }
  if (!best || best.fields.length < 15) throw new Error('This does not look like a supported Dexfuscator payload.');
  return best.fields.map(field => {
    let split = -1;
    for (let j = 0; j < field.length; j++) {
      if (field[j].value === '=' && field[j].type === 'punct') { split = j; break; }
      if (field[j].type === 'punct' && ['(', '[', '{'].includes(field[j].value)) {
        const matchingEnd = pairs.get(field[j].startIndex ?? -1);
        if (matchingEnd !== undefined) continue;
        let depth = 1;
        for (let k = j + 1; k < field.length; k++) {
          if (field[k].type !== 'punct') continue;
          if (['(', '[', '{'].includes(field[k].value)) depth++;
          if (matching[field[k].value]) depth--;
          if (depth === 0) { j = k; break; }
        }
      }
    }
    if (split < 0) return null;
    const key = field.slice(0, split);
    return { key, value: field.slice(split + 1), field };
  }).filter(Boolean);
}

export function evaluate(tokens, environment = {}) {
  let i = 0;
  const peek = (value) => tokens[i]?.value === value;
  const take = () => tokens[i++];
  const primary = () => {
    const t = take();
    if (!t) throw new Error('Unexpected end of payload expression.');
    if (t.type === 'string' || t.type === 'number') return t.value;
    if (t.type === 'id') {
      if (t.value === 'true') return true;
      if (t.value === 'false') return false;
      if (t.value === 'nil') return null;
      return environment[t.value];
    }
    if (t.value === '(') { const v = expression(); if (take()?.value !== ')') throw new Error('Invalid payload expression.'); return v; }
    if (t.value === '-' || t.value === '+') { const v = primary(); return t.value === '-' ? -v : +v; }
    if (t.value === '{') {
      const value = {};
      let arrayIndex = 1;
      while (i < tokens.length && !peek('}')) {
        if (peek(',')) { take(); continue; }
        if (peek('[')) {
          take(); const key = expression(); if (take()?.value !== ']') throw new Error('Invalid payload table.'); if (take()?.value !== '=') throw new Error('Invalid payload table.'); value[key] = expression();
        } else if (tokens[i]?.type === 'id' && tokens[i + 1]?.value === '=') { const key = take().value; take(); value[key] = expression(); }
        else value[arrayIndex++] = expression();
      }
      if (take()?.value !== '}') throw new Error('Invalid payload table.');
      return value;
    }
    throw new Error(`Unsupported payload expression: ${String(t.value).slice(0, 24)}`);
  };
  const suffix = () => {
    let value = primary();
    while (i < tokens.length) {
      if (peek('(')) {
        take(); const args = [];
        while (i < tokens.length && !peek(')')) { if (peek(',')) { take(); continue; } args.push(expression()); }
        if (take()?.value !== ')') throw new Error('Invalid payload call.');
        if (typeof value !== 'function') throw new Error('Unsupported call in payload expression.');
        value = value(...args);
      } else if (peek(':')) {
        take(); const name = take()?.value; const base = value; const fn = environment.methods?.[name];
        if (!fn) throw new Error(`Unsupported string method: ${name}`);
        if (take()?.value !== '(') throw new Error('Invalid string method.');
        const args = [];
        while (i < tokens.length && !peek(')')) { if (peek(',')) { take(); continue; } args.push(expression()); }
        if (take()?.value !== ')') throw new Error('Invalid string method.');
        value = fn(base, ...args);
      } else if (peek('[')) { take(); const key = expression(); if (take()?.value !== ']') throw new Error('Invalid payload index.'); value = value?.[key]; }
      else if (peek('.')) { take(); value = value?.[take()?.value]; }
      else break;
    }
    return value;
  };
  const expression = () => {
    let value = suffix();
    while (peek('..')) { take(); value = String(value) + String(suffix()); }
    return value;
  };
  const value = expression();
  if (i !== tokens.length) throw new Error(`Unexpected payload token: ${String(tokens[i]?.value).slice(0, 24)}`);
  return value;
}

export function readDecoder(source) {
  const prelude = source.slice(0, 4500);
  const alphabet = prelude.match(/local\s+([A-Za-z_]\w*)\s*=\s*"([^"]+)"/);
  const table = prelude.match(/local\s+([A-Za-z_]\w*)\s*=\s*\{((?:\s*"[^"]+"\s*,?)+)\}/);
  if (!alphabet || !table) return null;
  const alphabetValue = alphabet[2];
  const encoded = [...table[2].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  const multiplier = prelude.match(/\*\s*(\d+)\s*\)\s*%\s*94\s*\)\s*\+\s*33/);
  const decoder = prelude.match(/local\s+([A-Za-z_]\w*)\s*=\s*function\(/g);
  const decoderName = decoder?.at(-1)?.match(/local\s+([A-Za-z_]\w*)/)[1];
  const formula = prelude.match(/\(\s*([A-Za-z_]\w*)\s*\*\s*(\d+)\s*\+\s*([A-Za-z_]\w*)\s*\*\s*(\d+)\s*\+\s*([A-Za-z_]\w*)\s*\*\s*([A-Za-z_]\w*)\s*%\s*256\s*\)\s*%\s*256\s*\+\s*(\d+)/);
  const step = prelude.match(/(\w+)\s*=\s*\1\s*\+\s*(\d+)\s*\+\s*(\w+)\s*%\s*5/);
  if (!multiplier || !formula || !step || !decoderName) return null;
  const alphabetChars = [...alphabetValue];
  const dictionaries = encoded.map(s => [...s].map(c => String.fromCharCode(((alphabetChars.indexOf(c) * Number(multiplier[1])) % 94) + 33)).join(''));
  const fn = text => {
    const first = dictionaries[0];
    const m = first.indexOf(text[0]) * 16 + first.indexOf(text[1]);
    const p = first.indexOf(text[2]) * 16 + first.indexOf(text[3]);
    const rotation = 2 * (m % 8);
    let state = (m * Number(formula[2]) + p * Number(formula[4]) + ((m * p) % 256)) % 256 + Number(formula[7]);
    let result = '';
    for (let i = 1, n = 1; i < text.length - 4; i += 2, n++) {
      state += Number(step[2]) + p % 5;
      const a = ((i - 1 + rotation) % (text.length - 4)) + 5;
      const b = ((i + rotation) % (text.length - 4)) + 5;
      const x = dictionaries[((m % dictionaries.length) + i % (2 + p % 3)) % dictionaries.length].indexOf(text[a - 1]);
      const y = dictionaries[((m % dictionaries.length) + (i + 1) % (2 + p % 3)) % dictionaries.length].indexOf(text[b - 1]);
      const nibble = ((m % 2) * m + (p % 2) * p + n) % 2 === 0 ? y * 16 + x : x * 16 + y;
      result += String.fromCharCode(((n % 2 === 1 ? nibble - state % 256 : state % 256 - nibble) % 256 + 256) % 256);
    }
    return p % 2 === 1 ? [...result].reverse().join('') : result;
  };
  return { name: decoderName, fn };
}

export function environment(decoder) {
  const sub = (s, from, to = -1) => {
    const len = s.length;
    if (from < 0) from = len + from + 1;
    if (to < 0) to = len + to + 1;
    from = Math.max(1, from);
    return from > to ? '' : s.slice(from - 1, to);
  };
  const string = { sub, reverse: s => [...s].reverse().join(''), rep: (s, n) => s.repeat(Math.max(0, n)), char: (...v) => String.fromCharCode(...v), byte: (s, i = 1) => s.charCodeAt(i - 1) };
  const table = { concat: (items, sep = '', from = 1, to = Object.keys(items).length) => { const out = []; for (let i = from; i <= to; i++) out.push(items[i] ?? ''); return out.join(sep); } };
  return { [decoder?.name || '__decoder']: decoder?.fn, methods: string, getfenv: () => ({ string, table }), string, table };
}
