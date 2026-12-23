import {
  AUTH_KEY,
  buildSessionCookie,
  createSessionToken,
  getSession,
  hashPassword,
  isSameOrigin,
  jsonResponse,
  verifyCredentials,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Session expirée. Veuillez vous reconnecter." }, 401);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return jsonResponse({ error: "Requête trop volumineuse." }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Format invalide." }, 400);
  }

  const currentPassword = String(body?.currentPassword || "");
  const newPassword = String(body?.newPassword || "");
  const newUsername = String(body?.newUsername || session.username).trim();

  if (newUsername.length < 3 || newUsername.length > 64) {
    return jsonResponse({ error: "L'identifiant doit contenir entre 3 et 64 caractères." }, 400);
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return jsonResponse({ error: "Le nouveau mot de passe doit contenir au moins 8 caractères." }, 400);
  }

  const valid = await verifyCredentials(env, session.username, currentPassword);
  if (!valid) {
    return jsonResponse({ error: "Le mot de passe actuel est incorrect." }, 401);
  }

  const passwordHash = await hashPassword(newPassword);
  await env.CAB_CMS.put(
    AUTH_KEY,
    JSON.stringify({ username: newUsername, passwordHash, updatedAt: new Date().toISOString() })
  );

  const token = await createSessionToken(env, newUsername);
  return jsonResponse(
    { ok: true, username: newUsername },
    200,
    { "Set-Cookie": buildSessionCookie(token) }
  );
}
