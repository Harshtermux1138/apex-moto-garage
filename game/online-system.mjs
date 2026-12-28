import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";
import { MultiplayerClient } from "./multiplayer-client.mjs";

function makeRemoteBike(THREE, scene) {
  const root = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.38 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.45, roughness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.92 });
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.085, 8, 18);
  for (const z of [-0.72, 0.72]) {
    const wheel = new THREE.Mesh(wheelGeo, rubber);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.35, z);
    root.add(wheel);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.08), accent);
  frame.position.set(0, 0.64, 0);
  root.add(frame);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.48), dark);
  tank.position.set(0, 0.86, -0.18);
  root.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.42), dark);
  seat.position.set(0, 0.93, 0.35);
  root.add(seat);
  const rider = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.48, 4, 8), dark);
  torso.position.set(0, 1.34, 0.12);
  torso.rotation.x = -0.32;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), accent);
  helmet.position.set(0, 1.68, -0.18);
  rider.add(torso, helmet);
  root.add(rider);
  root.visible = false;
  scene.add(root);
  return { root, target: new THREE.Vector3(), targetYaw: 0, name: "" };
}

export function createOnlineSystem({ THREE, scene, supabaseUrl, publishableKey, serverUrl, getLocalState }) {
  const root = document.createElement("section");
  root.id = "onlinePanel";
  root.innerHTML = `
    <div class="online-card">
      <header class="online-header"><div><small>APEX MOTO GARAGE</small><h2>ONLINE RIDERS</h2></div><button type="button" data-close aria-label="Close">×</button></header>
      <div class="online-status" id="onlineStatus">Checking services…</div>
      <div id="authView">
        <label>Rider name<input id="onlineName" maxlength="18" autocomplete="nickname" placeholder="Your rider name"></label>
        <label>Email<input id="onlineEmail" type="email" autocomplete="email" placeholder="you@example.com"></label>
        <label>Password<input id="onlinePassword" type="password" minlength="6" autocomplete="current-password" placeholder="At least 6 characters"></label>
        <div class="online-actions"><button id="onlineGuest" type="button">Play as Guest</button></div>
        <div class="online-actions"><button id="onlineSignIn" type="button" class="secondary">Sign in</button><button id="onlineSignUp" type="button" class="secondary">Create account</button></div>
        <button id="onlineResendConfirmation" type="button" class="secondary full">Resend confirmation email</button>
        <p class="online-note">Guest play needs no email or password. Guest progress is temporary on this device. Sign in or create an account if you want a permanent rider identity.</p>
      </div>
      <div id="roomView" hidden>
        <div class="online-account"><span id="onlineAccountName">Rider</span><button id="onlineSignOut" type="button" class="secondary small">Sign out</button></div>
        <button id="onlineWorld" type="button" class="full">Ride in Open World</button>
        <div class="online-actions"><button id="onlineCreate" type="button">Create private room</button><button id="onlineQuick" type="button" class="secondary">Quick match</button></div>
        <label>Invite code<input id="onlineCode" maxlength="6" autocapitalize="characters" placeholder="6-character code"></label>
        <button id="onlineJoin" type="button" class="secondary full">Join with code</button>
        <div id="onlineRoom" class="online-room" hidden>
          <div class="online-room-title"><span>YOUR ROOM</span><strong id="onlineRoomCode">------</strong></div>
          <button id="onlineCopy" type="button" class="secondary full">Copy invite code</button>
          <p id="onlineRoomCount">Waiting for riders…</p>
          <ul id="onlinePlayers"></ul>
          <button id="onlineLeave" type="button" class="danger full">Leave room</button>
        </div>
      </div>
      <p class="online-foot">Open World places riders into shared public sessions. Private rooms and Quick Match remain available.</p>
    </div>`;
  document.body.append(root);
  const $ = (id) => root.querySelector("#" + id);
  const status = $("onlineStatus");
  const authView = $("authView"), roomView = $("roomView"), roomBox = $("onlineRoom");
  let supabase = null, client = null, session = null, room = null, lastInputAt = 0, spawnSent = false;
  const remotes = new Map();
  const canConnect = /^wss:\/\//i.test(serverUrl || "");

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.dataset.kind = kind;
  }
  function renderRoom() {
    roomBox.hidden = !room;
    if (!room) return;
    $("onlineRoomCode").textContent = room.world ? `OPEN WORLD · ${room.worldId || "GLOBAL"} #${room.shard || 1}` : (room.code || "QUICK MATCH");
    $("onlineRoomCount").textContent = `${room.players?.length || 1} / ${room.maxPlayers || 8} RIDERS`;
    $("onlinePlayers").replaceChildren(...(room.players || []).map((player) => {
      const li = document.createElement("li");
      li.textContent = `${player.name || "Rider"}${player.connected ? "" : " · reconnecting"}`;
      return li;
    }));
  }
  function showAccount(user) {
    authView.hidden = !!user;
    roomView.hidden = !user;
    const guest = !!user?.is_anonymous;
    $("onlineAccountName").textContent = user?.user_metadata?.display_name || user?.email || (guest ? "Guest Rider" : "Rider");
    $("onlineSignOut").textContent = guest ? "End guest session" : "Sign out";
  }
  function clearRemotes() {
    for (const item of remotes.values()) scene.remove(item.root);
    remotes.clear();
  }
  function updateSnapshot(message) {
    const seen = new Set();
    for (const player of message.players || []) {
      if (player.id === client?.userId) continue;
      seen.add(player.id);
      let item = remotes.get(player.id);
      if (!item) { item = makeRemoteBike(THREE, scene); remotes.set(player.id, item); }
      item.root.visible = player.connected !== false;
      item.name = player.name || "Rider";
      item.target.set(Number(player.x) || 0, 0.08, Number(player.z) || 0);
      item.targetYaw = Number(player.yaw) || 0;
    }
    for (const [id, item] of remotes) {
      if (!seen.has(id)) { scene.remove(item.root); remotes.delete(id); }
    }
  }
  function handleMessage(message) {
    if (message.type === "room_joined") {
      room = message;
      spawnSent = false;
      renderRoom();
      const local = getLocalState();
      client?.setSpawn({ x: local.x, z: local.z, yaw: local.yaw });
      spawnSent = true;
      setStatus("Room joined · waiting for riders", "good");
    } else if (message.type === "snapshot") {
      updateSnapshot(message);
    } else if (message.type === "left_room") {
      room = null; renderRoom(); clearRemotes(); setStatus("You left the room");
    } else if (message.type === "error") {
      setStatus(message.message || "Online service error", "error");
    }
  }
  async function ensureClient() {
    if (!supabase) throw new Error("Supabase authentication is not configured");
    // Re-read the persisted Supabase session at action time. The lobby can render
    // an account from the auth callback while the local session variable is stale
    // (notably when a PWABuilder/TWA app resumes from the background).
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    session = data.session || null;
    showAccount(session?.user);
    if (!session) throw new Error("Your rider session has expired. Please sign in again.");
    if (!canConnect) throw new Error("Render server URL is not configured yet. Deploy the server, then set MULTIPLAYER_SERVER_URL.");
    if (!client) {
      client = new MultiplayerClient({
        url: serverUrl,
        getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
        displayName: $("onlineName").value.trim() || session.user?.user_metadata?.display_name || "Rider",
        onMessage: handleMessage,
        onStatus: (value) => { if (value === "disconnected") { room = null; renderRoom(); clearRemotes(); setStatus("Disconnected from multiplayer", "error"); } }
      });
    }
    return client;
  }
  async function connect() {
    const connection = await ensureClient();
    if (!connection.authenticated) {
      setStatus("Connecting to Render…");
      await connection.connect();
    }
    return connection;
  }
  async function runAction(action) {
    try { await action(); }
    catch (error) { setStatus(error?.message || "Could not complete online action", "error"); }
  }

  if (supabaseUrl && publishableKey) {
    supabase = createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setStatus(error.message, "error");
      session = data.session;
      showAccount(session?.user);
      setStatus(canConnect ? (session ? "Signed in · server ready to connect" : "Sign in to play online") : "Authentication ready · Render server URL not configured", canConnect ? "" : "warning");
    });
    supabase.auth.onAuthStateChange((_event, nextSession) => {
      session = nextSession;
      showAccount(session?.user);
      if (!nextSession) { client?.disconnect(); client = null; room = null; clearRemotes(); renderRoom(); }
      if (nextSession && !canConnect) setStatus("Signed in · Render server URL not configured", "warning");
    });
  } else {
    setStatus("Supabase authentication is not configured", "error");
    $("onlineSignIn").disabled = $("onlineSignUp").disabled = true;
  }

  $("onlineGuest").onclick = () => runAction(async () => {
    const name = $("onlineName").value.trim() || "Guest Rider";
    const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: name } } });
    if (error) throw error;
    session = data.session || null;
    if (!session) throw new Error("Guest session was not created. Please try again.");
    showAccount(session.user);
    setStatus("Playing as guest · you can join a room now", "good");
  });
  $("onlineSignIn").onclick = () => runAction(async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: $("onlineEmail").value.trim(), password: $("onlinePassword").value });
    if (error) throw error;
    setStatus("Signed in successfully", "good");
  });
  $("onlineSignUp").onclick = () => runAction(async () => {
    const email = $("onlineEmail").value.trim(), password = $("onlinePassword").value;
    const name = $("onlineName").value.trim() || "Rider";
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: window.location.origin } });
    if (error) throw error;
    if (!data.session) setStatus("Account created. Check your email to confirm, then sign in.", "good");
    else setStatus("Account created and signed in", "good");
  });
  $("onlineResendConfirmation").onclick = () => runAction(async () => {
    const email = $("onlineEmail").value.trim();
    if (!email) throw new Error("Enter your email address first");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: window.location.origin }
    });
    if (error) throw error;
    setStatus("A fresh confirmation email has been sent. Check your inbox.", "good");
  });
  $("onlineSignOut").onclick = () => runAction(async () => {
    client?.disconnect(); client = null;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setStatus("Signed out");
  });
  $("onlineWorld").onclick = () => runAction(async () => { const c = await connect(); c.joinWorld("global"); setStatus("Finding an open-world session…"); });
  $("onlineCreate").onclick = () => runAction(async () => { const c = await connect(); c.createRoom(); setStatus("Creating private room…"); });
  $("onlineQuick").onclick = () => runAction(async () => { const c = await connect(); c.quickMatch(); setStatus("Finding riders…"); });
  $("onlineJoin").onclick = () => runAction(async () => {
    const code = $("onlineCode").value.trim().toUpperCase();
    if (code.length !== 6) throw new Error("Enter the 6-character room code");
    const c = await connect(); c.joinRoom(code); setStatus("Joining room…");
  });
  $("onlineLeave").onclick = () => client?.leaveRoom();
  $("onlineCopy").onclick = async () => {
    if (!room?.code) return;
    try { await navigator.clipboard.writeText(room.code); setStatus("Invite code copied", "good"); }
    catch { $("onlineCode").value = room.code; $("onlineCode").select(); setStatus("Select and copy the invite code"); }
  };
  root.querySelector("[data-close]").onclick = () => root.classList.remove("open");
  root.addEventListener("click", (event) => { if (event.target === root) root.classList.remove("open"); });
  $("onlineWorld").disabled = $("onlineCreate").disabled = $("onlineQuick").disabled = $("onlineJoin").disabled = !canConnect;
  if (!canConnect) setStatus("Auth is ready, but set the Render WSS URL to enable rooms.", "warning");

  return {
    open() { root.classList.add("open"); },
    update(now, dt) {
      for (const item of remotes.values()) {
        item.root.position.lerp(item.target, 1 - Math.exp(-8 * dt));
        item.root.rotation.y += Math.atan2(Math.sin(item.targetYaw - item.root.rotation.y), Math.cos(item.targetYaw - item.root.rotation.y)) * (1 - Math.exp(-8 * dt));
      }
      if (!client?.authenticated || !room || now - lastInputAt < 50) return;
      lastInputAt = now;
      const local = getLocalState();
      client.sendInput({ throttle: local.throttle, brake: local.brake, boost: local.boost, steer: local.steer });
    },
    destroy() { client?.disconnect(); clearRemotes(); root.remove(); }
  };
}
