import { getSession, jsonResponse } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const session = await getSession(request, env);
  if (!session) return jsonResponse({ authenticated: false }, 200);
  return jsonResponse({ authenticated: true, username: session.username }, 200);
}
