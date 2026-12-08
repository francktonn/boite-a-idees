// POST /api/draw -> tire une idée au hasard (streamer uniquement),
// la retire de la boîte et la publie comme « idée tirée » (en une seule requête atomique).
// Annonce ensuite le tirage dans le chat Twitch si configuré (sans révéler le texte).
const { db } = require("../lib/db");
const { isStreamer } = require("../lib/common");
const { notifyDraw } = require("../lib/twitch");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Méthode non autorisée" });
  }
  if (!isStreamer(req)) return res.status(403).json({ error: "Réservé au streamer" });

  try {
    const sql = await db();
    const rows = await sql`
      WITH picked AS (
        DELETE FROM ideas
        WHERE id = (SELECT id FROM ideas ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING body
      ), upd AS (
        INSERT INTO meta (key, value)
        SELECT 'current', jsonb_build_object('text', body, 'ts', ${Date.now()}::bigint)
        FROM picked
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        RETURNING value
      )
      SELECT value FROM upd`;
    if (!rows.length) return res.status(400).json({ error: "La boîte est vide !" });

    await notifyDraw(sql); // ne lève jamais d'erreur

    return res.status(200).json({ current: rows[0].value });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Base de données indisponible" });
  }
};
