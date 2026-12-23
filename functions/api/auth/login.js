import {
  buildSessionCookie,
  checkRateLimit,
  clearFailedAttempts,
  createSessionToken,
  isSameOrigin,
  jsonResponse,
  recordFailedAttempt,
  verifyCredentials,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  if (!env.CAB_CMS || !env.SESSION_SECRET) {
    return jsonResponse({ error: "Configuration serveur incomplète." }, 500);
  }

  const rl = await checkRateLimit(request, env);
  if (rl.blocked) {
    return jsonResponse({ error: "Trop de tentatives. Merci de patienter 15 minutes." }, 429);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return jsonResponse({ error: "Requête trop volumineuse." }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Format de requête invalide." }, 400);
  }

  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");

  const ok = await verifyCredentials(env, username, password);
  if (!ok) {
    await recordFailedAttempt(env, rl.key, rl.count);
    return jsonResponse({ error: "Identifiant ou mot de passe incorrect." }, 401);
  }

  await clearFailedAttempts(env, rl.key);
  const token = await createSessionToken(env, username);
  return jsonResponse(
    { ok: true, username },
    200,
    { "Set-Cookie": buildSessionCookie(token) }
  );
}
