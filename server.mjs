// Game server: hands out the page and passes messages between the players of a room. Start: node server.mjs (PORT from the environment).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'), PORT = +process.env.PORT || 3000, MAX = 8, MAPS = ['city', 'ridge'], CARS = ['kaze', 'tora', 'bison', 'raiden'];
const page = fs.readFileSync(path.join(ROOT, 'index.html')), etag = '"' + crypto.createHash('sha1').update(page).digest('hex').slice(0, 16) + '"', small = fs.existsSync(path.join(ROOT, 'index.html.br')) ? fs.readFileSync(path.join(ROOT, 'index.html.br')) : null; // packed by the build, a free server has no power for it
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0]; if (url === '/health') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size, players: [...rooms.values()].reduce((a, r) => a + r.players.size, 0) }));
  if (url !== '/' && url !== '/index.html') return res.writeHead(404).end('Not found'); if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
  const accept = req.headers['accept-encoding'] || '', enc = small && /\bbr\b/.test(accept) ? 'br' : null, body = enc ? small : page; res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-cache', etag, vary: 'accept-encoding', ...(enc && { 'content-encoding': enc }) }).end(req.method === 'HEAD' ? undefined : body);
});
const rooms = new Map(), wss = new WebSocketServer({ server, path: '/play', maxPayload: 4096 }); let ids = 0;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', code = () => { let c; do c = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(c)); return c; };
const say = (p, m) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 256e3) p.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }, all = (room, m, but) => { const s = JSON.stringify(m); for (const p of room.players.values()) if (p !== but) say(p, s); };
const nums = (d, n) => Array.isArray(d) && d.length === n && d.every(Number.isFinite), clean = s => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14), look = m => ({ car: CARS.includes(m.car) ? m.car : 'kaze', paint: String(m.paint || '').slice(0, 16), rim: String(m.rim || '').slice(0, 16) }), face = p => ({ id: p.id, name: p.name, ...p.look, dents: p.dents });
function endRace(room) { clearTimeout(room.timer); room.race = null; room.fin = []; all(room, { t: 'free' }); }

wss.on('connection', ws => {
  let me = null, room = null, tokens = 120, last = Date.now(); ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  const hello = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.on('message', raw => {
    const now = Date.now(); tokens = Math.min(120, tokens + (now - last) * .08); last = now; if (--tokens < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (!me) {
      if (m.t !== 'join') return; const want = typeof m.room === 'string' ? m.room.toUpperCase().slice(0, 4) : null; if (want) { room = rooms.get(want); if (!room) return say({ ws }, { t: 'no', why: `There is no room ${clean(want)} right now.` }); if (room.players.size >= MAX) { room = null; return say({ ws }, { t: 'no', why: 'That room is full.' }); } }
      else { if (rooms.size > 500) return say({ ws }, { t: 'no', why: 'The server is full.' }); const c = code(); rooms.set(c, room = { code: c, map: MAPS.includes(m.map) ? m.map : 'city', conditions: /^[a-z]{2,10}$/.test(m.conditions) ? m.conditions : 'dynamic', players: new Map(), host: null, race: null, fin: [], born: now }); }
      clearTimeout(hello); me = { id: ++ids, ws, name: clean(m.name) || 'Driver ' + ids, look: look(m), dents: [] }; room.host ??= me.id; say(me, { t: 'welcome', id: me.id, room: room.code, host: room.host, map: room.map, conditions: room.conditions, age: (now - room.born) / 1000, players: [...room.players.values()].map(face) }); all(room, { t: 'in', p: face(me) }); room.players.set(me.id, me); return;
    }
    if (m.t === 's') { if (nums(m.d, 19)) all(room, { t: 's', i: me.id, d: m.d }, me); }
    else if (m.t === 'hit') { const p = room.players.get(m.to); if (p && p !== me && nums(m.d, 4)) say(p, { t: 'hit', i: me.id, d: m.d }); }
    else if (m.t === 'dent') { if (nums(m.d, 6)) { me.dents.push(m.d); if (me.dents.length > 24) me.dents.shift(); all(room, { t: 'dent', i: me.id, d: m.d }, me); } }
    else if (m.t === 'fix') { me.dents = []; all(room, { t: 'fix', i: me.id }, me); } else if (m.t === 'prop') { if (nums(m.d, 7)) all(room, { t: 'prop', d: m.d }, me); }
    else if (m.t === 'look') { me.look = look(m); me.dents = []; all(room, { t: 'look', i: me.id, p: me.look }, me); }
    else if (m.t === 'start') { if (me.id !== room.host || room.race) return; const mode = m.mode === 'drift' ? 'drift' : 'time', grid = {}; let k = 0; for (const id of room.players.keys()) grid[id] = k++; const ending = crypto.randomInt(2) ? 'storm' : 'night'; room.race = { mode, at: now + 5000, in: new Set(room.players.keys()) }; room.fin = []; all(room, { t: 'race', mode, wait: 5, grid, ending }); clearTimeout(room.timer); room.timer = setTimeout(() => endRace(room), 15 * 60e3); }
    else if (m.t === 'fin') { const r = room.race; if (!r || !r.in.has(me.id) || !Number.isFinite(m.time) || !Number.isFinite(m.score) || room.fin.some(f => f.id === me.id)) return; room.fin.push({ id: me.id, name: me.name, time: m.time, score: m.score }); room.fin.sort((a, b) => (r.mode === 'drift' ? b.score - a.score : a.time - b.time)); all(room, { t: 'fin', list: room.fin, mode: r.mode }); done(); }
  });
  const done = () => { const r = room?.race; if (!r || !room.fin.length) return; if ([...r.in].every(id => !room.players.has(id) || room.fin.some(f => f.id === id))) { clearTimeout(room.timer); room.timer = setTimeout(() => endRace(room), 14000); } else if (room.fin.length === 1) { clearTimeout(room.timer); room.timer = setTimeout(() => endRace(room), 60e3); } };
  ws.on('close', () => { clearTimeout(hello); if (!me || !room) return; room.players.delete(me.id); if (!room.players.size) { clearTimeout(room.timer); rooms.delete(room.code); return; } if (room.host === me.id) room.host = room.players.keys().next().value; all(room, { t: 'out', i: me.id, host: room.host }); done(); });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000).unref();
server.listen(PORT, () => console.log('Listening on ' + PORT));
