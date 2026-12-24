// Helpers d'authentification et de sécurité (Web Crypto API, sans dépendance)

export const SESSION_COOKIE = "cab_session";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 jours
export const CONTENT_KEY = "cms:content";
export const REVIEWS_KEY = "cms:reviews";
export const AUTH_KEY = "auth:override";
const PBKDF2_ITERATIONS = 100000;

const enc = new TextEncoder();

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function sha256Bytes(value) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(String(value)));
  return new Uint8Array(buf);
}

// Comparaison à temps constant sur condensats SHA-256 de taille fixe
export async function constantTimeEquals(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const [ha, hb] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return {
    salt: bytesToBase64Url(salt),
    hash: bytesToBase64Url(new Uint8Array(bits)),
    iterations: PBKDF2_ITERATIONS,
  };
}

export async function verifyPasswordHash(password, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  const salt = base64UrlToBytes(stored.salt);
  const expected = base64UrlToBytes(stored.hash);
  const iterations = Number(stored.iterations) || PBKDF2_ITERATIONS;
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  const actual = new Uint8Array(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

export async function verifyCredentials(env, username, password) {
  const cleanUser = String(username || "").trim();
  const cleanPass = String(password || "");
  if (!cleanUser || !cleanPass) return false;

  const override = await env.CAB_CMS.get(AUTH_KEY, "json");
  if (override && override.passwordHash) {
    const expectedUser = override.username || env.ADMIN_USERNAME || "";
    const userOk = await constantTimeEquals(cleanUser, expectedUser);
    const passOk = await verifyPasswordHash(cleanPass, override.passwordHash);
    return userOk && passOk;
  }

  if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) return false;
  const [userOk, passOk] = await Promise.all([
    constantTimeEquals(cleanUser, env.ADMIN_USERNAME),
    constantTimeEquals(cleanPass, env.ADMIN_PASSWORD),
  ]);
  return userOk && passOk;
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(env, username) {
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET manquant");
  const payload = {
    u: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const payloadB64 = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(env.SESSION_SECRET);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return `${payloadB64}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export function buildSessionCookie(token, maxAge = SESSION_TTL_SEC) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function parseCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return part.slice(idx + 1).trim();
  }
  return null;
}

export async function getSession(request, env) {
  if (!env.SESSION_SECRET) return null;
  const token = parseCookie(request.headers.get("Cookie"), SESSION_COOKIE);
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  try {
    const key = await importHmacKey(env.SESSION_SECRET);
    const sigBytes = base64UrlToBytes(sigB64);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes, enc.encode(payloadB64));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64)));
    if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { username: String(payload.u || "") };
  } catch {
    return null;
  }
}

export async function checkRateLimit(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `rl:login:${ip}`;
  const current = Number(await env.CAB_CMS.get(key)) || 0;
  return { key, count: current, blocked: current >= 8 };
}

export async function recordFailedAttempt(env, key, count) {
  await env.CAB_CMS.put(key, String(count + 1), { expirationTtl: 900 });
}

export async function clearFailedAttempts(env, key) {
  await env.CAB_CMS.delete(key);
}

export function isSameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    const reqUrl = new URL(request.url);
    return new URL(origin).origin === reqUrl.origin;
  } catch {
    return false;
  }
}

export const EMPTY_CONTENT = {
  version: 0,
  updatedAt: null,
  texts: {},
  styles: {},
  flags: { showOffer: true },
  media: {},
};

const ALLOWED_FONTS = new Set(["", "inter", "fraunces", "jakarta", "georgia"]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const KEY_RE = /^[a-z0-9._-]{1,64}$/;

export function sanitizeContent(input) {
  const out = {
    version: 1,
    updatedAt: new Date().toISOString(),
    texts: {},
    styles: {},
    flags: { showOffer: true },
    media: {},
  };

  if (input && typeof input.flags === "object" && input.flags !== null) {
    out.flags.showOffer = input.flags.showOffer !== false;
  }

  if (input && typeof input.texts === "object" && input.texts !== null) {
    for (const [k, v] of Object.entries(input.texts)) {
      if (!KEY_RE.test(k) || typeof v !== "string") continue;
      if (v.length > 2000) continue;
      out.texts[k] = v.replace(/\r\n/g, "\n");
    }
  }

  if (input && typeof input.styles === "object" && input.styles !== null) {
    for (const [k, s] of Object.entries(input.styles)) {
      if (!KEY_RE.test(k) || typeof s !== "object" || s === null) continue;
      const clean = {};
      if (typeof s.font === "string" && ALLOWED_FONTS.has(s.font) && s.font) clean.font = s.font;
      if (typeof s.size === "number" && Number.isFinite(s.size) && s.size >= 0.75 && s.size <= 1.6) {
        clean.size = Math.round(s.size * 100) / 100;
      }
      if (s.bold === true || s.bold === false) clean.bold = s.bold;
      if (s.italic === true || s.italic === false) clean.italic = s.italic;
      if (typeof s.color === "string" && HEX_COLOR_RE.test(s.color)) clean.color = s.color.toLowerCase();
      if (Object.keys(clean).length > 0) out.styles[k] = clean;
    }
  }

  if (input && typeof input.media === "object" && input.media !== null) {
    for (const [k, v] of Object.entries(input.media)) {
      if (!ALLOWED_MEDIA_KEYS.has(k) || typeof v !== "string") continue;
      if (v.startsWith(`/api/media/${k}`)) out.media[k] = v.slice(0, 120);
    }
  }

  return out;
}

export const ALLOWED_MEDIA_KEYS = new Set(["hero", "promo", "camions", "pac", "clim", "pac_home"]);
