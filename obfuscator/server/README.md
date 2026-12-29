# Tungvctung IB server

Runs the real IronBrew3 and IronBrew1 engines behind a tiny HTTP API:

- `GET /health` -> `{ ok, engines: { ib3, ib1 } }`
- `POST /obfuscate` `{engine: "ib3"|"ib1", code: "..."}` ->
  `{ok: true, engine, code, ms}` or `{error}` with 400/429/502/504

IB3 runs in-process (`IB3.Obfuscate(code, Version.Free)`, shells out to
`./Lua/luau-compile` in the working directory). IB1 runs as a sidecar CLI
process in a fresh temp directory per request (it needs `darklua` on PATH
and `LuaCompiler-O.so` next to its binary).

## Run with Docker (build context = repo root)

```bash
docker build -f obfuscator/server/Dockerfile -t tungvctung-ib .
docker run -p 8080:8080 tungvctung-ib
curl localhost:8080/health
```

Env: `PORT` (default 8080), `IB1_CLI_PATH` (default
`<appdir>/ib1/IronBrew1 CLI`).

## Deploy

See `../README.md` (Render / Fly.io / Railway steps). After deployment,
set `IB_SERVICE_URL=https://<this-server-url>` on the Vercel project so
the website can call it.

## Local .NET run (needs dotnet 9 + 8, luau, darklua, Lua 5.1 lib)

```bash
dotnet publish obfuscator/server/Tungvctung.IbServer/Tungvctung.IbServer.csproj -c Release -r linux-x64 --self-contained true -o /tmp/ibapp
# lay out /tmp/ibapp/Lua/luau-compile and /tmp/ibapp/ib1/<IB1 CLI output + LuaCompiler-O.so>, put darklua on PATH
cd /tmp/ibapp && PORT=8080 ./Tungvctung.IbServer
```

CI in `.github/workflows/ib-build.yml` does exactly this layout and
smoke-tests both engines end to end.
