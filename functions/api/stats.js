import { REVIEWS_KEY, getSession, jsonResponse } from "../_lib/auth.js";

function parisDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { y: Number(map.year), m: Number(map.month), d: Number(map.day) };
}

function toKey(y, m, d) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export async function onRequestGet({ request, env }) {
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Non authentifié." }, 401);
  }
  if (!env.CAB_CMS) {
    return jsonResponse({ error: "Stockage KV indisponible." }, 500);
  }

  const list = await env.CAB_CMS.list({ prefix: "stats:" });
  const counts = {};
  await Promise.all(
    (list.keys || []).map(async (k) => {
      const dateStr = k.name.slice("stats:".length);
      counts[dateStr] = Number(await env.CAB_CMS.get(k.name)) || 0;
    })
  );

  const { y, m, d } = parisDateParts(new Date());
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const todayKey = toKey(y, m, d);
  const today = counts[todayKey] || 0;

  // Semaine calendaire en cours (lundi -> dimanche)
  const dayOfWeek = (todayUtc.getUTCDay() + 6) % 7; // 0 = lundi
  let thisWeek = 0;
  for (let i = 0; i <= dayOfWeek; i++) {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - i);
    thisWeek += counts[toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())] || 0;
  }

  // 7 derniers jours (pour le mini-graphique)
  const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" });
  const last7Days = [];
  let last7Total = 0;
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - i);
    const dk = toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    const count = counts[dk] || 0;
    last7Total += count;
    last7Days.push({
      date: dk,
      label: dayFmt.format(dt).replace(".", ""),
      count,
    });
  }

  // Mois en cours + 6 derniers mois
  const monthPrefix = `${y}-${String(m).padStart(2, "0")}`;
  let thisMonth = 0;
  let total = 0;
  const monthTotals = {};
  for (const [dk, val] of Object.entries(counts)) {
    total += val;
    const mk = dk.slice(0, 7);
    monthTotals[mk] = (monthTotals[mk] || 0) + val;
    if (mk === monthPrefix) thisMonth += val;
  }

  const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });
  const last6Months = [];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    const mk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    last6Months.push({
      month: mk,
      label: monthFmt.format(dt).replace(".", ""),
      count: monthTotals[mk] || 0,
    });
  }

  const reviews = (await env.CAB_CMS.get(REVIEWS_KEY, "json")) || [];
  const pendingReviews = reviews.filter((r) => r.status === "pending").length;
  const approvedReviews = reviews.filter((r) => r.status === "approved").length;

  return jsonResponse({
    today,
    thisWeek,
    last7Total,
    thisMonth,
    total,
    last7Days,
    last6Months,
    pendingReviews,
    approvedReviews,
  });
}
