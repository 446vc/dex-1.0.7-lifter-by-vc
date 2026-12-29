import { fetchScript } from '../_lib/service.js';
import { sendText, setCors } from '../_lib/http.js';

const GONE = '-- tungvctung: this loadstring no longer exists (already run, deleted or expired)\nprint("tungvctung: this loadstring is gone")\n';
const BAD_KEY = '-- tungvctung: invalid loadstring key\nprint("tungvctung: invalid loadstring key")\n';
const BLOCKED = '-- tungvctung: direct fetching is blocked\nprint("tungvctung: fetching blocked")\n';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  if (req.method !== 'GET') {
    sendText(res, 405, '-- tungvctung: method not allowed\n');
    return;
  }
  const id = (req.query && req.query.id) || '';
  const token = (req.query && req.query.k) || '';
  try {
    const result = await fetchScript(id, { token, headers: req.headers || {} });
    if (result.status === 'ok') {
      res.setHeader('X-Tung-One-Time', result.oneTime ? '1' : '0');
      sendText(res, 200, result.code);
      return;
    }
    if (result.status === 'forbidden') { sendText(res, 403, BAD_KEY); return; }
    if (result.status === 'blocked') { sendText(res, 403, BLOCKED); return; }
    sendText(res, 404, GONE);
  } catch (err) {
    console.error(err);
    sendText(res, 500, '-- tungvctung: server error\nprint("tungvctung: server error")\n');
  }
}
