// GET    /api/ideas        -> mes idées (toutes les idées + l'idée tirée pour le streamer)
// POST   /api/ideas        -> ajouter une idée  { text }  (+ message dans le chat Twitch si configuré)
// DELETE /api/ideas?id=... -> retirer une idée (la mienne, ou n'importe laquelle pour le streamer)
const crypto = require("crypto");
const { db } = require("../lib/db");
const { LIMIT_PER_VIEWER, MAX_TOTAL, getUid, isStreamer, overlayKey, clean } = require("../lib/common");
const { notifyNewIdea } = require("../lib/twitch");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const uid = getUid(req);
  if (!uid) return res.status(400).json({ error: "Identifiant manquant" });
  const streamer = isStreamer(req);

  try {
    const sql = await db();

    if (req.method === "GET") {
      const [rows, counts, cur] = await Promise.all([
        streamer
          ? sql`SELECT id, uid, body, ts FROM ideas ORDER BY ts DESC`
          : sql`SELECT id, uid, body, ts FROM ideas WHERE uid = ${uid} ORDER BY ts DESC`,
        sql`SELECT count(*)::int AS n FROM ideas`,
        streamer ? sql`SELECT value FROM meta WHERE key = 'current'` : [],
      ]);
      return res.status(200).json({
        ideas: rows.map((r) => ({ id: r.id, text: r.body, ts: Number(r.ts), mine: r.uid === uid })),
        total: counts[0].n,
        owner: streamer,
        overlayKey: streamer ? overlayKey() : null,
        current: cur[0] ? { text: cur[0].value.text, ts: cur[0].value.ts } : null,
      });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const text = clean(body.text, 500);
      if (text.length < 3) return res.status(400).json({ error: "Écris un peu plus !" });

      const c = (await sql`SELECT count(*)::int AS total, (count(*) FILTER (WHERE uid = ${uid}))::int AS mine FROM ideas`)[0];
      if (c.total >= MAX_TOTAL) return res.status(429).json({ error: "La boîte est pleine !" });
      if (!streamer && c.mine >= LIMIT_PER_VIEWER) {
        return res.status(429).json({ error: "Tu as déjà " + LIMIT_PER_VIEWER + " idées dans la boîte." });
      }
      await sql`INSERT INTO ideas (id, uid, body, ts)
                VALUES (${crypto.randomUUID()}, ${uid}, ${text}, ${Date.now()})`;

      // Message dans le chat Twitch (le « await » est nécessaire : la fonction Vercel
      // peut être gelée dès que la réponse est envoyée). Ne lève jamais d'erreur.
      await notifyNewIdea(sql);

      return res.status(201).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const id = String(req.query.id || "");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return res.status(400).json({ error: "Identifiant invalide" });
      const found = await sql`SELECT uid FROM ideas WHERE id = ${id}`;
      if (!found.length) return res.status(404).json({ error: "Idée introuvable" });
      if (!streamer && found[0].uid !== uid) return res.status(403).json({ error: "Interdit" });
      await sql`DELETE FROM ideas WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Méthode non autorisée" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Base de données indisponible" });
  }
};
