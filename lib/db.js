const { neon } = require("@neondatabase/serverless");

// Variable créée automatiquement par l'intégration Neon de Vercel.
let sql = null;
let ready = null;

// Renvoie le client SQL, après avoir créé les tables si elles n'existent pas encore.
async function db() {
  if (!sql) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL manquante");
    sql = neon(url);
  }
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS ideas (
        id     text PRIMARY KEY,
        uid    text   NOT NULL,
        body   text   NOT NULL,
        ts     bigint NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS meta (
        key   text PRIMARY KEY,
        value jsonb NOT NULL
      )`;
      // Idées anonymes : on supprime l'ancienne colonne « pseudo » si elle existe.
      // (Ces deux requêtes doivent rester APRÈS la création des tables, sinon l'initialisation
      // échoue sur une base neuve.)
      await sql`ALTER TABLE ideas DROP COLUMN IF EXISTS author`;
      await sql`UPDATE meta SET value = value - 'by' WHERE key = 'current'`;
      await sql`CREATE INDEX IF NOT EXISTS ideas_uid_idx ON ideas (uid)`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  await ready;
  return sql;
}

module.exports = { db };
