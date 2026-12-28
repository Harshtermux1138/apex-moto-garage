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
    <div class="online-card"><header class="online-header"><div><small>APEX MOTO GARAGE</small><h2>ONLINE RIDERS</h2></div><button type="button" data-close aria-label="Close">×</button></header>
      <div class="online-status" id="onlineStatus">Joining as guest…</div><div id="roomView">
        <div class="online-account"><span id="onlineAccountName">Guest Rider</span><span class="online-note">GUEST · NO LOGIN REQUIRED</span></div>
        <div class="online-actions"><button id="onlineCreate" type="button">Create private room</button><button id="onlineQuick" type="button" class="secondary">Quick match</button></div>
        <label>Invite code<input id="onlineCode" maxlength="6" autocapitalize="characters" placeholder="6-character code"></label><button id="onlineJoin" type="button" class="secondary full">Join with code</button>
        <div id="onlineRoom" class="online-room" hidden><div class="online-room-title"><span>YOUR ROOM</span><strong id="onlineRoomCode">------</strong></div><button id="onlineCopy" type="button" class="secondary full">Copy invite code</button><p id="onlineRoomCount">Waiting for riders…</p><ul id="onlinePlayers"></ul><button id="onlineLeave" type="button" class="danger full">Leave room</button></div>
      </div><p class="online-foot">No email, password, or Supabase sign-in is needed to ride online. Guest identity is saved on this device. Private rooms and invite codes are optional.</p>
    </div>`
  document.body.append(root);
  const $ = (id) => root.querySelector("#" + id);
  const status = $("onlineStatus");
  const roomBox = $("onlineRoom");
  let client = null, room = null, lastInputAt = 0, spawnSent = false;
  function guestIdentity() {
    const key = "apex_guest_identity";
    try { const saved = JSON.parse(localStorage.getItem(key) || "null"); if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.id) && typeof saved.name === "string") return saved; } catch {}
    const id = globalThis.crypto?.randomUUID?.() || "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c==="x"?r:(r&3|8)).toString(16); });
    const identity = { id, name: `RIDER-${id.slice(0,6).toUpperCase()}` }; localStorage.setItem(key, JSON.stringify(identity)); return identity;
  }
  const guest = guestIdentity(); $("onlineAccountName").textContent = `${guest.name} · GUEST`;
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
    if (!canConnect) throw new Error("Multiplayer server URL is not configured. Try again later.");
    if (!client) client = new MultiplayerClient({ url: serverUrl, guestId: guest.id, displayName: guest.name, onMessage: handleMessage,
      onStatus: (value) => { if (value === "disconnected") { room = null; renderRoom(); clearRemotes(); setStatus("Disconnected from multiplayer", "error"); for (const waiter of roomWaiters.splice(0)) { clearTimeout(waiter.timer); waiter.reject(new Error("Multiplayer connection closed")); } } }
    });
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

  setStatus(canConnect ? "Guest ready · joining shared world…" : "Multiplayer server unavailable", canConnect ? "good" : "warning");
  if (canConnect) enterGame().catch((error) => { setStatus(error?.message || "Multiplayer unavailable", "error"); root.classList.add("open"); });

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
  const closePanel = () => { root.classList.remove("open"); };
  root.querySelector("[data-close]").onclick = closePanel;
  root.addEventListener("click", (event) => { if (event.target === root) closePanel(); });
  $("onlineCreate").disabled = $("onlineQuick").disabled = $("onlineJoin").disabled = !canConnect;
  if (!canConnect) setStatus("Multiplayer server is unavailable. Try again shortly.", "warning");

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
