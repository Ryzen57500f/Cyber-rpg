// Настоящий server.js + локальная подмена Supabase (Auth, таблицы, rpc)
const http = require('node:http'), { spawn } = require('node:child_process'), WebSocket = require('ws');
module.exports = async function start(port) {
  const db = { rows: {}, dead: [false, false, false, false, false], broken: false }, tokens = new Map();
  const token = (id, ttl = 3600) => { const t = 'h.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + ttl, n: tokens.size })).toString('base64url') + '.s'; tokens.set(t, id); return t; };
  const mock = http.createServer((q, res) => { let body = ''; q.on('data', d => body += d); q.on('end', () => {
    const u = new URL(q.url, 'http://x'), send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.pathname === '/auth/v1/user') { const id = tokens.get((q.headers.authorization || '').slice(7)); return send(id ? 200 : 401, id ? { id } : {}); }
    if (db.broken) return send(500, { message: 'down' });
    if (u.pathname.endsWith('finish_boss_battle')) {
      const a = JSON.parse(body), row = db.rows[a.p_player_id], idx = a.p_server_idx;
      if (db.dead[idx] || !row || row.version !== a.p_expected_version) return send(200, false);
      db.dead[idx] = true;
      db.rows[a.p_player_id] = { state: a.p_state, version: row.version + 1 };
      return send(200, true);
    }
    if (u.pathname.endsWith('destroy_server')) { db.dead[JSON.parse(body).idx] = true; return send(200, null); }
    if (u.pathname.endsWith('world_state')) return send(200, [{ value: { servers: db.dead } }]);
    const id = (u.searchParams.get('player_id') || '').slice(3);
    if (q.method === 'GET') return send(200, db.rows[id] ? [db.rows[id]] : []);
    const row = JSON.parse(body), key = row.player_id || id;
    if (q.method === 'PATCH' && u.searchParams.get('version') !== 'eq.' + db.rows[key].version) return send(200, []);
    db.rows[key] = { state: row.state, version: row.version }; send(200, [{ version: row.version }]);
  }); });
  await new Promise(r => mock.listen(0, r));
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, SUPABASE_URL: `http://localhost:${mock.address().port}`, SUPABASE_SERVICE_ROLE_KEY: 'test' } });
  await new Promise(r => srv.stdout.on('data', d => String(d).includes('запущен') && r()));
  async function connect(t) {
    const ws = new WebSocket(`ws://localhost:${port}/ws`), box = [], wait = [];
    ws.on('message', d => { const m = JSON.parse(d); wait.length ? wait.shift()(m) : box.push(m); });
    await new Promise(r => ws.once('open', r));
    const c = { next: () => box.length ? Promise.resolve(box.shift()) : new Promise(r => wait.push(r)), close: () => ws.close() };
    c.ask = m => { ws.send(JSON.stringify(m)); return c.next(); };
    c.op = (name, args = [], opId = 'op-' + Math.random().toString(36).slice(2, 12)) => c.ask({ type: 'op', name, args, opId });
    if (t) c.auth = await c.ask({ type: 'auth', token: t });
    return c;
  }
  const seed = (id, state) => { db.rows[id] = { state: { ...state }, version: 0 }; };\n  const resetWorld = () => { db.dead.fill(false); };\n  return { db, token, connect, seed, resetWorld, stop() { srv.kill(); mock.closeAllConnections(); mock.close(); } };
};
