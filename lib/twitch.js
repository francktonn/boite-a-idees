// Notifications dans le chat Twitch (optionnel : désactivé tant que les variables ne sont pas définies).
//
// Variables d'environnement :
//   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET  -> application créée sur dev.twitch.tv/console
//   TWITCH_BROADCASTER_LOGIN                -> pseudo de ta chaîne (ex. : ma_chaine)
//   TWITCH_SENDER_LOGIN                     -> pseudo du compte qui écrit (toi ou ton bot)
//   TWITCH_BROADCASTER_ID, TWITCH_SENDER_ID (optionnel) -> IDs numériques ; s'ils sont définis,
//                                              aucune recherche par pseudo n'est faite
//   TWITCH_MIN_INTERVAL_S  (optionnel)      -> délai min. entre deux messages « nouvelle idée » (défaut : 30)
//   TWITCH_NOTIFY_DRAW     (optionnel)      -> mettre 0 pour ne pas annoncer les tirages dans le chat

let token = null;
let tokenExp = 0;
let ids = null; // { broadcaster, sender } : retrouvés une fois à partir des pseudos, puis gardés en mémoire

const login = (s) => String(s || "").trim().replace(/^@/, "").toLowerCase();

function isConfigured() {
  const e = process.env;
  return !!(
    e.TWITCH_CLIENT_ID &&
    e.TWITCH_CLIENT_SECRET &&
    (e.TWITCH_BROADCASTER_ID || login(e.TWITCH_BROADCASTER_LOGIN)) &&
    (e.TWITCH_SENDER_ID || login(e.TWITCH_SENDER_LOGIN))
  );
}

let warned = false;
function warnIfMisconfigured() {
  if (warned) return;
  warned = true;
  const e = process.env;
  const missing = [];
  if (!e.TWITCH_CLIENT_ID) missing.push("TWITCH_CLIENT_ID");
  if (!e.TWITCH_CLIENT_SECRET) missing.push("TWITCH_CLIENT_SECRET");
  if (!e.TWITCH_BROADCASTER_ID && !login(e.TWITCH_BROADCASTER_LOGIN)) missing.push("TWITCH_BROADCASTER_LOGIN");
  if (!e.TWITCH_SENDER_ID && !login(e.TWITCH_SENDER_LOGIN)) missing.push("TWITCH_SENDER_LOGIN");
  console.warn("Notifications Twitch désactivées, variables manquantes : " + missing.join(", "));
}

function minIntervalMs() {
  const raw = process.env.TWITCH_MIN_INTERVAL_S;
  const s = raw === undefined || raw === "" ? NaN : Number(raw);
  return (Number.isFinite(s) && s >= 0 ? s : 30) * 1000;
}

// Jeton d'application (client credentials) : pas de refresh token à gérer.
async function getAppToken() {
  if (token && Date.now() < tokenExp - 60_000) return token;
  const r = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.TWITCH_CLIENT_ID,
      client_secret: process.env.TWITCH_CLIENT_SECRET,
      grant_type: "client_credentials",
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error("Jeton Twitch : " + r.status);
  const j = await r.json();
  token = j.access_token;
  tokenExp = Date.now() + j.expires_in * 1000;
  return token;
}

// Retrouve les IDs numériques à partir des pseudos (une seule fois par instance de la fonction).
async function getIds() {
  if (ids) return ids;
  const e = process.env;
  let broadcaster = e.TWITCH_BROADCASTER_ID || null;
  let sender = e.TWITCH_SENDER_ID || null;

  if (!broadcaster || !sender) {
    const bLogin = login(e.TWITCH_BROADCASTER_LOGIN);
    const sLogin = login(e.TWITCH_SENDER_LOGIN);
    const wanted = [...new Set([!broadcaster && bLogin, !sender && sLogin].filter(Boolean))];

    const params = new URLSearchParams();
    wanted.forEach((l) => params.append("login", l));
    const r = await fetch("https://api.twitch.tv/helix/users?" + params, {
      headers: { Authorization: "Bearer " + (await getAppToken()), "Client-Id": e.TWITCH_CLIENT_ID },
      signal: AbortSignal.timeout(4000),
    });
    if (r.status === 401) token = null;
    if (!r.ok) throw new Error("Recherche des comptes Twitch : " + r.status + " " + (await r.text()));
    const byLogin = Object.fromEntries(((await r.json()).data || []).map((u) => [u.login, u.id]));

    if (!broadcaster) broadcaster = byLogin[bLogin];
    if (!sender) sender = byLogin[sLogin];
    if (!broadcaster) throw new Error("Compte Twitch introuvable : " + bLogin);
    if (!sender) throw new Error("Compte Twitch introuvable : " + sLogin);
  }

  ids = { broadcaster, sender };
  return ids;
}

async function sendChat(message) {
  const { broadcaster, sender } = await getIds();
  const r = await fetch("https://api.twitch.tv/helix/chat/messages", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await getAppToken()),
      "Client-Id": process.env.TWITCH_CLIENT_ID,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ broadcaster_id: broadcaster, sender_id: sender, message }),
    signal: AbortSignal.timeout(4000),
  });
  if (r.status === 401) token = null; // jeton refusé : il sera redemandé au prochain appel
  if (!r.ok) throw new Error("Chat Twitch : " + r.status + " " + (await r.text()));
  const sent = (await r.json().catch(() => ({}))).data?.[0];
  if (sent && sent.is_sent === false) {
    const d = sent.drop_reason || {};
    throw new Error("Message refusé par Twitch : " + (d.code || "?") + " " + (d.message || ""));
  }
}

function plural(n) {
  return n + " idée" + (n > 1 ? "s" : "");
}

// Nouvelle idée : au plus un message par intervalle (anti-spam, atomique même avec des requêtes simultanées).
// Ne lève jamais d'erreur : une panne Twitch ne doit pas empêcher d'ajouter une idée.
async function notifyNewIdea(sql) {
  if (!isConfigured()) return warnIfMisconfigured();
  try {
    const now = Date.now();
    const slot = await sql`
      INSERT INTO meta (key, value)
      VALUES ('twitch_last', jsonb_build_object('ts', ${now}::bigint))
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
      WHERE (meta.value->>'ts')::bigint < ${now - minIntervalMs()}
      RETURNING 1`;
    if (!slot.length) return;
    const n = (await sql`SELECT count(*)::int AS n FROM ideas`)[0].n;
    await sendChat(`📥 Nouvelle idée dans la boîte ! (${plural(n)} au total)`);
  } catch (e) {
    console.error("Notification Twitch :", e);
  }
}

// Tirage au sort : annonce + nombre d'idées restantes (le texte de l'idée n'est jamais envoyé).
async function notifyDraw(sql) {
  if (process.env.TWITCH_NOTIFY_DRAW === "0") return;
  if (!isConfigured()) return warnIfMisconfigured();
  try {
    const n = (await sql`SELECT count(*)::int AS n FROM ideas`)[0].n;
    await sendChat(`🎉 Une idée vient d'être tirée au sort ! Il en reste ${plural(n)} dans la boîte.`);
  } catch (e) {
    console.error("Notification Twitch :", e);
  }
}

module.exports = { notifyNewIdea, notifyDraw };
