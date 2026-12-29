// tungvctung IB server - runs the real IronBrew3 engine in-process and
// IronBrew1 as a sidecar CLI process, behind a tiny HTTP API:
//
//   GET  /health     -> { ok, engines: { ib3, ib1 } }
//   POST /obfuscate  -> { engine: "ib3" | "ib1", code: "..." }
//                       { ok: true, engine, code, ms }
//
// The website (Vercel functions) calls this service; Vercel cannot run
// .NET itself. Env: PORT (default 8080), IB1_CLI_PATH (default
// <appdir>/ib1/IronBrew1 CLI). IB3 shells out to ./Lua/luau-compile
// relative to the working directory - run the server from its app dir.
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using Ironbrew3.Core;
using Version = Ironbrew3.Core.Obfuscator.Version;

var port = Environment.GetEnvironmentVariable("PORT") ?? "8080";
var ib1CliPath = Environment.GetEnvironmentVariable("IB1_CLI_PATH")
    ?? Path.Combine(AppContext.BaseDirectory, "ib1", "IronBrew1 CLI");
var gate = new SemaphoreSlim(1, 1);
var rateBuckets = new Dictionary<string, List<DateTime>>();
var jsonOptions = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
const int MaxCodeChars = 200000;

bool RateLimited(string ip)
{
    lock (rateBuckets)
    {
        var now = DateTime.UtcNow;
        if (!rateBuckets.TryGetValue(ip, out var list))
        {
            list = new List<DateTime>();
            rateBuckets[ip] = list;
        }
        list.RemoveAll(t => (now - t).TotalMinutes >= 1);
        if (list.Count >= 20) return true;
        list.Add(now);
        return false;
    }
}

async Task WriteJson(HttpListenerResponse res, int status, object payload)
{
    var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload, jsonOptions));
    res.StatusCode = status;
    res.ContentType = "application/json; charset=utf-8";
    res.ContentLength64 = bytes.Length;
    res.Headers["Access-Control-Allow-Origin"] = "*";
    res.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    res.Headers["Access-Control-Allow-Headers"] = "Content-Type";
    await res.OutputStream.WriteAsync(bytes);
}

string ObfuscateIb3(string code)
{
    var (ok, result) = IB3.Obfuscate(code, Version.Free);
    if (!ok) throw new InvalidOperationException(result);
    return result;
}

