# tungvctung obfuscator

The website is the main product: paste a script on `/obfuscator`, pick an
engine, and run it with a hosted loadstring:

```lua
loadstring(game:HttpGet("https://tungvctung.vercel.app/s/<id>?k=<fetchToken>"))()
```

## Engines

- **IB3 VM (full, default)** - the real IronBrew3 (.NET 9) from
  https://github.com/Herrtt/ironbrew3. Compiles your script to Luau
  bytecode, rebuilds it, and generates a per-script Lua VM with custom
  polymorphic opcodes, encrypted constants and dead virtuals. Its LICENSE
  (in `ironbrew3/LICENSE`) still applies: free use, no commercial use,
  keep license/copyright notices.
- **IB1 VM (full)** - the real IronBrew1 (.NET 8) from the zip uploaded to
  this repo (`Ironbrew 1 (1).zip`, main commit `32eca4b`), source-only in
  `ironbrew1/` (no LICENSE was in that zip - see `ironbrew1/NOTICE.md`).
  Custom bytecode VM via darklua preprocessing + a Lua 5.1 compiler
  library (`LuaCompiler-O`), which the server build compiles from the
  official Lua 5.1.5 (official lua.org tarball) source.
- **Web lite** - the small JS engine in `src/lib/obfuscate.js` (rolling
  string encryption, number encoding, scope-aware renaming). Fallback
  only, for when the IB server is not deployed. It is NOT the same
  protection as the VM engines.

Both upstream engines are desktop .NET programs, and Vercel functions run
Node only - so IB3/IB1 run in their own tiny server (`server/`, see its
README) and the website calls it over HTTP. `IB_SERVICE_URL` on the
Vercel project points at that server. Until it is set, IB3/IB1 selections
fail with a clear "not deployed yet" message and Web lite still works.

Changes made to the vendored engines (everything else untouched):

- watermarks / CLI usage now say tungvctung
- IB3: removed the unused Bogus and Discord.Net package references
  (declared in the csprojs, never called in code - the server build does
  not need them)

## Deploy the IB server (one time, free)

Build context is the repo root; the Dockerfile is
`obfuscator/server/Dockerfile`. It bundles: IB3 server (self-contained
.NET 9), IB1 CLI (self-contained .NET 8), `luau-compile` 0.685 for IB3,
`darklua` for IB1, and `LuaCompiler-O.so` built from Lua 5.1.5 (official lua.org tarball) for IB1.

- **Render (easiest):** dashboard -> New -> Web Service -> connect this
  repo -> Runtime: Docker, Dockerfile path
  `obfuscator/server/Dockerfile` -> Create. (After this branch merges to
  `main`, the `render.yaml` blueprint at the repo root does the same.)
- **Fly.io:** from the repo root after `fly auth login`:
  `fly launch --no-deploy` then `fly deploy` (uses `fly.toml`).
- **Railway:** New Project -> Deploy from GitHub repo -> this repo/branch
  -> Settings: Dockerfile path `obfuscator/server/Dockerfile`.
- **Local / any VPS:**
  `docker build -f obfuscator/server/Dockerfile -t tungvctung-ib .`
  then `docker run -p 8080:8080 tungvctung-ib`.

After deploy, set `IB_SERVICE_URL=https://<your-ib-server-url>` on the
Vercel project `vcthings` (Settings -> Environment Variables) and
redeploy. `GET /health` on the IB server reports which engines are live.
CI (`.github/workflows/ib-build.yml`) builds everything, obfuscates a
test script with both engines, and runs the outputs in luau/lua5.1 to
prove they still behave the same.

## Loadstring server protections (`api/` on the website)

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

## Storage for hosted loadstrings

`api/_lib/store.js` uses Vercel KV / Upstash Redis REST when
`KV_REST_API_URL` + `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_*`
names) are set on the project. Connect a free Upstash store once in the
Vercel dashboard (project `vcthings` -> Storage) and redeploy - links then
survive restarts. Until then storage is in-memory and the API/UI say
`persistent: false`.
