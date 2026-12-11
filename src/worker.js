import { DurableObject } from "cloudflare:workers";
import { CLUBS, LEAGUES } from "./clubs.js";
import { SEED } from "./seed.js";

const MCQ_LIMIT = [7, 8, 10], TEXT_LIMIT = 25, PLAN = [[1, 7], [2, 8], [3, 5]], MIN_READY = 20;

const norm = s => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]+/gu, "");
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[n];
}
function judge(input, answers) {
  const x = norm(String(input || "").slice(0, 40)); if (!x) return false;
  return answers.some(a => { const y = norm(a); if (!y) return false;
    if (x === y || (y.length >= 4 && x.length <= y.length + 14 && x.includes(y))) return true;
    const tol = y.length >= 9 ? 2 : y.length >= 5 ? 1 : 0; return tol > 0 && lev(x, y) <= tol; });
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json" } });
const BAD_NICK = ["كس", "زب", "عرص", "نيك", "شرموط", "قحبه", "fuck", "shit", "bitch", "dick", "pussy", "porn", "nigger"];
const nickOk = n => { const t = norm(n); return !BAD_NICK.some(w => t.includes(norm(w))) && !/https?:|www\.|@|\d{7,}/i.test(n); };

function clean(it) {
  if (!it || !CLUBS.some(c => c.id === it.club)) return null;
  const d = +it.d, t = it.t, q = String(it.q || "").trim(), a = String(it.a ?? "").trim();
  if (![1, 2, 3].includes(d) || q.length < 6 || !a) return null;
  if (t === "mcq") {
    const o = Array.isArray(it.o) ? it.o.map(s => String(s).trim()) : [];
    if (o.length !== 4 || new Set(o).size !== 4 || !o.includes(a)) return null;
    return { club: it.club, t, d, q, o, a, x: [], v: it.v ? 1 : 0 };
  }
  if (t === "text") return { club: it.club, t, d, q, o: [], a, x: (Array.isArray(it.x) ? it.x : []).map(s => String(s).trim()).filter(Boolean).slice(0, 8), v: it.v ? 1 : 0 };
  return null;
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sess = new Map(); this.hits = new Map(); this.fails = new Map();
    this.sql = ctx.storage.sql;
    const x = s => this.sql.exec(s);
    x("CREATE TABLE IF NOT EXISTS qs(id INTEGER PRIMARY KEY AUTOINCREMENT, club TEXT, t TEXT, d INTEGER, q TEXT, o TEXT, a TEXT, x TEXT, status TEXT DEFAULT 'pending', rep INTEGER DEFAULT 0, v INTEGER DEFAULT 0)");
    x("CREATE TABLE IF NOT EXISTS board(club TEXT, nick TEXT, score INTEGER, time REAL, ts INTEGER, PRIMARY KEY(club,nick))");
    x("CREATE TABLE IF NOT EXISTS ch(id TEXT PRIMARY KEY, club TEXT, qids TEXT, nick TEXT, score INTEGER, max INTEGER)");
    x("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER)");
    if (!this.sql.exec("SELECT v FROM meta WHERE k='seeded'").toArray().length) {
      for (const it of SEED) { const c = clean(it); if (c) this.ins(c, "pending"); }
      this.sql.exec("INSERT INTO meta(k,v) VALUES('seeded',1)");
    }
  }
  ins(c, status) { this.sql.exec("INSERT INTO qs(club,t,d,q,o,a,x,status,v) VALUES(?,?,?,?,?,?,?,?,?)", c.club, c.t, c.d, c.q, JSON.stringify(c.o), c.a, JSON.stringify(c.x), status, c.v); }
  row(r) { return { ...r, o: JSON.parse(r.o), x: JSON.parse(r.x) }; }
  live(club) { return this.sql.exec("SELECT * FROM qs WHERE club=? AND status='approved' AND rep<2", club).toArray().map(r => this.row(r)); }
  limit(q) { return q.t === "mcq" ? MCQ_LIMIT[q.d - 1] : TEXT_LIMIT; }
  prep(q) { return q.t === "mcq" ? { ...q, o: shuffle(q.o) } : q; }
  pick(club) {
    const rows = shuffle(this.live(club)), out = [];
    for (const [d, n] of PLAN) out.push(...rows.filter(q => q.d === d).slice(0, n));
    for (const q of rows) { if (out.length >= 20) break; if (!out.includes(q)) out.push(q); }
    return out.slice(0, 20).sort((a, b) => a.d - b.d).map(q => this.prep(q));
  }
  admin(req, ip) {
    const f = this.fails.get(ip) || { n: 0, t: 0 };
    if (f.n >= 8 && Date.now() - f.t < 600e3) return 429;
    if (!this.env.ADMIN_PASSWORD) return 503;
    if (req.headers.get("x-admin") !== this.env.ADMIN_PASSWORD) { this.fails.set(ip, { n: f.n + 1, t: Date.now() }); return 401; }
    this.fails.delete(ip); return 0;
  }

  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, ip = req.headers.get("cf-connecting-ip") || "?";
    try {
      const b = req.method === "POST" ? await req.json() : {};
      if (p === "/api/clubs") {
        const n = {}; for (const r of this.sql.exec("SELECT club, COUNT(*) c FROM qs WHERE status='approved' AND rep<2 GROUP BY club").toArray()) n[r.club] = r.c;
        return json({ leagues: LEAGUES, min: MIN_READY, clubs: CLUBS.map(c => ({ ...c, n: n[c.id] || 0 })) });
      }
      if (p === "/api/ch") {
        const r = this.sql.exec("SELECT * FROM ch WHERE id=?", url.searchParams.get("id") || "").toArray()[0];
        if (!r) return json({ error: "nf" }, 404);
        return json({ club: r.club, nick: r.nick, score: r.score, max: r.max });
      }
      if (p === "/api/start") {
        const c = CLUBS.find(x => x.id === b.club); if (!c) return json({ error: "club" }, 400);
        const now = Date.now(), h = (this.hits.get(ip) || []).filter(t => now - t < 3600e3);
        if (h.length >= 30) return json({ error: "rate" }, 429);
        h.push(now); this.hits.set(ip, h);
        let qs = null, ch = null;
        if (b.c) {
          const r = this.sql.exec("SELECT * FROM ch WHERE id=? AND club=?", String(b.c), c.id).toArray()[0];
          if (r) {
            const ids = JSON.parse(r.qids), live = new Map(this.live(c.id).map(q => [q.id, q]));
            const got = ids.map(i => live.get(i)).filter(Boolean);
            if (got.length >= 15) { qs = got.map(q => this.prep(q)); ch = { nick: r.nick, score: r.score, max: r.max }; }
          }
        }
        if (!qs) { if (this.live(c.id).length < MIN_READY) return json({ error: "notready" }, 409); qs = this.pick(c.id); }
        const sid = crypto.randomUUID(), max = qs.reduce((a, q) => a + q.d, 0);
        this.sess.set(sid, { club: c.id, qs, i: 0, t0: now, score: 0, time: 0, max, done: false, sub: false, rep: new Set() });
        if (this.sess.size > 500) this.sess.delete(this.sess.keys().next().value);
        return json({ sid, max, ch, qs: qs.map(q => ({ t: q.t, d: q.d, q: q.q, o: q.t === "mcq" ? q.o : undefined, limit: this.limit(q) })) });
      }
      if (p === "/api/answer") {
        const s = this.sess.get(b.sid); if (!s || s.done || b.i !== s.i) return json({ error: "session" }, 400);
        const q = s.qs[s.i], lim = this.limit(q), el = (Date.now() - s.t0) / 1000;
        let ok = false;
        if (el <= lim + 1.5) ok = q.t === "mcq" ? (Number.isInteger(b.a) && q.o[b.a] === q.a) : judge(b.a, [q.a, ...q.x]);
        const pts = ok ? q.d : 0;
        s.score += pts; s.time += Math.min(el, lim); s.i++; s.t0 = Date.now();
        if (s.i >= s.qs.length) s.done = true;
        return json({ ok, pts, total: s.score, answer: q.a, done: s.done, max: s.max });
      }
      if (p === "/api/report") {
        const s = this.sess.get(b.sid), q = s && s.qs[b.i]; if (!q || s.rep.has(b.i)) return json({ ok: true });
        s.rep.add(b.i); this.sql.exec("UPDATE qs SET rep=rep+1 WHERE id=?", q.id); return json({ ok: true });
      }
      if (p === "/api/submit") {
        const s = this.sess.get(b.sid), nick = String(b.nick || "").trim().slice(0, 16);
        if (!s || !s.done || s.sub) return json({ error: "session" }, 400);
        if (nick.length < 2 || !nickOk(nick)) return json({ error: "nick" }, 400);
        s.sub = true;
        this.sql.exec("INSERT INTO board(club,nick,score,time,ts) VALUES(?,?,?,?,?) ON CONFLICT(club,nick) DO UPDATE SET score=excluded.score,time=excluded.time,ts=excluded.ts WHERE excluded.score>board.score OR (excluded.score=board.score AND excluded.time<board.time)", s.club, nick, s.score, s.time, Date.now());
        const r = this.sql.exec("SELECT score,time FROM board WHERE club=? AND nick=?", s.club, nick).toArray()[0];
        const rank = this.sql.exec("SELECT COUNT(*) c FROM board WHERE club=? AND (score>? OR (score=? AND time<?))", s.club, r.score, r.score, r.time).toArray()[0].c + 1;
        return json({ rank, best: r.score });
      }
      if (p === "/api/challenge") {
        const s = this.sess.get(b.sid); if (!s || !s.done) return json({ error: "session" }, 400);
        let nick = String(b.nick || "").trim().slice(0, 16); if (!nickOk(nick) || nick.length < 2) nick = "لاعب";
        const id = Math.random().toString(36).slice(2, 8);
        this.sql.exec("INSERT INTO ch(id,club,qids,nick,score,max) VALUES(?,?,?,?,?,?)", id, s.club, JSON.stringify(s.qs.map(q => q.id)), nick, s.score, s.max);
        return json({ id });
      }
      if (p === "/api/board") {
        return json({ rows: this.sql.exec("SELECT nick, score, time FROM board WHERE club=? ORDER BY score DESC, time ASC LIMIT 100", url.searchParams.get("club") || "").toArray() });
      }
      if (p.startsWith("/api/admin/")) {
        const bad = this.admin(req, ip); if (bad) return json({ error: "auth" }, bad);
        if (p === "/api/admin/list") {
          let sq = "SELECT * FROM qs WHERE 1=1"; const a = [];
          if (b.status) { sq += " AND status=?"; a.push(b.status); }
          if (b.club) { sq += " AND club=?"; a.push(b.club); }
          if (b.flag) sq += " AND rep>0";
          const rows = this.sql.exec(sq + " ORDER BY club, d, id LIMIT 300", ...a).toArray().map(r => this.row(r));
          const cnt = {}; for (const r of this.sql.exec("SELECT status, COUNT(*) c FROM qs GROUP BY status").toArray()) cnt[r.status] = r.c;
          return json({ rows, cnt });
        }
        if (p === "/api/admin/set") {
          if (!["approved", "pending", "rejected"].includes(b.status)) return json({ error: "bad" }, 400);
          this.sql.exec("UPDATE qs SET status=?, rep=0 WHERE id=?", b.status, +b.id); return json({ ok: true });
        }
        if (p === "/api/admin/del") { this.sql.exec("DELETE FROM qs WHERE id=?", +b.id); return json({ ok: true }); }
        if (p === "/api/admin/approveclub") {
          this.sql.exec("UPDATE qs SET status='approved', rep=0 WHERE club=? AND status='pending'", String(b.club)); return json({ ok: true });
        }
        if (p === "/api/admin/add") {
          const items = Array.isArray(b.items) ? b.items : [b.item]; let ok = 0, bad = 0;
          const st = b.status === "approved" ? "approved" : "pending";
          for (const it of items) { const c = clean(it); if (c) { this.ins(c, st); ok++; } else bad++; }
          return json({ ok, bad });
        }
      }
    } catch (e) { return json({ error: "server" }, 500); }
    return json({ error: "notfound" }, 404);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return env.HUB.get(env.HUB.idFromName("main")).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
