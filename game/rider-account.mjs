import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function randomBase32(byteCount) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
  let bits = 0, value = 0, output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { output += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}
const emailFor = (riderId) => `rider-${riderId.slice(4).toLowerCase()}@riders.apexmoto.invalid`;
const DEVICE_IDENTITY_KEY = "apex_rider_identity";
function readDeviceIdentity() {
  try {
    const value = JSON.parse(localStorage.getItem(DEVICE_IDENTITY_KEY) || "null");
    if (validId(value?.riderId) && validCode(value?.recoveryCode)) return value;
  } catch {}
  return null;
}
function storeDeviceIdentity(riderId, recoveryCode) {
  try {
    localStorage.setItem(DEVICE_IDENTITY_KEY, JSON.stringify({
      riderId: String(riderId).toUpperCase(),
      recoveryCode: String(recoveryCode).toUpperCase(),
      savedAt: Date.now()
    }));
  } catch (error) {
    console.warn("Could not store Rider recovery details on this device:", error?.message);
  }
}
const validId = (value) => /^APX-[A-Z2-7]{8}$/.test(String(value || "").toUpperCase());
const validCode = (value) => /^[A-Z2-7]{26}$/.test(String(value || "").toUpperCase());

export async function createRiderAccount({ url, publishableKey }) {
  if (!url || !publishableKey) throw new Error("Rider identity service is not configured");
  const supabase = createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let newRecoveryCode = null;
  let authState = (await supabase.auth.getSession()).data.session || null;
  let user = authState?.user || null;
  const deviceIdentity = readDeviceIdentity();

  // Supabase persists the signed-in session. The device copy is a recovery fallback
  // for browser storage resets and lets this phone reopen the same Rider automatically.
  if (!user && deviceIdentity) {
    const restored = await supabase.auth.signInWithPassword({
      email: emailFor(deviceIdentity.riderId),
      password: deviceIdentity.recoveryCode
    });
    if (!restored.error && restored.data.session) user = restored.data.user;
  }

  if (user && validId(user.user_metadata?.rider_id) && deviceIdentity?.riderId !== user.user_metadata.rider_id) {
    // Older Rider accounts may have been created before on-device recovery was added.
    // Rotate the recovery credential while the existing authenticated session is valid,
    // then save it locally so this device can reopen the same Rider automatically.
    const riderId = user.user_metadata.rider_id;
    const recoveryCode = randomBase32(16);
    const { error } = await supabase.functions.invoke("rider-account", {
      body: { action: "rotate", riderId, recoveryCode, displayName: user.user_metadata?.display_name || `RIDER-${riderId.slice(4)}` }
    });
    if (error) throw new Error(`Could not save a new recovery code for this Rider: ${error.message || "identity service request failed"}`);
    const refreshed = await supabase.auth.signInWithPassword({ email: emailFor(riderId), password: recoveryCode });
    if (refreshed.error || !refreshed.data.session) throw new Error("Recovery code was updated but this Rider could not be reopened. Reload to retry.");
    user = refreshed.data.user;
    newRecoveryCode = recoveryCode;
    storeDeviceIdentity(riderId, recoveryCode);
  }

  if (user && !validId(user.user_metadata?.rider_id)) {
    const riderId = `APX-${randomBase32(5)}`;
    const recoveryCode = randomBase32(16);
    const { error } = await supabase.functions.invoke("rider-account", {
      body: { action: "link", riderId, recoveryCode, displayName: user.user_metadata?.display_name || `RIDER-${riderId.slice(4)}` }
    });
    if (error) throw new Error(`Could not secure your existing account with a Rider ID: ${error.message || "identity service request failed"}`);
    const linked = await supabase.auth.signInWithPassword({
      email: emailFor(riderId), password: recoveryCode
    });
    if (linked.error || !linked.data.session) throw new Error("Rider ID was linked, but sign-in could not be completed.");
    user = linked.data.user;
    newRecoveryCode = recoveryCode;
    storeDeviceIdentity(riderId, recoveryCode);
  }

  if (!user) {
    let created = false;
    for (let attempt = 0; attempt < 4 && !created; attempt++) {
      const riderId = `APX-${randomBase32(5)}`;
      const recoveryCode = randomBase32(16);
      const { error: createError } = await supabase.functions.invoke("rider-account", {
        body: { action: "create", riderId, recoveryCode, displayName: `RIDER-${riderId.slice(4)}` }
      });
      if (createError) {
        if (/already exists/i.test(createError.message || "")) continue;
        throw new Error(`Could not create your Rider ID: ${createError.message || "identity service request failed"}`);
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailFor(riderId), password: recoveryCode
      });
      if (error || !data.session) throw new Error("Rider ID was created but could not be opened. Please reload to retry.");
      user = data.user;
      newRecoveryCode = recoveryCode;
      storeDeviceIdentity(riderId, recoveryCode);
      created = true;
    }
    if (!created) throw new Error("Could not allocate a Rider ID. Please try again.");
  }

  const riderId = user.user_metadata?.rider_id;
  if (!validId(riderId)) throw new Error("This session does not have a valid APEX Rider ID.");
  if (deviceIdentity?.riderId === riderId) storeDeviceIdentity(riderId, deviceIdentity.recoveryCode);

  async function loadSave() {
    const { data, error } = await supabase.from("garage_saves")
      .select("save_data,updated_at").eq("user_id", user.id).maybeSingle();
    if (error) {
      // Identity is still valid if cloud storage is temporarily unavailable.
      // Keep the player in-game and let the next save retry instead of showing
      // the misleading "Rider identity service unavailable" screen.
      console.warn("Cloud save could not be loaded; keeping this device save:", error.message);
      return null;
    }
    return data?.save_data && typeof data.save_data === "object" ? { saveData: data.save_data, updatedAt: data.updated_at } : null;
  }

  let saveTimer = null, pendingSave = null, saving = false, retryDelay = 1000;
  async function flushSave() {
    if (saving || !pendingSave) return;
    saving = true;
    const snapshot = pendingSave; pendingSave = null;
    let failed = false;
    try {
      const { error } = await supabase.from("garage_saves").upsert({
        user_id: user.id,
        player_id: user.id,
        cash: Math.max(0, Math.floor(Number(snapshot.cash) || 0)),
        eng_level: Math.max(1, Math.floor(Number(snapshot.eng) || 1)),
        dmp_level: Math.max(1, Math.floor(Number(snapshot.dmp) || 1)),
        best_kmh: Math.max(0, Math.floor(Number(snapshot.bestKmh) || 0)),
        save_data: snapshot,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (error) throw error;
      retryDelay = 1000;
    } catch (error) {
      failed = true;
      // Never discard the last good snapshot on a transient network or RLS error.
      // Keep a newer snapshot if one arrived while this request was in flight.
      if (!pendingSave) pendingSave = snapshot;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        flushSave().catch((retryError) => console.warn("Cloud save retry failed:", retryError.message));
      }, retryDelay);
      retryDelay = Math.min(30000, retryDelay * 2);
      throw error;
    } finally {
      saving = false;
      if (pendingSave && !failed) queueMicrotask(() => flushSave().catch((nextError) => console.warn("Cloud save failed:", nextError.message)));
    }
  }
  function save(state) {
    pendingSave = JSON.parse(JSON.stringify(state));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushSave().catch((error) => console.warn("Cloud save failed:", error.message));
    }, 1800);
  }
  async function recover(riderIdInput, recoveryCodeInput) {
    const id = String(riderIdInput || "").trim().toUpperCase();
    const code = String(recoveryCodeInput || "").replace(/\s+/g, "").toUpperCase();
    if (!validId(id) || !validCode(code)) throw new Error("Check your Rider ID and 26-character recovery code.");
    const { data, error } = await supabase.auth.signInWithPassword({ email: emailFor(id), password: code });
    if (error || !data.session) throw new Error("Rider ID or recovery code is incorrect.");
    user = data.user;
    storeDeviceIdentity(id, code);
    return user;
  }
  async function deleteAccount() {
    clearTimeout(saveTimer);
    pendingSave = null;
    const { data, error } = await supabase.functions.invoke("rider-account", { body: { action: "delete" } });
    if (error || !data?.deleted) throw new Error("The online account could not be deleted");
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  }
  return {
    deleteAccount,
    supabase,
    user,
    riderId,
    newRecoveryCode,
    loadSave,
    save,
    flushSave,
    recover,
    getUser: () => user
  };
}
