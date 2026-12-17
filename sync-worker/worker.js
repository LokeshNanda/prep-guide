// Cloudflare Worker that stores prep-guide progress, notes and log photos in a D1 database,
// so several devices can share them. Setup steps are in the README ("Syncing across devices").
//
// It needs two things, both set in Cloudflare and never in this repo:
//   DB          a D1 database binding
//   SYNC_TOKEN  a secret; the same value is entered on the prep-guide home page on each device
//
// Progress: the page POSTs {entries, stores}. entries are the changes it has not sent yet,
// one per field ({s: store, f: field, v: JSON text or null for deleted, t: changed at}).
// The Worker keeps whichever change is newest for each field and answers with every row of
// the stores that were asked for.
//
// Photos: the page POSTs {photo: {op: "put" | "get" | "del", s: store, id, v: data URL}}.
// Photos are write-once, so there is nothing to merge.
//
// Both tables are created on first use.

const CORS = {
  "Access-Control-Allow-Origin": "*", // the token is the gate, not the origin
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};
const MAX_BODY = 2_500_000, MAX_ENTRIES = 5000, MAX_KEY = 512, MAX_VALUE = 200_000;
const MAX_PHOTO = 1_900_000; // a D1 row holds at most 2 MB
const MAX_STORES = 50;
const CLOCK_SLACK = 5 * 60 * 1000;

let tablesReady = false;

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function tokenMatches(given, expected) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all(
    [given, expected].map(s => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

const isKey = s => typeof s === "string" && s.length > 0 && s.length <= MAX_KEY;

function clean(entries, now) {
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) return null;
  const out = [];
  for (const e of entries) {
    if (!e || !isKey(e.s) || !isKey(e.f)) return null;
    if (e.v !== null && (typeof e.v !== "string" || e.v.length > MAX_VALUE)) return null;
    if (!Number.isFinite(e.t) || e.t < 1) return null;
    // A device whose clock runs far ahead must not win every future conflict.
    out.push({ s: e.s, f: e.f, v: e.v, t: Math.min(Math.floor(e.t), now + CLOCK_SLACK) });
  }
  return out;
}

async function photo(db, p, now) {
  if (!p || !isKey(p.s) || !isKey(p.id)) return reply({ error: "Malformed photo request." }, 400);
  if (p.op === "get") {
    const row = await db.prepare("SELECT data FROM photos WHERE store = ?1 AND id = ?2").bind(p.s, p.id).first();
    return reply({ v: row ? row.data : null });
  }
  if (p.op === "del") {
    await db.prepare("DELETE FROM photos WHERE store = ?1 AND id = ?2").bind(p.s, p.id).run();
    return reply({ ok: 1 });
  }
  if (p.op === "put") {
    if (typeof p.v !== "string" || !p.v.startsWith("data:image/")) return reply({ error: "Malformed photo." }, 400);
    if (p.v.length > MAX_PHOTO) return reply({ error: "Photo too large." }, 413);
    await db.prepare("INSERT OR REPLACE INTO photos (store, id, data, t) VALUES (?1, ?2, ?3, ?4)")
      .bind(p.s, p.id, p.v, now).run();
    return reply({ ok: 1 });
  }
  return reply({ error: "Unknown photo operation." }, 400);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST") {
      return new Response("Prep guide sync is running. Enter this address on the prep-guide home page.\n", { headers: CORS });
    }
    if (!env.DB || !env.SYNC_TOKEN) {
      return reply({ error: "Worker is missing the DB binding or the SYNC_TOKEN secret." }, 500);
    }
    const given = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!(await tokenMatches(given, env.SYNC_TOKEN))) return reply({ error: "Wrong token." }, 401);

    const text = await request.text();
    if (text.length > MAX_BODY) return reply({ error: "Request too large." }, 413);
    let body;
    try { body = JSON.parse(text); } catch (e) { return reply({ error: "Body is not JSON." }, 400); }
    if (!body || typeof body !== "object") return reply({ error: "Body is not an object." }, 400);
    const now = Date.now();

    if (!tablesReady) {
      await env.DB.batch([
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS entries (" +
          "store TEXT NOT NULL, field TEXT NOT NULL, value TEXT, t INTEGER NOT NULL, " +
          "PRIMARY KEY (store, field))"),
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS photos (" +
          "store TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, " +
          "PRIMARY KEY (store, id))"),
      ]);
      tablesReady = true;
    }

    if (body.photo !== undefined) return photo(env.DB, body.photo, now);

    const entries = clean(body.entries === undefined ? [] : body.entries, now);
    if (!entries) return reply({ error: "Malformed entries." }, 400);
    const stores = body.stores;
    if (stores !== undefined && (!Array.isArray(stores) || stores.length > MAX_STORES || !stores.every(isKey))) {
      return reply({ error: "Malformed stores." }, 400);
    }

    // Newest change wins, field by field. A null value records a deletion.
    const upsert = env.DB.prepare(
      "INSERT INTO entries (store, field, value, t) VALUES (?1, ?2, ?3, ?4) " +
      "ON CONFLICT (store, field) DO UPDATE SET value = excluded.value, t = excluded.t " +
      "WHERE excluded.t > entries.t");
    for (let i = 0; i < entries.length; i += 50) {
      await env.DB.batch(entries.slice(i, i + 50).map(e => upsert.bind(e.s, e.f, e.v, e.t)));
    }

    const select = "SELECT store AS s, field AS f, value AS v, t FROM entries";
    let all;
    if (!stores) all = await env.DB.prepare(select).all();
    else if (!stores.length) all = { results: [] };
    else {
      all = await env.DB.prepare(select + " WHERE store IN (" + stores.map((_, i) => "?" + (i + 1)).join(", ") + ")")
        .bind(...stores).all();
    }
    return reply({ entries: all.results, now });
  },
};
