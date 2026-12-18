"use strict";
const express = require("express");
const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const path = require("path");

const { MONGODB_URI, JWT_SECRET } = process.env;
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === "production";
const ALLOW_REGISTER = process.env.ALLOW_REGISTER !== "false";

if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("MONGODB_URI va kamida 32 belgili JWT_SECRET muhit o'zgaruvchilari kerak.");
  process.exit(1);
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'");
  next();
});

// Boshqa saytdan kelgan yozuv so'rovlarini rad etamiz
app.use((req, res, next) => {
  if (req.method !== "GET" && req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) throw new Error("origin");
    } catch (e) {
      return res.status(403).json({ error: "Ruxsat yo’q" });
    }
  }
  next();
});

// Kirish urinishlarini cheklash (xotirada, IP bo'yicha)
const hits = new Map();
function limiter(req, res, next) {
  const now = Date.now(), rec = hits.get(req.ip) || { n: 0, reset: now + 15 * 60 * 1000 };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + 15 * 60 * 1000; }
  rec.n++; hits.set(req.ip, rec);
  if (rec.n > 20) return res.status(429).json({ error: "Juda ko’p urinish. 15 daqiqadan keyin qayta urining." });
  next();
}
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (n > v.reset) hits.delete(k); }, 600000).unref();

const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const cookieOpts = { httpOnly: true, sameSite: "strict", secure: PROD, path: "/" };

function setLogin(res, id, username) {
  const token = jwt.sign({ sub: id, u: username }, JWT_SECRET, { algorithm: "HS256", expiresIn: "30d" });
  res.cookie("token", token, { ...cookieOpts, maxAge: 30 * 24 * 3600 * 1000 });
}
function requireAuth(req, res, next) {
  const m = /(?:^|;\s*)token=([^;]+)/.exec(req.headers.cookie || "");
  try {
    const p = jwt.verify(m ? m[1] : "", JWT_SECRET, { algorithms: ["HS256"] });
    req.user = { id: p.sub, username: p.u };
    next();
  } catch (e) {
    res.status(401).json({ error: "Kirish kerak" });
  }
}
function creds(body) {
  const u = String((body && body.username) || "").trim().toLowerCase();
  const p = String((body && body.password) || "");
  if (!/^[a-z0-9_.-]{3,32}$/.test(u)) return { error: "Nom 3-32 belgi bo’lsin: lotin harflari, raqam, _ . -" };
  if (p.length < 8 || p.length > 100) return { error: "Parol kamida 8 belgi bo’lsin." };
  return { u, p };
}
function clean(it) {
  if (!it || typeof it !== "object") return null;
  const sum = Number(it.sum);
  if (typeof it.name !== "string" || !it.name.trim() || !isFinite(sum) || sum <= 0 || sum > 1e12) return null;
  const clamp = (v, max) => Math.min(Math.max(Number(v) || 0, 0), max);
  return {
    id: String(it.id || "").slice(0, 64) || crypto.randomUUID(),
    name: it.name.trim().slice(0, 80),
    sum,
    note: typeof it.note === "string" ? it.note.slice(0, 200) : "",
    dir: it.dir === "owe" ? "owe" : "owed",
    paid: !!it.paid,
    pays: clamp(it.pays, 1e12),
    months: Math.floor(clamp(it.months, 120)),
    due: /^\d{4}-\d{2}-\d{2}$/.test(it.due || "") ? it.due : "",
    ts: Number(it.ts) > 0 ? Number(it.ts) : Date.now()
  };
}

let users, ledgers;
const DUMMY = bcrypt.hashSync("dummy-password", 12);

app.get("/healthz", (req, res) => res.send("ok"));

app.post("/api/register", limiter, ah(async (req, res) => {
  if (!ALLOW_REGISTER) return res.status(403).json({ error: "Ro’yxatdan o’tish yopilgan." });
  const c = creds(req.body);
  if (c.error) return res.status(400).json({ error: c.error });
  const hash = await bcrypt.hash(c.p, 12);
  try {
    const r = await users.insertOne({ username: c.u, hash, createdAt: new Date() });
    setLogin(res, r.insertedId.toString(), c.u);
    res.json({ username: c.u });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: "Bu nom band." });
    throw e;
  }
}));

app.post("/api/login", limiter, ah(async (req, res) => {
  const c = creds(req.body);
  const bad = () => res.status(401).json({ error: "Nom yoki parol noto’g’ri." });
  if (c.error) return bad();
  const user = await users.findOne({ username: c.u });
  const ok = await bcrypt.compare(c.p, user ? user.hash : DUMMY);
  if (!user || !ok) return bad();
  setLogin(res, user._id.toString(), user.username);
  res.json({ username: user.username });
}));

app.post("/api/logout", (req, res) => { res.clearCookie("token", cookieOpts); res.json({ ok: true }); });
app.get("/api/me", requireAuth, (req, res) => res.json({ username: req.user.username }));

app.get("/api/items", requireAuth, ah(async (req, res) => {
  const doc = await ledgers.findOne({ userId: req.user.id });
  res.json({ items: doc ? doc.items : [] });
}));

app.put("/api/items", requireAuth, ah(async (req, res) => {
  const list = req.body && req.body.items;
  if (!Array.isArray(list) || list.length > 5000) return res.status(400).json({ error: "Noto’g’ri ma’lumot." });
  const items = list.map(clean).filter(Boolean);
  await ledgers.replaceOne({ userId: req.user.id }, { userId: req.user.id, items, updatedAt: new Date() }, { upsert: true });
  res.json({ saved: items.length });
}));

app.use(express.static(path.join(__dirname, "public")));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: "Server xatosi." }); });

(async () => {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.DB_NAME || "qarzdaftari");
  users = db.collection("users");
  ledgers = db.collection("ledgers");
  await users.createIndex({ username: 1 }, { unique: true });
  await ledgers.createIndex({ userId: 1 }, { unique: true });
  app.listen(PORT, () => console.log("Server ishga tushdi, port " + PORT));
})().catch((e) => { console.error("Bazaga ulanib bo’lmadi:", e.message); process.exit(1); });
