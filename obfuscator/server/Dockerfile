# tungvctung IB server image: real IronBrew3 + IronBrew1 engines.
# Build context is the REPO ROOT (paths below are repo-relative):
#   docker build -f obfuscator/server/Dockerfile -t tungvctung-ib .
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
RUN apt-get update \
 && apt-get install -y --no-install-recommends gcc libc6-dev make wget unzip ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Lua 5.1.5 built as LuaCompiler-O.so - the native library IronBrew1 P/Invokes.
# Official lua.org tarball: IB1 expects 5.1.5 codegen
# (e.g. `while true do end` compiles to a single self-JMP). The old
# lua/lua git tags only go to 5.1.1, whose codegen differs.
RUN wget -q https://www.lua.org/ftp/lua-5.1.5.tar.gz -O /tmp/lua.tar.gz \
 && mkdir -p /tmp/lua-src \
 && tar xzf /tmp/lua.tar.gz -C /tmp/lua-src --strip-components=1 \
  && gcc -O2 -fPIC -shared -DLUA_USE_POSIX -I/tmp/lua-src/src \
     $(ls /tmp/lua-src/src/*.c | grep -vE '/(lua|luac|print)\.c$') \
      -o /tmp/LuaCompiler-O.so -lm -ldl \
 && test -s /tmp/LuaCompiler-O.so

# darklua - IronBrew1 shells out to `darklua`.
RUN wget -q https://github.com/seaofvoices/darklua/releases/download/v0.19.0/darklua-linux-x86_64.zip -O /tmp/darklua.zip \
 && unzip -q /tmp/darklua.zip -d /tmp/darklua \
 && find /tmp/darklua -type f -name darklua -exec install -m 755 {} /usr/local/bin/darklua \; \
 && darklua --version

# luau-compile - IronBrew3 shells out to ./Lua/luau-compile.
RUN wget -q https://github.com/luau-lang/luau/releases/download/0.685/luau-ubuntu.zip -O /tmp/luau.zip \
 && unzip -q /tmp/luau.zip -d /tmp/luau

COPY obfuscator /src/obfuscator

# IB server (self-contained: bundles the .NET 9 runtime, references IB3.Core).
RUN dotnet publish obfuscator/server/Tungvctung.IbServer/Tungvctung.IbServer.csproj \
      -c Release -r linux-x64 --self-contained true -o /out/app

# IronBrew1 CLI (self-contained folder publish so its LuaCompiler-O resolver
# and darkluaconfig.json sit next to the apphost).
RUN dotnet publish "obfuscator/ironbrew1/IronBrew1 CLI/IronBrew1 CLI.csproj" \
      -c Release -r linux-x64 --self-contained true -o /out/app/ib1 \
 && cp /tmp/LuaCompiler-O.so /out/app/ib1/ \
 && cp /usr/local/bin/darklua /out/app/ib1/darklua \
 && mkdir -p /out/app/Lua \
 && cp /tmp/luau/luau-compile /out/app/Lua/luau-compile \
 && chmod +x /out/app/Lua/luau-compile /out/app/ib1/darklua "/out/app/ib1/IronBrew1 CLI"

FROM mcr.microsoft.com/dotnet/runtime-deps:9.0
WORKDIR /app
COPY --from=build /out/app /app
ENV PORT=8080 \
    PATH="/app/ib1:${PATH}"
EXPOSE 8080
CMD ["/app/Tungvctung.IbServer"]
