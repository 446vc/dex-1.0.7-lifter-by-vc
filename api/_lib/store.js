// Server storage for hosted loadstrings.
// Uses Vercel KV / Upstash Redis REST when KV_REST_API_URL +
// KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_*) are set on the project.
// Without a connected store it falls back to in-memory storage, which
// works while the server instance stays warm but is NOT permanent -
// the API reports persistent:false in that case.

const kvUrl = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const persistent = Boolean(kvUrl && kvToken);

const memory = globalThis.__tungvctungStore || (globalThis.__tungvctungStore = new Map());

function keyFor(id) {
  return `tung:${id}`;
}

async function kvCommand(path, init) {
  const res = await fetch(`${kvUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${kvToken}`, ...(init && init.headers) },
  });
  if (!res.ok) throw new Error(`Storage request failed (${res.status})`);
  return res.json();
}

export async function storeSet(id, record) {
  if (persistent) {
    await kvCommand(`/set/${encodeURIComponent(keyFor(id))}`, {
      method: 'POST',
      body: JSON.stringify(record),
    });
  } else {
    memory.set(id, record);
  }
}

export async function storeGet(id) {
  if (persistent) {
    const data = await kvCommand(`/get/${encodeURIComponent(keyFor(id))}`);
    if (!data || data.result == null) return null;
    try { return JSON.parse(data.result); } catch { return null; }
  }
  return memory.get(id) || null;
}

export async function storeDelete(id) {
  if (persistent) {
    await kvCommand(`/del/${encodeURIComponent(keyFor(id))}`, { method: 'POST' });
  } else {
    memory.delete(id);
  }
}
