# tungvctung obfuscator

The website is the main product now: paste a script on `/obfuscator`, it is
obfuscated on the server, and you get a hosted loadstring:

```lua
loadstring(game:HttpGet("https://tungvctung.vercel.app/s/<id>?k=<fetchToken>"))()
```

## Engines in this folder

- `ironbrew1/` - IronBrew1 (.NET 8, C#), source-only copy of the zip the
  owner uploaded to the GitHub repo (`Ironbrew 1 (1).zip`, main commit
  `32eca4b`). Binaries, `obj/`, `bin/` and macOS junk were dropped. No
  LICENSE file was included in that zip, so rights stay with the original
  authors - see `NOTICE.md`. Changes made here: default watermark and CLI
  usage text now say tungvctung. Everything else is untouched.
- `ironbrew3/` - Ironbrew3 (.NET 9, C#) from
  https://github.com/Herrtt/ironbrew3. Its LICENSE is kept in that folder
  and still applies: free use only, no commercial use, keep the license
  and copyright notices. Changes made here: watermark strings now say
  tungvctung. Everything else is untouched.

Both upstream engines are desktop .NET programs (IronBrew1 also shells out
to `darklua` and a native Lua compiler library; Ironbrew3 needs .NET 9,
Luau binaries and Loretta). Vercel functions run Node only, so neither can
run on the website server. They are kept here for local/desktop use and as
the reference the web engine is based on.

## Web engine (what the site actually runs)

`src/lib/obfuscate.js` runs in the browser and on the server - same code,
one engine. Protections ported/improved from both IronBrew versions:

- per-script string encryption: rolling key + step, generated decoder
  (`DECODESTRINGS` / constant encryption style), plain strings never appear
- integer encoding (number obfuscation rewriters)
- scope-aware local renaming with junk names (naming strategies), globals
  and table fields left alone, shadowing handled per scope
- comments stripped, tungvctung watermark
- Luau-only syntax falls back to token mode (strings/numbers/comments)
  instead of failing

## Loadstring server protections (`api/`)

- unguessable 16-char id + separate fetch key (`?k=`) in every loadstring
- one-time links (default): the server deletes the script right after the
  first successful fetch, so it disappears once run. Failed tries do not
  burn the link. Turn it off in the page options for a reusable link.
- anti-get: known scraper/bot user-agents (curl, wget, python-requests,
  Postman, ...) and direct browser navigation (`Sec-Fetch-Mode: navigate`)
  are refused with 403. Executors and `game:HttpGet` pass.
- optional expiry: never (default), 1 hour, 24 hours, 7 days
- no listing: nothing enumerates hosted scripts, and metadata/deletes need
  the owner's manage secret returned once at creation
- creation rate limit per IP (best effort, per server instance)

## Storage

`api/_lib/store.js` uses Vercel KV / Upstash Redis REST when
`KV_REST_API_URL` + `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_*`
names) are set on the project. Connect a free Upstash store once in the
Vercel dashboard (project `vcthings` -> Storage) and redeploy - links then
survive restarts. Until then storage is in-memory and the API/UI say
`persistent: false`.
