import {
  ALLOWED_MEDIA_KEYS,
  CONTENT_KEY,
  EMPTY_CONTENT,
  getSession,
  isSameOrigin,
  jsonResponse,
} from "../../_lib/auth.js";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 2_500_000;

export async function onRequestGet({ params, env }) {
  const key = String(params.key || "");
  if (!ALLOWED_MEDIA_KEYS.has(key)) {
    return new Response("Not found", { status: 404 });
  }
  const { value, metadata } = await env.CAB_CMS.getWithMetadata(`media:${key}`, "arrayBuffer");
  if (!value) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(value, {
    status: 200,
    headers: {
      "Content-Type": metadata?.contentType || "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export async function onRequestPost({ params, request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Non authentifié." }, 401);
  }

  const key = String(params.key || "");
  if (!ALLOWED_MEDIA_KEYS.has(key)) {
    return jsonResponse({ error: "Emplacement photo invalide." }, 400);
  }

  const contentType = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(contentType)) {
    return jsonResponse({ error: "Format non supporté (JPEG, PNG ou WebP uniquement)." }, 415);
  }

  const lenHeader = Number(request.headers.get("Content-Length") || 0);
  if (lenHeader > MAX_BYTES) {
    return jsonResponse({ error: "Image trop lourde (max 2,5 Mo)." }, 413);
  }

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
    return jsonResponse({ error: "Image invalide ou trop lourde (max 2,5 Mo)." }, 413);
  }

  await env.CAB_CMS.put(`media:${key}`, bytes, {
    metadata: { contentType, updatedAt: new Date().toISOString() },
  });

  const existing = (await env.CAB_CMS.get(CONTENT_KEY, "json")) || { ...EMPTY_CONTENT, media: {} };
  const url = `/api/media/${key}?v=${Date.now()}`;
  const updated = {
    ...existing,
    version: (Number(existing.version) || 0) + 1,
    updatedAt: new Date().toISOString(),
    media: { ...(existing.media || {}), [key]: url },
  };
  await env.CAB_CMS.put(CONTENT_KEY, JSON.stringify(updated));

  return jsonResponse({ ok: true, key, url, content: updated }, 200);
}

export async function onRequestDelete({ params, request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Non authentifié." }, 401);
  }

  const key = String(params.key || "");
  if (!ALLOWED_MEDIA_KEYS.has(key)) {
    return jsonResponse({ error: "Emplacement photo invalide." }, 400);
  }

  await env.CAB_CMS.delete(`media:${key}`);
  const existing = (await env.CAB_CMS.get(CONTENT_KEY, "json")) || { ...EMPTY_CONTENT, media: {} };
  const media = { ...(existing.media || {}) };
  delete media[key];
  const updated = {
    ...existing,
    version: (Number(existing.version) || 0) + 1,
    updatedAt: new Date().toISOString(),
    media,
  };
  await env.CAB_CMS.put(CONTENT_KEY, JSON.stringify(updated));

  return jsonResponse({ ok: true, key, content: updated }, 200);
}
