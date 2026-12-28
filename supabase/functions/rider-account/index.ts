import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const url = Deno.env.get("SUPABASE_URL")!;
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
const allowedOrigins = new Set(["https://apex-moto-garage.onrender.com"]);
const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const send = (body: unknown, status: number, origin: string | null) => {
  const h = new Headers({ ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" });
  if (origin && allowedOrigins.has(origin)) h.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers: h });
};
const idPattern = /^APX-[A-Z2-7]{8}$/;
const codePattern = /^[A-Z2-7]{26}$/;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return send({}, 204, origin);
  if (req.method !== "POST") return send({ error: "Method not allowed" }, 405, origin);
  if (!origin || !allowedOrigins.has(origin)) return send({ error: "Origin not allowed" }, 403, origin);
  try {
    const body = await req.json();
    const riderId = String(body?.riderId || "").toUpperCase();
    const recoveryCode = String(body?.recoveryCode || "").toUpperCase();
    if (body?.action !== "create" || !idPattern.test(riderId) || !codePattern.test(recoveryCode)) {
      return send({ error: "Invalid Rider ID request" }, 400, origin);
    }
    const displayName = String(body?.displayName || "Rider").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 18) || "Rider";
    const email = `rider-${riderId.slice(4).toLowerCase()}@riders.apexmoto.invalid`;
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