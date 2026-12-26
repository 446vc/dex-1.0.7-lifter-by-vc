#!/usr/bin/env node
import fs from 'node:fs';
import { deobfuscate } from '../src/lib/deobfuscate.js';

const args = process.argv.slice(2);
const input = args.find(arg => !arg.startsWith('-'));
const outputIndex = args.findIndex(arg => arg === '-o' || arg === '--output');
const output = outputIndex >= 0 ? args[outputIndex + 1] : null;
if (!input || args.includes('--help')) {
  console.log('Usage: npm run deobfuscate -- input.lua [-o output.lua] [--keep-guards]');
  process.exit(input ? 0 : 1);
}
try {
  const result = deobfuscate(fs.readFileSync(input, 'utf8'), { guards: !args.includes('--keep-guards'), formatting: true });
  if (output) fs.writeFileSync(output, result.code);
  else process.stdout.write(result.code);
  if (output) console.log(`Wrote ${output} (${result.stats.output} bytes, ${result.stats.duration} ms).`);
} catch (error) { console.error(error.message); process.exit(1); }
