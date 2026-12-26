import fs from 'node:fs';
import { tokenize, outerFields, readDecoder, environment, evaluate } from '../src/lib/lexer.js';
const source=fs.readFileSync(process.argv[2] || 'public/samples/small.obfuscated.lua','utf8');
const tokens=tokenize(source); const fields=outerFields(tokens); const decoder=readDecoder(source); const env=environment(decoder);
console.log('tokens',tokens.length,'fields',fields.length,'decoder',decoder?.name,decoder?.fn('+$,?'));
for(const f of fields){
 const raw=source.slice(f.field[0].start,f.field.at(-1).end);
 if(f.value.some(t=>t.type==='string' && t.value.startsWith('DEX&')) || f.value[0]?.value==='{' && f.value.length<100 || f.value.length<10){
  let key;try{key=evaluate(f.key[0]?.value==='['?f.key.slice(1,-1):f.key,env)}catch(e){key=raw.slice(0,80)}
  let value;try{value=evaluate(f.value,env)}catch(e){value=e.message}
  console.log('key',key,'value',typeof value==='string'?value.slice(0,140):value,'len',typeof value==='string'?value.length:0,'raw',raw.slice(0,115));
 }
}