string ObfuscateIb1(string code)
{
    if (!File.Exists(ib1CliPath))
        throw new InvalidOperationException("IB1 CLI not found at " + ib1CliPath);
    var workDir = Path.Combine(Path.GetTempPath(), "tung-ib1-" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(workDir);
    try
    {
        var inputPath = Path.Combine(workDir, "input.lua");
        File.WriteAllText(inputPath, code);
        var psi = new ProcessStartInfo
        {
            FileName = ib1CliPath,
            WorkingDirectory = workDir,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        psi.ArgumentList.Add(inputPath);
        psi.ArgumentList.Add("--compression");
        psi.ArgumentList.Add("--watermark=tungvctung obfuscator - based on IronBrew1");
        using var proc = Process.Start(psi) ?? throw new InvalidOperationException("Failed to start IB1 CLI");
        var outTask = proc.StandardOutput.ReadToEndAsync();
        var errTask = proc.StandardError.ReadToEndAsync();
        if (!proc.WaitForExit(120000))
        {
            proc.Kill(entireProcessTree: true);
            throw new TimeoutException("IB1 obfuscation timed out");
        }
        var stdout = outTask.GetAwaiter().GetResult();
        var stderr = errTask.GetAwaiter().GetResult();
        var outPath = Path.Combine(workDir, "out.lua");
        if (proc.ExitCode != 0 || !File.Exists(outPath))
        {
            var detail = (stderr + stdout).Trim();
            throw new InvalidOperationException("IB1 failed: " + (detail.Length > 500 ? detail[^500..] : detail));
        }
        return File.ReadAllText(outPath);
    }
    finally
    {
        try { Directory.Delete(workDir, recursive: true); } catch { /* best effort */ }
    }
}

async Task Handle(HttpListenerContext ctx)
{
    var res = ctx.Response;
    var req = ctx.Request;
    try
    {
        if (req.HttpMethod == "OPTIONS")
        {
            res.StatusCode = 204;
            res.Headers["Access-Control-Allow-Origin"] = "*";
            res.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
            res.Headers["Access-Control-Allow-Headers"] = "Content-Type";
            res.Close();
            return;
        }

        if (req.HttpMethod == "GET" && req.Url?.AbsolutePath == "/health")
        {
            await WriteJson(res, 200, new
            {
                ok = true,
                name = "tungvctung-ib-server",
                engines = new
                {
                    ib3 = File.Exists(Path.Combine("Lua", "luau-compile")),
                    ib1 = File.Exists(ib1CliPath),
                },
            });
            return;
        }

        if (req.HttpMethod != "POST" || req.Url?.AbsolutePath != "/obfuscate")
        {
            await WriteJson(res, 404, new { error = "Not found. Use POST /obfuscate or GET /health." });
            return;
        }

        var ip = req.RemoteEndPoint?.Address.ToString() ?? "unknown";
        if (RateLimited(ip))
        {
            await WriteJson(res, 429, new { error = "Too many requests. Wait a minute and try again." });
            return;
        }

        string body;
        using (var reader = new StreamReader(req.InputStream, Encoding.UTF8))
            body = await reader.ReadToEndAsync();
        if (body.Length > 600000)
        {
            await WriteJson(res, 400, new { error = "Script is too large." });
            return;
        }

        string engine;
        string code;
        try
        {
            using var doc = JsonDocument.Parse(body);
            engine = doc.RootElement.TryGetProperty("engine", out var e) ? (e.GetString() ?? "ib3") : "ib3";
            code = doc.RootElement.TryGetProperty("code", out var c) ? (c.GetString() ?? "") : "";
        }
        catch
        {
            await WriteJson(res, 400, new { error = "Invalid JSON body." });
            return;
        }

        if (string.IsNullOrWhiteSpace(code) || code.Length > MaxCodeChars)
        {
            await WriteJson(res, 400, new { error = "Paste a script first (under 200,000 characters)." });
            return;
        }
        if (engine != "ib3" && engine != "ib1")
        {
            await WriteJson(res, 400, new { error = "Unknown engine. Use ib3 or ib1." });
            return;
        }

        await gate.WaitAsync();
        try
        {
            var sw = Stopwatch.StartNew();
            string output;
            try
            {
                // IB3 does file IO in the working directory; keep it off the listener threads.
                output = await Task.Run(() => engine == "ib3" ? ObfuscateIb3(code) : ObfuscateIb1(code));
            }
            catch (TimeoutException)
            {
                await WriteJson(res, 504, new { error = "Obfuscation timed out. Try a smaller script." });
                return;
            }
            catch (Exception ex)
            {
                await WriteJson(res, 400, new { error = ex.Message.Length > 800 ? ex.Message[..800] : ex.Message });
                return;
            }
            sw.Stop();
            Console.WriteLine($"obfuscated engine={engine} in={code.Length} out={output.Length} ms={sw.ElapsedMilliseconds}");
            await WriteJson(res, 200, new { ok = true, engine, code = output, ms = sw.ElapsedMilliseconds });
        }
        finally
        {
            gate.Release();
        }
    }
    catch (Exception ex)
    {
        Console.Error.WriteLine(ex);
        try { await WriteJson(res, 500, new { error = "Server error." }); } catch { /* response already sent */ }
    }
    finally
    {
        try { res.Close(); } catch { /* already closed */ }
    }
}

var listener = new HttpListener();
listener.Prefixes.Add($"http://*:{port}/");
listener.Start();
Console.WriteLine($"tungvctung IB server listening on port {port} (ib1 cli: {ib1CliPath})");

while (true)
{
    var ctx = await listener.GetContextAsync();
    _ = Handle(ctx);
}
