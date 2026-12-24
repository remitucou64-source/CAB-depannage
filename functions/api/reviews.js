import { REVIEWS_KEY, getSession, isSameOrigin, jsonResponse } from "../_lib/auth.js";

function cleanText(val, maxLen) {
  return String(val || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLen);
}

async function loadReviews(env) {
  if (!env.CAB_CMS) return [];
  const data = await env.CAB_CMS.get(REVIEWS_KEY, "json");
  return Array.isArray(data) ? data : [];
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const wantsAll = url.searchParams.get("all") === "1";
  const all = await loadReviews(env);

  if (wantsAll) {
    const session = await getSession(request, env);
    if (!session) return jsonResponse({ error: "Non authentifié." }, 401);
    return jsonResponse({ reviews: all }, 200);
  }

  const approved = all.filter((r) => r.status === "approved");
  const avg = approved.length
    ? Math.round((approved.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / approved.length) * 10) / 10
    : null;

  return jsonResponse({
    reviews: approved,
    count: approved.length,
    average: avg,
  });
}

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  if (!env.CAB_CMS) {
    return jsonResponse({ error: "Stockage KV indisponible." }, 500);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return jsonResponse({ error: "Requête trop volumineuse." }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Format invalide." }, 400);
  }

  // Champ anti-spam (honeypot)
  if (body && body.website) {
    return jsonResponse({ ok: true, pending: true }, 200);
  }

  const session = await getSession(request, env);
  const isAdmin = Boolean(session);

  if (!isAdmin) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const rlKey = `rl:review:${ip}`;
    const count = Number(await env.CAB_CMS.get(rlKey)) || 0;
    if (count >= 3) {
      return jsonResponse({ error: "Merci, plusieurs avis ont déjà été envoyés récemment." }, 429);
    }
    await env.CAB_CMS.put(rlKey, String(count + 1), { expirationTtl: 3600 });
  }

  const author = cleanText(body?.author, 80);
  const city = cleanText(body?.city, 60);
  const service = cleanText(body?.service, 60);
  const comment = cleanText(body?.comment, 800);
  const rating = Math.max(1, Math.min(5, Math.round(Number(body?.rating) || 0)));

  if (!author || author.length < 2) {
    return jsonResponse({ error: "Merci d'indiquer votre prénom ou nom." }, 400);
  }
  if (rating < 1 || rating > 5) {
    return jsonResponse({ error: "Merci de choisir une note entre 1 et 5 étoiles." }, 400);
  }
  if (!comment || comment.length < 10) {
    return jsonResponse({ error: "Votre avis doit contenir au moins 10 caractères." }, 400);
  }

  const review = {
    id: crypto.randomUUID(),
    author,
    city,
    service,
    rating,
    comment,
    source: isAdmin ? cleanText(body?.source || "Google", 30) : "Site",
    status: isAdmin && body?.approved !== false ? "approved" : "pending",
    createdAt: new Date().toISOString(),
  };

  const all = await loadReviews(env);
  all.unshift(review);
  await env.CAB_CMS.put(REVIEWS_KEY, JSON.stringify(all.slice(0, 200)));

  return jsonResponse({ ok: true, review }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) return jsonResponse({ error: "Non authentifié." }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Format invalide." }, 400);
  }

  const id = String(body?.id || "");
  const status = body?.status === "approved" ? "approved" : "pending";
  const all = await loadReviews(env);
  const idx = all.findIndex((r) => r.id === id);
  if (idx === -1) return jsonResponse({ error: "Avis introuvable." }, 404);

  all[idx].status = status;
  await env.CAB_CMS.put(REVIEWS_KEY, JSON.stringify(all));
  return jsonResponse({ ok: true, review: all[idx] }, 200);
}

export async function onRequestDelete({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  const session = await getSession(request, env);
  if (!session) return jsonResponse({ error: "Non authentifié." }, 401);

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const all = await loadReviews(env);
  const filtered = all.filter((r) => r.id !== id);
  if (filtered.length === all.length) {
    return jsonResponse({ error: "Avis introuvable." }, 404);
  }
  await env.CAB_CMS.put(REVIEWS_KEY, JSON.stringify(filtered));
  return jsonResponse({ ok: true }, 200);
}
