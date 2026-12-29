# tungvctung

**tungvctung** is an obfuscator with server-hosted loadstrings, plus the
**tung tung deobf** deobfuscator for Lua and Luau scripts protected with
Dexfuscator 1.0.7, with a Vite/React workspace ready for Vercel.

## Obfuscator + loadstrings

Paste a script on `/obfuscator` - it is obfuscated on the server
(`src/lib/obfuscate.js`, shared with the browser) and hosted behind a
loadstring:

```lua
loadstring(game:HttpGet("https://tungvctung.vercel.app/s/<id>?k=<fetchToken>"))()
```

Links are one-time by default: after the first successful fetch the server
deletes the script, so it disappears once run. Wrong keys and blocked
fetchers (scraper user-agents, direct browser opens) do not burn the link.
See `obfuscator/README.md` for the IronBrew1/IronBrew3 desktop engines kept
in `obfuscator/` and for storage setup (connect a free KV/Upstash store on
the Vercel project so links survive restarts).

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
