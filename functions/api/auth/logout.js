import { clearSessionCookie, isSameOrigin, jsonResponse } from "../../_lib/auth.js";

export async function onRequestPost({ request }) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Origine non autorisée." }, 403);
  }
  return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
