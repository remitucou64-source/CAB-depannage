import { isSameOrigin, jsonResponse } from "../_lib/auth.js";

const BOT_RE = /bot|crawl|spider|slurp|lighthouse|headless|pingdom|uptime/i;

function getParisDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false }, 403);
  }
  if (!env.CAB_CMS) {
    return jsonResponse({ ok: false }, 200);
  }

  const ua = request.headers.get("User-Agent") || "";
  if (BOT_RE.test(ua)) {
    return jsonResponse({ ok: true, skipped: true }, 200);
  }

  // Compteur quotidien anonyme : aucune IP, aucun cookie, aucune donnée personnelle
  const dayKey = `stats:${getParisDateKey()}`;
  const current = Number(await env.CAB_CMS.get(dayKey)) || 0;
  await env.CAB_CMS.put(dayKey, String(current + 1), {
    expirationTtl: 60 * 60 * 24 * 400, // 400 jours
  });

  return jsonResponse({ ok: true }, 200);
}
