import {
  CONTENT_KEY,
  EMPTY_CONTENT,
  getSession,
  isSameOrigin,
  jsonResponse,
  sanitizeContent,
} from "../_lib/auth.js";

export async function onRequestGet({ env }) {
  if (!env.CAB_CMS) return jsonResponse(EMPTY_CONTENT, 200);
  try {
    const data = await env.CAB_CMS.get(CONTENT_KEY, "json");
    return jsonResponse(data || EMPTY_CONTENT, 200);
  } catch {
    return jsonResponse(EMPTY_CONTENT, 200);
  }
}

export async function onRequestPut({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Non authentifié." }, 401);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 262144) return jsonResponse({ error: "Contenu trop volumineux." }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "JSON invalide." }, 400);
  }

  const existing = (await env.CAB_CMS.get(CONTENT_KEY, "json")) || EMPTY_CONTENT;
  const sanitized = sanitizeContent(body);
  // Conserver les médias enregistrés via /api/media/[key] si non explicitement retirés
  if (!body.media && existing.media) sanitized.media = existing.media;
  sanitized.version = (Number(existing.version) || 0) + 1;

  await env.CAB_CMS.put(CONTENT_KEY, JSON.stringify(sanitized));
  return jsonResponse(sanitized, 200);
}

export async function onRequestDelete({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Non authentifié." }, 401);
  }

  await Promise.all([
    env.CAB_CMS.delete(CONTENT_KEY),
    env.CAB_CMS.delete("media:hero"),
    env.CAB_CMS.delete("media:promo"),
    env.CAB_CMS.delete("media:camions"),
    env.CAB_CMS.delete("media:pac"),
    env.CAB_CMS.delete("media:clim"),
    env.CAB_CMS.delete("media:pac_home"),
  ]);
  return jsonResponse({ ok: true, content: EMPTY_CONTENT }, 200);
}
