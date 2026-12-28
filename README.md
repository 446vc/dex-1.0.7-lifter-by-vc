# tungvctung

**tung tung deobf** is a local-first deobfuscator for Lua and Luau scripts protected with Dexfuscator 1.0.7, with a Vite/React workspace ready for Vercel.

## Run

```bash
npm install
npm run dev
```

## CLI

```bash
npm run deobfuscate -- public/samples/gui.obfuscated.lua -o clean.lua
npm test
npm run build
```

## Verification

The three `probe107` samples in `all_samples (1).zip` are included under `public/samples/`. The tool statically unpacks their base85/RC4 payloads, reconstructs the embedded AST, and matches the original Lua token-for-token. It does not execute user code. The 100-file `samples100` set is labeled v1.0.6 and is not presented as v1.0.7 verification.

## Vercel

The repository includes `vercel.json` with the Vite framework, `npm run build`, and `dist` output. The browser tool runs entirely client-side; no API key or backend is required.
