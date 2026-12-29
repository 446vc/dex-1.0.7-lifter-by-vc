import { createScript, deleteScript, getMeta, health, updateScript } from './_lib/service.js';
import { clientIp, rateLimited, readJsonBody, sendJson, setCors } from './_lib/http.js';

function publicSnippet(req, result) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'tungvctung.vercel.app').split(',')[0].trim();
  return {
    ...result,
    url: `${proto}://${host}${result.path}`,
    snippet: `loadstring(game:HttpGet("${proto}://${host}${result.path}"))()`,
  };
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  try {
    if (req.method === 'POST') {
      if (rateLimited(clientIp(req))) {
        sendJson(res, 429, { error: 'Too many scripts created. Wait a minute and try again.' });
        return;
      }
      const body = await readJsonBody(req);
      const result = await createScript(body);
      sendJson(res, 201, publicSnippet(req, result));
      return;
    }
    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      const result = await updateScript(body);
      if (result.status === 'notfound') { sendJson(res, 404, { error: 'Loadstring not found.' }); return; }
      if (result.status === 'forbidden') { sendJson(res, 403, { error: 'Wrong manage secret.' }); return; }
      sendJson(res, 200, publicSnippet(req, result));
      return;
    }
    if (req.method === 'DELETE') {
      const id = (req.query && req.query.id) || '';
      let secret = req.headers['x-tung-secret'] || '';
      if (!secret && req.body) {
        try { secret = (await readJsonBody(req)).secret || ''; } catch { secret = ''; }
      }
      const result = await deleteScript(id, secret);
      if (result.status === 'notfound') { sendJson(res, 404, { error: 'Loadstring not found.' }); return; }
      if (result.status === 'forbidden') { sendJson(res, 403, { error: 'Wrong manage secret.' }); return; }
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === 'GET') {
      const id = req.query && req.query.id;
      if (id) {
        const result = await getMeta(id, req.headers['x-tung-secret'] || '');
        if (result.status === 'notfound') { sendJson(res, 404, { error: 'Loadstring not found.' }); return; }
        if (result.status === 'forbidden') { sendJson(res, 403, { error: 'Wrong manage secret.' }); return; }
        sendJson(res, 200, result);
        return;
      }
      sendJson(res, 200, {
        ...health(),
        usage: 'POST /api/obfuscate {code, options} -> {id, path, snippet, manageSecret}',
      });
      return;
    }
    sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    const status = err.statusCode || 500;
    if (status >= 500) console.error(err);
    sendJson(res, status, { error: err.message || 'Server error.' });
  }
}
