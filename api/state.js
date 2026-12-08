// État public (idée tirée + nombre d'idées). Mis en cache 5 s côté Vercel
// pour que beaucoup de viewers ne multiplient pas les requêtes vers la base.
const { db } = require("../lib/db");

module.exports = async (req, res) => {
  try {
    const sql = await db();
    const [counts, cur] = await Promise.all([
      sql`SELECT count(*)::int AS n FROM ideas`,
      sql`SELECT value FROM meta WHERE key = 'current'`,
    ]);
    res.setHeader("Cache-Control", "public, s-maxage=5, stale-while-revalidate=10");
    res.status(200).json({ total: counts[0].n, current: cur[0] ? { text: cur[0].value.text, ts: cur[0].value.ts } : null });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Base de données indisponible" });
  }
};
