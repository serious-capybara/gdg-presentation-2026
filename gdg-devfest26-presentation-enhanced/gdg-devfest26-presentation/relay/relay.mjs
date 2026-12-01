// Companion relay. Every open deck tab is a session (its own id); the admin companion lists them,
// sends commands to one, and can mirror one ("follow"). SSE down, POST up. No dependencies.
// /deck-api/* is open (decks are public); /companion/api/* sits behind nginx basic auth.
import http from 'node:http';

const MAX_SESSIONS = 64, MAX_COMPANIONS = 32, MAX_FOLLOWERS = 16, GRACE_MS = 30_000;
const sessions = new Map(); // sid -> { streams:Set, state, since, ua, gone }
const comps = new Set(), followers = new Map(); // sid -> Set(res)
const TIME = /^\d{1,2}:\d{2} (AM|PM)$/, WFID = /^[\w-]{1,80}$/;
const SID = /^[a-z0-9]{8}$/, KEY = /^[a-z0-9-]{1,24}$/, DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const keys = a => Array.isArray(a) && a.length <= 40 && a.every(k => typeof k === 'string' && KEY.test(k)) ? [...a] : null;
// Text overrides: { slideKey: { heading?, text?, name? } }, short plain strings only (rendered as text, never HTML).
const FIELDS = ['heading', 'text', 'name'];
const fields = f => {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const o = {};
  for (const [k, v] of Object.entries(f)) { if (!FIELDS.includes(k) || typeof v !== 'string' || v.length > 200) return null; o[k] = v; }
  return o;
};
const edits = e => {
  if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).length > 40) return null;
  const o = {};
  for (const [k, v] of Object.entries(e)) { const f = fields(v); if (!KEY.test(k) || !f) return null; o[k] = f; }
  return o;
};
// Settings a companion may push to a deck; every field is checked, anything else is rejected.
const settings = c => {
  const o = { type: 'settings' };
  if (c.gfx !== undefined) {
    const g = c.gfx;
    if (!['low', 'medium', 'high', 'extreme', 'custom'].includes(g?.preset) || !['off', 'on', 'extreme'].includes(g.lens) || ![0.5, 0.75, 1, 2].includes(g.res)) return null;
    o.gfx = { preset: g.preset, lens: g.lens, res: g.res };
  }
  if (c.cd !== undefined) {
    const d = c.cd;
    if (typeof d?.on !== 'boolean' || !DT.test(d.reg) || !DT.test(d.start)) return null;
    o.cd = { on: d.on, reg: d.reg, start: d.start };
  }
  if (c.timer !== undefined) {
    const t = c.timer, ids = keys(t?.ids);
    if (!['manual', 'auto', 'interval'].includes(t?.mode) || !['all', 'some'].includes(t.scope) || !ids) return null;
    if (t.every !== undefined && !(typeof t.every === 'number' && t.every >= 3 && t.every <= 3600)) return null;
    if (t.loop !== undefined && typeof t.loop !== 'boolean') return null;
    o.timer = { mode: t.mode, scope: t.scope, ids, ...(t.every !== undefined ? { every: t.every } : {}), ...(t.loop !== undefined ? { loop: t.loop } : {}) };
  }
  if (c.order !== undefined) { if (!(o.order = keys(c.order))) return null; }
  if (c.hidden !== undefined) { if (!(o.hidden = keys(c.hidden))) return null; }
  if (c.edits !== undefined) { if (!(o.edits = edits(c.edits))) return null; }
  if (c.times !== undefined) {
    const t = c.times;
    if (!t || typeof t !== 'object' || Array.isArray(t) || Object.keys(t).length > 60) return null;
    for (const [k, v] of Object.entries(t)) if (!KEY.test(k) || typeof v !== 'string' || !(v === '' || TIME.test(v))) return null;
    o.times = { ...t };
  }
  if (c.ui !== undefined) { if (!['shown', 'hidden'].includes(c.ui?.controls)) return null; o.ui = { controls: c.ui.controls }; }
  return Object.keys(o).length > 1 ? o : null;
};

const openSse = res => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.write(':ok\n\n');
};
const write = (res, data) => res.write(`data: ${data}\n\n`);
const client = ua => {
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const o = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return o ? `${b} on ${o}` : b;
};
const list = () => [...sessions].map(([sid, s]) => ({ sid, since: s.since, client: s.ua, online: s.streams.size > 0, ...s.state }));
const pushList = () => { const d = JSON.stringify({ sessions: list() }); for (const r of comps) write(r, d); };
const pushFollow = sid => { const s = sessions.get(sid), set = followers.get(sid); if (s?.state && set) for (const r of set) write(r, JSON.stringify({ current: s.state.current })); };

const body = req => new Promise((ok, no) => {
  let b = '';
  req.on('data', c => { b += c; if (b.length > 65536) { no(Object.assign(new Error('too large'), { status: 413 })); req.pause(); } });
  req.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { no(e); } });
});
const command = c => {
  if (!SID.test(c?.sid ?? '')) return null;
  if (c.type === 'next' || c.type === 'prev' || c.type === 'reload') return { type: c.type };
  if (c.type === 'goto' && Number.isInteger(c.index) && c.index >= 0 && c.index < 100) return { type: 'goto', index: c.index };
  if (c.type === 'timer' && (c.mode === 'manual' || c.mode === 'auto')) return { type: 'timer', mode: c.mode };
  if (c.type === 'settings') return settings(c);
  if (c.type === 'fullscreen' && typeof c.on === 'boolean') return { type: 'fullscreen', on: c.on };
  // Automations (the deck's own workflow engine): JSON in the deck's export format, or control of one workflow.
  if (c.type === 'wf') {
    if (c.action === 'import' && typeof c.json === 'string' && c.json.length <= 60000) return { type: 'wf', action: 'import', json: c.json, ...(WFID.test(c.replace ?? '') ? { replace: c.replace } : {}) };
    if (['play', 'pause', 'stop'].includes(c.action)) return { type: 'wf', action: c.action };
    if (['select', 'remove'].includes(c.action) && WFID.test(c.id ?? '')) return { type: 'wf', action: c.action, id: c.id };
    return null;
  }
  if (c.type === 'video' && (c.action === 'play' || c.action === 'pause')) return { type: 'video', action: c.action };
  if (c.type === 'video' && c.action === 'seek' && typeof c.t === 'number' && c.t >= 0 && c.t <= 36000) return { type: 'video', action: 'seek', t: c.t };
  return null;
};

