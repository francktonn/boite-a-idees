const crypto = require("crypto");

const LIMIT_PER_VIEWER = 3;
const MAX_TOTAL = 1000;

function getUid(req) {
  const uid = req.headers["x-uid"];
  return typeof uid === "string" && /^[A-Za-z0-9-]{16,64}$/.test(uid) ? uid : null;
}

// Le streamer s'identifie avec le mot de passe défini dans STREAMER_PASSWORD.
function isStreamer(req) {
  const pw = process.env.STREAMER_PASSWORD;
  const key = req.headers["x-streamer-key"];
  if (!pw || typeof key !== "string" || !key) return false;
  const a = crypto.createHash("sha256").update(key).digest();
  const b = crypto.createHash("sha256").update(pw).digest();
  return crypto.timingSafeEqual(a, b);
}

// Clé de l'overlay OBS : dérivée du mot de passe, elle ne permet que de lire l'idée tirée.
function overlayKey() {
  const pw = process.env.STREAMER_PASSWORD;
  return pw ? crypto.createHmac("sha256", pw).update("overlay").digest("hex") : null;
}

function isOverlay(req) {
  const expected = overlayKey();
  const key = req.headers["x-overlay-key"];
  if (!expected || typeof key !== "string" || key.length !== expected.length) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function clean(s, max) {
  return String(s == null ? "" : s)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

module.exports = { LIMIT_PER_VIEWER, MAX_TOTAL, getUid, isStreamer, overlayKey, isOverlay, clean };
