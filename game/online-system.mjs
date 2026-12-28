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

export function createOnlineSystem({ THREE, scene, supabaseUrl, publishableKey, serverUrl, getLocalState, riderAccount, riderAccountError }) {
  const root = document.createElement("section");
  root.id = "onlinePanel";
  root.innerHTML = `
    <div class="online-card">
      <header class="online-header"><div><small>APEX MOTO GARAGE</small><h2>ONLINE RIDERS</h2></div><button type="button" data-close aria-label="Close">×</button></header>
      <div class="online-status" id="onlineStatus">Checking services…</div>
      <div id="authView">
        <p class="online-note">Your Rider ID is created automatically. If you already have one, restore it below.</p>
        <div id="accountError" class="online-note"></div>
        <div class="online-room">
          <label>Rider ID<input id="onlineRecoverId" maxlength="12" autocomplete="off" placeholder="APX-XXXXXXXX"></label>
          <label>Recovery code<input id="onlineRecoverCode" maxlength="26" autocomplete="off" autocapitalize="characters" placeholder="26-character code"></label>
          <button id="onlineRecover" type="button" class="secondary full">Restore my Rider account</button>
        </div>
      </div>
      <div id="roomView" hidden>
        <div class="online-account"><span id="onlineAccountName">Rider</span><button id="onlineSignOut" type="button" class="secondary small">Switch Rider</button></div>
        <div id="newRiderRecovery" class="online-room" hidden>
          <strong>Save your recovery code now</strong>
          <p>This is the only time it will be shown. Keep it private. You need it to restore this Rider ID on another phone.</p>
          <div class="online-room-title"><span>YOUR RIDER ID</span><strong id="onlineRiderId"></strong></div>
          <code id="onlineRecoveryCode" class="online-recovery-code"></code>
          <button id="onlineCopyRecovery" type="button" class="secondary full">Copy Rider ID and recovery code</button>
          <button id="onlineDismissRecovery" type="button" class="full">I have saved my recovery code</button>
        </div>
        <div id="switchRiderPanel" class="online-room" hidden>
          <p>Restore a different player account on this device.</p>
          <label>Rider ID<input id="onlineSwitchId" maxlength="12" autocomplete="off" placeholder="APX-XXXXXXXX"></label>
          <label>Recovery code<input id="onlineSwitchCode" maxlength="26" autocomplete="off" autocapitalize="characters" placeholder="26-character code"></label>
          <button id="onlineSwitch" type="button" class="secondary full">Restore Rider</button>
        </div>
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
      <p class="online-foot">Private rooms and quick match use the same live server. Remote riders are shown in the 3D world.</p>
    </div>`;
  document.body.append(root);
  const $ = (id) => root.querySelector("#" + id);
  const status = $("onlineStatus");
  const authView = $("authView"), roomView = $("roomView"), roomBox = $("onlineRoom");
  let supabase = riderAccount?.supabase || null, client = null, session = null, room = null, lastInputAt = 0, spawnSent = false;
  const remotes = new Map();
  const roomWaiters = [];
  const canConnect = /^wss:\/\//i.test(serverUrl || "");

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.dataset.kind = kind;
  }
  function renderRoom() {
    roomBox.hidden = !room;
    if (!room) return;
    $("onlineRoomCode").textContent = room.worldId ? "GLOBAL WORLD" : room.code || "QUICK MATCH";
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
    const riderId = user?.user_metadata?.rider_id || riderAccount?.riderId || "Rider ID unavailable";
    $("onlineAccountName").textContent = `${user?.user_metadata?.display_name || "Rider"} · ${riderId}`;
    $("onlineSignOut").textContent = "Switch Rider";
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
      for (const waiter of roomWaiters.splice(0)) { clearTimeout(waiter.timer); waiter.resolve(message); }
      spawnSent = false;
      renderRoom();
      const local = getLocalState();
      client?.setSpawn({ x: local.x, z: local.z, yaw: local.yaw });
      spawnSent = true;
      setStatus(room.worldId === "global" ? `Shared world connected · ${room.players?.length || 1} riders` : "Room joined · waiting for riders", "good");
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
        displayName: session.user?.user_metadata?.display_name || "Rider",
        onMessage: handleMessage,
        onStatus: (value) => { if (value === "disconnected") { room = null; renderRoom(); clearRemotes(); setStatus("Disconnected from multiplayer", "error"); for (const waiter of roomWaiters.splice(0)) { clearTimeout(waiter.timer); waiter.reject(new Error("Multiplayer connection closed")); } } }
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
  let enteringWorld = null;
  async function enterGame() {
    if (enteringWorld) return enteringWorld;
    enteringWorld = (async () => {
    const connection = await connect();
    if (room && !room.privateRoom && room.worldId === "global") return room;
    setStatus("Joining the shared world…");
    const joined = new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: setTimeout(() => {
        const index = roomWaiters.indexOf(waiter);
        if (index >= 0) roomWaiters.splice(index, 1);
        reject(new Error("The server did not confirm your shared-world entry. Tap Play to retry."));
      }, 12000) };
      roomWaiters.push(waiter);
    });
    if (!connection.joinWorld("global")) {
      const waiter = roomWaiters.pop();
      if (waiter) { clearTimeout(waiter.timer); waiter.reject(new Error("Could not send the shared-world join request")); }
    }
    return joined;
    })();
    try { return await enteringWorld; }
    finally { enteringWorld = null; }
  }

  async function runAction(action) {
    try { await action(); }
    catch (error) { setStatus(error?.message || "Could not complete online action", "error"); }
  }

  if (supabase) {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setStatus(error.message, "error");
      session = data.session || null;
      showAccount(session?.user);
      if (!session) setStatus(riderAccountError?.message || "Restore your Rider ID to continue.", "error");
      else {
        setStatus(canConnect ? "Rider ID ready · joining shared world…" : "Rider ID ready · multiplayer server unavailable", canConnect ? "good" : "warning");
        if (canConnect) enterGame().catch((joinError) => { setStatus(joinError?.message || "Multiplayer unavailable", "error"); root.classList.add("open"); });
      }
      const code = riderAccount?.newRecoveryCode;
      if (code && session) {
        $("onlineRiderId").textContent = riderAccount.riderId;
        $("onlineRecoveryCode").textContent = code;
        $("newRiderRecovery").hidden = false;
      }
    });
    supabase.auth.onAuthStateChange((_event, nextSession) => {
      session = nextSession;
      showAccount(nextSession?.user);
      if (!nextSession) { client?.disconnect(); client = null; room = null; clearRemotes(); renderRoom(); }
      if (nextSession && !canConnect) setStatus("Rider ID ready · multiplayer server unavailable", "warning");
    });
  } else {
    setStatus(riderAccountError?.message || "Rider identity service is unavailable", "error");
    $("accountError").textContent = riderAccountError?.message || "Reload the game to retry automatic Rider ID creation.";
  }

  async function restoreRider(id, code) {
    if (!riderAccount) throw new Error("Rider identity service is unavailable. Reload and try again.");
    client?.disconnect(); client = null;
    await riderAccount.recover(id, code);
    const cloud = await riderAccount.loadSave();
    if (cloud?.saveData) {
      localStorage.setItem("apex_save", JSON.stringify(cloud.saveData));
      localStorage.setItem("apex_save_updated_at", String(Date.now()));
    } else {
      localStorage.removeItem("apex_save");
      localStorage.removeItem("apex_save_updated_at");
    }
    location.reload();
  }
  $("onlineRecover").onclick = () => runAction(async () => { await restoreRider($("onlineRecoverId").value, $("onlineRecoverCode").value); });
  $("onlineSignOut").onclick = () => { $("switchRiderPanel").hidden = !$("switchRiderPanel").hidden; };
  $("onlineSwitch").onclick = () => runAction(async () => { await restoreRider($("onlineSwitchId").value, $("onlineSwitchCode").value); });
  $("onlineCopyRecovery").onclick = async () => {
    const code = riderAccount?.newRecoveryCode;
    if (!code) return;
    const bundle = riderAccount.riderId + "\n" + code;
    try { await navigator.clipboard.writeText(bundle); setStatus("Rider ID and recovery code copied. Store them privately.", "good"); }
    catch { setStatus("Copy your Rider ID and recovery code manually.", "warning"); }
  };
  $("onlineDismissRecovery").onclick = () => { $("newRiderRecovery").hidden = true; setStatus("Rider ID secured. Cloud saves are automatic.", "good"); };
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
  const closePanel = () => {
    if (riderAccount?.newRecoveryCode && !$("newRiderRecovery").hidden) {
      setStatus("Save your Rider ID and recovery code before closing this screen.", "warning");
      return;
    }
    root.classList.remove("open");
  };
  root.querySelector("[data-close]").onclick = closePanel;
  root.addEventListener("click", (event) => { if (event.target === root) closePanel(); });
  $("onlineCreate").disabled = $("onlineQuick").disabled = $("onlineJoin").disabled = !canConnect;
  if (!canConnect) setStatus("Auth is ready, but set the Render WSS URL to enable rooms.", "warning");

  return {
    open() { root.classList.add("open"); },
    enterGame,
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
