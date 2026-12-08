// GET /api/overlay -> idée tirée, pour l'overlay OBS (clé dédiée dans l'en-tête x-overlay-key).
const { db } = require("../lib/db");
const { isOverlay } = require("../lib/common");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Méthode non autorisée" });
  }
  if (!isOverlay(req)) return res.status(403).json({ error: "Clé d'overlay invalide" });

  try {
    const sql = await db();
    const cur = await sql`SELECT value FROM meta WHERE key = 'current'`;
    return res.status(200).json({ current: cur[0] ? { text: cur[0].value.text, ts: cur[0].value.ts } : null });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Base de données indisponible" });
  }
};
