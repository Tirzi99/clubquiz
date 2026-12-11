import { DurableObject } from "cloudflare:workers";
import { CLUBS } from "./clubs.js";

const MODEL = "claude-sonnet-5-5";
const MCQ_LIMIT = [7, 8, 10], TEXT_LIMIT = 25;
const BASE = { mcq: [100, 150, 250], text: [150, 250, 400] };
const MAX_GEN_PER_DAY = 40;
const PLAN = [[1, 7], [2, 8], [3, 5]];

/* ---------- أدوات ---------- */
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
  return answers.some(a => { const y = norm(a); if (!y) return false; if (x === y || (y.length >= 4 && x.length <= y.length + 14 && x.includes(y))) return true;
    const tol = y.length >= 9 ? 2 : y.length >= 5 ? 1 : 0; return tol > 0 && lev(x, y) <= tol; });
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json" } });
const BAD_NICK = ["كس", "زب", "عرص", "نيك", "شرموط", "قحبه", "fuck", "shit", "bitch", "dick", "pussy", "porn", "nigger"];
const nickOk = n => { const t = norm(n); return !BAD_NICK.some(w => t.includes(norm(w))) && !/https?:|www\.|@|\d{7,}/i.test(n); };

/* ---------- توليد الأسئلة ---------- */
function prompt(c) {
  return `Club: ${c.en} (${c.ar}), ${c.g}.
Write 36 football quiz questions in Arabic about this club: 12 of difficulty 1 (famous facts: trophies, stadium, nickname, star players, colours), 12 of difficulty 2 (managers, notable transfers, records, famous seasons), 12 of difficulty 3 (deep match details: who scored in famous matches such as finals and derbies, which player came on as a substitute for whom in a famous match, whether a famous sending-off was a straight red card or two yellow cards, who captained the side in a final, who assisted a famous goal, etc.).
STRICT RULES: include only facts you are highly confident are true and well documented; if unsure, write a different question. Never ask for exact minutes or obscure matches. Every question must have exactly one unambiguous answer that cannot change over time; mention the season or year in the question when needed. About 30% should be type "text" (short typed answer: a person's name, a number or a place) and the rest "mcq" with exactly 4 plausible options. For text answers give in "x" 2-6 accepted variants (Arabic and English spellings, surname only).
Return ONLY a JSON array, no prose. Objects: {"t":"mcq","d":1,"q":"...","o":["..","..","..",".."],"a":0} or {"t":"text","d":2,"q":"...","a":"..","x":[".."]}`;
}
function valid(q) {
  if (!q || typeof q.q !== "string" || q.q.length < 8 || ![1, 2, 3].includes(q.d)) return false;
  if (q.t === "mcq") return Array.isArray(q.o) && q.o.length === 4 && new Set(q.o).size === 4 && q.o.every(o => typeof o === "string" && o) && Number.isInteger(q.a) && q.a >= 0 && q.a < 4;
  if (q.t === "text") return typeof q.a === "string" && q.a.length > 0 && (q.x === undefined || Array.isArray(q.x));
  return false;
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sess = new Map(); this.gens = new Map(); this.hits = new Map();
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS pool(qid TEXT PRIMARY KEY, club TEXT, json TEXT, rep INTEGER DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS scores(club TEXT, nick TEXT, score INTEGER, ts INTEGER, PRIMARY KEY(club,nick))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER)");
  }
  good(club) { return this.sql.exec("SELECT qid, json FROM pool WHERE club=? AND rep<2", club).toArray(); }
  async generate(c) {
    const day = new Date().toISOString().slice(0, 10), k = "gen:" + day;
    const used = (this.sql.exec("SELECT v FROM meta WHERE k=?", k).toArray()[0] || { v: 0 }).v;
    if (used >= MAX_GEN_PER_DAY) throw new Error("limit");
    this.sql.exec("INSERT INTO meta(k,v) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET v=v+1", k);
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": this.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 9000, system: "You are a meticulous football historian who writes accurate quiz questions.", messages: [{ role: "user", content: prompt(c) }] }),
    });
    if (!r.ok) throw new Error("api " + r.status);
    const d = await r.json();
    let t = (d.content || []).map(b => b.text || "").join("").replace(/```json|```/g, "").trim();
    const arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
    for (const q of arr) if (valid(q)) this.sql.exec("INSERT OR IGNORE INTO pool(qid,club,json) VALUES(?,?,?)", c.id + ":" + hash(q.q), c.id, JSON.stringify(q));
  }
  async ensure(c) {
    if (this.good(c.id).length >= 24) return;
    if (!this.gens.has(c.id)) this.gens.set(c.id, this.generate(c).finally(() => this.gens.delete(c.id)));
    try { await this.gens.get(c.id); } catch (e) { if (this.good(c.id).length < 14) throw e; }
  }
  pick(c) {
    const rows = shuffle(this.good(c.id).map(r => ({ id: r.qid, ...JSON.parse(r.json) })));
    const out = [];
    for (const [d, n] of PLAN) out.push(...rows.filter(q => q.d === d).slice(0, n));
    for (const q of rows) { if (out.length >= 20) break; if (!out.includes(q)) out.push(q); }
    return out.slice(0, 20).sort((a, b) => a.d - b.d).map(q => {
      if (q.t === "mcq") { const o = shuffle(q.o.map((t, i) => ({ t, ok: i === q.a }))); return { ...q, o: o.map(x => x.t), a: o.findIndex(x => x.ok) }; }
      return q;
    });
  }
  limit(q) { return q.t === "mcq" ? MCQ_LIMIT[q.d - 1] : TEXT_LIMIT; }

  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, ip = req.headers.get("cf-connecting-ip") || "?";
    try {
      const b = req.method === "POST" ? await req.json() : {};
      if (p === "/api/start") {
        const c = CLUBS.find(x => x.id === b.club); if (!c) return json({ error: "club" }, 400);
        const now = Date.now(), h = (this.hits.get(ip) || []).filter(t => now - t < 3600e3);
        if (h.length >= 15) return json({ error: "rate" }, 429);
        h.push(now); this.hits.set(ip, h);
        try { await this.ensure(c); } catch { return json({ error: "gen" }, 503); }
        const qs = this.pick(c);
        if (qs.length < 10) return json({ error: "gen" }, 503);
        const sid = crypto.randomUUID();
        this.sess.set(sid, { club: c.id, qs, i: 0, t0: now, score: 0, done: false, sub: false, rep: new Set() });
        if (this.sess.size > 500) this.sess.delete(this.sess.keys().next().value);
        return json({ sid, club: c, qs: qs.map(q => ({ t: q.t, d: q.d, q: q.q, o: q.o, limit: this.limit(q) })) });
      }
      if (p === "/api/answer") {
        const s = this.sess.get(b.sid); if (!s || s.done || b.i !== s.i) return json({ error: "session" }, 400);
        const q = s.qs[s.i], lim = this.limit(q), el = (Date.now() - s.t0) / 1000;
        let ok = false;
        if (el <= lim + 1.5) ok = q.t === "mcq" ? b.a === q.a : judge(b.a, [q.a, ...(q.x || [])]);
        const pts = ok ? Math.round(BASE[q.t][q.d - 1] * (0.5 + 0.5 * Math.max(0, 1 - el / lim))) : 0;
        s.score += pts; s.i++; s.t0 = Date.now(); if (s.i >= s.qs.length) s.done = true;
        return json({ ok, pts, total: s.score, answer: q.t === "mcq" ? q.o[q.a] : q.a, done: s.done });
      }
      if (p === "/api/report") {
        const s = this.sess.get(b.sid), q = s && s.qs[b.i]; if (!q || s.rep.has(b.i)) return json({ ok: true });
        s.rep.add(b.i); this.sql.exec("UPDATE pool SET rep=rep+1 WHERE qid=?", q.id); return json({ ok: true });
      }
      if (p === "/api/submit") {
        const s = this.sess.get(b.sid); const nick = String(b.nick || "").trim().slice(0, 16);
        if (!s || !s.done || s.sub) return json({ error: "session" }, 400);
        if (nick.length < 2 || !nickOk(nick)) return json({ error: "nick" }, 400);
        s.sub = true;
        this.sql.exec("INSERT INTO scores(club,nick,score,ts) VALUES(?,?,?,?) ON CONFLICT(club,nick) DO UPDATE SET score=MAX(score,excluded.score), ts=excluded.ts", s.club, nick, s.score, Date.now());
        const best = this.sql.exec("SELECT score FROM scores WHERE club=? AND nick=?", s.club, nick).toArray()[0].score;
        const rank = this.sql.exec("SELECT COUNT(*) c FROM scores WHERE club=? AND score>?", s.club, best).toArray()[0].c + 1;
        return json({ rank, best });
      }
      if (p === "/api/board") {
        const club = url.searchParams.get("club");
        return json({ rows: this.sql.exec("SELECT nick, score FROM scores WHERE club=? ORDER BY score DESC, ts ASC LIMIT 100", club).toArray() });
      }
    } catch (e) { return json({ error: "server" }, 500); }
    return json({ error: "notfound" }, 404);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/clubs") return json(CLUBS);
    if (url.pathname.startsWith("/api/")) return env.HUB.get(env.HUB.idFromName("main")).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