setInterval(() => {
  for (const s of sessions.values()) for (const r of s.streams) r.write(':ping\n\n');
  for (const r of comps) r.write(':ping\n\n');
  for (const set of followers.values()) for (const r of set) r.write(':ping\n\n');
}, 25000);

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://relay'), path = url.pathname, sid = url.searchParams.get('sid') ?? '';

    if (req.method === 'GET' && path === '/deck-api/events') {
      if (!SID.test(sid)) return res.writeHead(400).end();
      let s = sessions.get(sid);
      if (!s) {
        if (sessions.size >= MAX_SESSIONS) return res.writeHead(503).end();
        s = { streams: new Set(), state: null, since: Date.now(), ua: client(String(req.headers['user-agent'] ?? '')) };
        sessions.set(sid, s);
      }
      if (s.streams.size >= 4) return res.writeHead(503).end();
      clearTimeout(s.gone);
      openSse(res); s.streams.add(res); pushList();
      res.on('close', () => {
        s.streams.delete(res); pushList();
        // Keep a closed tab listed briefly (reloads reconnect with the same id), then forget it.
        if (!s.streams.size) s.gone = setTimeout(() => { if (!s.streams.size) { sessions.delete(sid); pushList(); } }, GRACE_MS);
      });
      return;
    }
    if (req.method === 'POST' && path === '/deck-api/state') {
      const s = sessions.get(sid);
      if (!s?.streams.size) return res.writeHead(404).end();
      const b = await body(req);
      if (!Number.isInteger(b.current) || !Array.isArray(b.slides)) throw new Error('bad state');
      s.state = {
        current: b.current,
        timer: b.timer === 'auto' ? 'auto' : 'manual',
        settings: b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) ? b.settings : null, // shown read-only in the companion
        wf: b.wf && typeof b.wf === 'object' && Array.isArray(b.wf.list) ? {
          list: b.wf.list.slice(0, 50).map(w => ({ id: WFID.test(w?.id ?? '') ? w.id : '', name: String(w?.name ?? '').slice(0, 80), steps: +w?.steps || 0, total: +w?.total || 0 })),
          active: WFID.test(b.wf.active ?? '') ? b.wf.active : null, playing: b.wf.playing === true, canPlay: b.wf.canPlay === true,
          json: typeof b.wf.json === 'string' && b.wf.json.length <= 60000 ? b.wf.json : null, error: b.wf.error ? String(b.wf.error).slice(0, 200) : null } : null,
        fullscreen: b.fullscreen === true,
        video: b.video && typeof b.video === 'object' ? { t: +b.video.t || 0, d: +b.video.d || 0, paused: b.video.paused === true, muted: b.video.muted === true } : null,
        catalog: Array.isArray(b.catalog) ? b.catalog.slice(0, 100).map(x => ({ key: KEY.test(x?.key ?? '') ? x.key : '', title: String(x?.title ?? '').slice(0, 120), at: x?.at ? String(x.at).slice(0, 12) : null, hidden: x?.hidden === true, baseAt: x?.baseAt ? String(x.baseAt).slice(0, 12) : null, fields: fields(x?.fields) })) : [],
        slides: b.slides.slice(0, 100).map(x => ({ key: KEY.test(x?.key ?? '') ? x.key : '', title: String(x?.title ?? '').slice(0, 120), at: x?.at ? String(x.at).slice(0, 12) : null })),
      };
      pushList(); pushFollow(sid);
      return res.writeHead(204).end();
    }

    if (req.method === 'GET' && path === '/companion/api/events') {
      if (comps.size >= MAX_COMPANIONS) return res.writeHead(503).end();
      openSse(res); comps.add(res); res.on('close', () => comps.delete(res));
      return write(res, JSON.stringify({ sessions: list() }));
    }
    if (req.method === 'GET' && path === '/companion/api/follow') {
      if (!SID.test(sid)) return res.writeHead(400).end();
      const set = followers.get(sid) ?? new Set();
      if (set.size >= MAX_FOLLOWERS) return res.writeHead(503).end();
      followers.set(sid, set);
      openSse(res); set.add(res);
      res.on('close', () => { set.delete(res); if (!set.size) followers.delete(sid); });
      return pushFollow(sid);
    }
    if (req.method === 'POST' && path === '/companion/api/cmd') {
      // JSON only: a cross-site form can't send it without a preflight, which this server never answers.
      if (!req.headers['content-type']?.startsWith('application/json')) return res.writeHead(415).end();
      const raw = await body(req), c = command(raw);
      if (!c) return res.writeHead(400).end();
      const s = sessions.get(raw.sid);
      if (!s?.streams.size) return res.writeHead(409).end(); // that session isn't connected
      for (const r of s.streams) write(r, JSON.stringify(c));
      return res.writeHead(204).end();
    }
    res.writeHead(404).end();
  } catch (e) {
    if (!res.headersSent) res.writeHead(e?.status || 400, { Connection: 'close' }).end();
  }
}).listen(8080);
