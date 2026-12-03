import fs from 'fs';
import { fileURLToPath, pathToFileURL } from "url"; import http from 'http';
// Run:  node _internal/planner/serve-local.mjs   then open http://localhost:8799/trip
// Real worker.js + astro/public + in-memory KV. Workers AI is mocked to fail, so plans come from fallback().
const ROOT = process.argv[2] || fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");
const W = (await import(pathToFileURL(ROOT + '/worker.js').href)).default;
const kv = new Map();
const TRIPS = { async get(k) { return kv.has(k) ? kv.get(k).value : null; }, async put(k, v, o = {}) { kv.set(k, { value: v, metadata: o.metadata }); }, async list({ prefix, limit }) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).slice(0, limit).map(name => ({ name, metadata: kv.get(name).metadata })) }; } };
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };
const ASSETS = { async fetch(req) { const u = new URL(req.url); let p = u.pathname; if (p === '/trip') p = '/trip.html'; const f = ROOT + '/astro/public' + p; if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('nf', { status: 404 }); return new Response(fs.readFileSync(f), { headers: { 'content-type': types[p.split('.').pop()] || 'application/octet-stream' } }); } };
const AI = { async run() { throw new Error('no AI locally'); } };   // exercises the deterministic fallback
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await W.fetch(new Request('http://localhost:8799' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { TRIPS, ASSETS, AI }, {});
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8799, () => console.log('listening 8799'));
