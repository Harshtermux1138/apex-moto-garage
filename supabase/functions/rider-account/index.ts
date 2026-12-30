import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const url = Deno.env.get("SUPABASE_URL")!;
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
const configuredOrigins = (Deno.env.get("ALLOWED_ORIGINS") || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = new Set(
  configuredOrigins.length
    ? configuredOrigins
    : [
        "https://apex-moto-garage.onrender.com",
        "http://localhost:8000",
        "http://127.0.0.1:8000"
      ]
);
function isAllowedOrigin(origin: string | null) {
  if (!origin) return false;
  if (allowedOrigins.has(origin)) return true;
  if (configuredOrigins.length) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:")
      && (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
  } catch {
    return false;
  }
}
const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const send = (body: unknown, status: number, origin: string | null) => {
  const h = new Headers({ ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" });
  if (origin && isAllowedOrigin(origin)) h.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers: h });
};
const idPattern = /^APX-[A-Z2-7]{8}$/;
const codePattern = /^[A-Z2-7]{26}$/;
const requestWindows = new Map<string, { count: number; resetAt: number }>();

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const now = Date.now();
  for (const [key, window] of requestWindows) {
    if (window.resetAt <= now) requestWindows.delete(key);
  }
  if (req.method === "OPTIONS") return send({}, 200, origin);
  if (req.method !== "POST") return send({ error: "Method not allowed" }, 405, origin);
  if (!isAllowedOrigin(origin)) return send({ error: "Origin not allowed" }, 403, origin);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const window = requestWindows.get(ip);
  if (window && window.resetAt > now && window.count >= 5) return send({ error: "Too many Rider ID requests. Wait a minute and retry." }, 429, origin);
  if (!window || window.resetAt <= now) requestWindows.set(ip, { count: 1, resetAt: now + 60_000 });
  else window.count++;
  try {
    const body = await req.json();
    if (body?.action === "delete") {
      // A rider may delete only the account they are signed in to. Their cloud
      // save is removed with it (garage_saves cascades from auth.users).
      const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) return send({ error: "Sign in first to delete this Rider." }, 401, origin);
      const publicClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: authData, error: authError } = await publicClient.auth.getUser(token);
      if (authError || !authData.user) return send({ error: "The signed-in Rider could not be verified." }, 401, origin);
      const { error } = await admin.auth.admin.deleteUser(authData.user.id);
      if (error) return send({ error: "Could not delete this Rider." }, 400, origin);
      return send({ ok: true, deleted: true }, 200, origin);
    }
    const riderId = String(body?.riderId || "").toUpperCase();
    const recoveryCode = String(body?.recoveryCode || "").toUpperCase();
    if (!["create", "link", "rotate"].includes(body?.action) || !idPattern.test(riderId) || !codePattern.test(recoveryCode)) {
      return send({ error: "Invalid Rider ID request" }, 400, origin);
    }
    const displayName = String(body?.displayName || "Rider").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 18) || "Rider";
    const email = `rider-${riderId.slice(4).toLowerCase()}@riders.apexmoto.invalid`;
    if (body.action === "rotate") {
      const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) return send({ error: "Sign in first to refresh this Rider's recovery code." }, 401, origin);
      const publicClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: authData, error: authError } = await publicClient.auth.getUser(token);
      if (authError || !authData.user || authData.user.user_metadata?.rider_id !== riderId) {
        return send({ error: "The signed-in Rider could not be verified." }, 401, origin);
      }
      const { data, error } = await admin.auth.admin.updateUserById(authData.user.id, {
        password: recoveryCode,
        user_metadata: { ...authData.user.user_metadata, rider_id: riderId, display_name: displayName }
      });
      if (error) return send({ error: "Could not refresh this Rider's recovery code." }, 400, origin);
      return send({ ok: true, riderId, userId: data.user.id }, 200, origin);
    }
    if (body.action === "link") {
      const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) return send({ error: "Sign in first to secure this Rider ID." }, 401, origin);
      const publicClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: authData, error: authError } = await publicClient.auth.getUser(token);
      if (authError || !authData.user) return send({ error: "Current player session could not be verified." }, 401, origin);
      const { data, error } = await admin.auth.admin.updateUserById(authData.user.id, {
        email,
        password: recoveryCode,
        email_confirm: true,
        user_metadata: { ...authData.user.user_metadata, rider_id: riderId, display_name: displayName }
      });
      if (error) return send({ error: "Could not link the current player to a Rider ID." }, 400, origin);
      return send({ ok: true, riderId, userId: data.user.id }, 200, origin);
    }
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: recoveryCode,
      email_confirm: true,
      user_metadata: { rider_id: riderId, display_name: displayName }
    });
    if (error) {
      const conflict = /already|registered|exists/i.test(error.message);
      return send({ error: conflict ? "Rider ID already exists. Generate another." : "Could not create Rider ID." }, conflict ? 409 : 400, origin);
    }
    return send({ ok: true, riderId, userId: data.user.id }, 201, origin);
  } catch {
    return send({ error: "Unable to create Rider ID." }, 400, origin);
  }
});