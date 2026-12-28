import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { RoomManager } from "./room-manager.mjs";

const PORT = Number(process.env.PORT || 8080);
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS || "").split(",").map((v) => v.trim()).filter(Boolean));
const MAX_PAYLOAD = 16 * 1024;
const AUTH_TIMEOUT_MS = 15000;
const MAX_MESSAGES_PER_SECOND = 35;

const manager = new RoomManager({ maxPlayers: Number(process.env.ROOM_MAX_PLAYERS || 8) });
const peers = new Map();
const peersBySocket = new WeakMap();
const http = createServer((req, res) => {
  if (req.url?.split("?")[0] === "/healthz") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ ok: true, service: "apex-moto-realtime", rooms: manager.roomCount, players: manager.playerCount }));
    return;
  }
  res.writeHead(404); res.end("Not found");
});
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });

function send(ws, type, payload = {}) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...payload }));
}

function broadcastRoom(room) {
  const snapshot = manager.snapshot(room);
  for (const player of room.players.values()) {
    const peer = peers.get(player.id);
    if (peer?.ws?.readyState === WebSocket.OPEN) send(peer.ws, "snapshot", snapshot);
  }
}

function guestUserFromToken(token, preferredName) {
  // The browser creates a 256-bit random bearer token and stores it on this device.
  // Its hash is a stable anonymous player ID; no email provider or Supabase call is involved.
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new Error("Invalid guest session. Reload the game to create a new guest identity.");
  }
  const id = createHash("sha256").update(token).digest("hex");
  const fallback = `Rider-${id.slice(0, 5).toUpperCase()}`;
  const value = String(preferredName || fallback);
  return { id, name: value.replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 18) || fallback };
}

function joinPeerRoom(peer, summary) {
  peer.roomId = summary.roomId;
  send(peer.ws, "room_joined", summary);
  const room = manager.roomForUser(peer.user.id);
  if (room) broadcastRoom(room);
}

async function handleMessage(peer, raw) {
  let message;
  try { message = JSON.parse(raw.toString()); } catch { send(peer.ws, "error", { message: "Invalid JSON" }); return; }

  if (!peer.user) {
    if (message.type !== "guest_auth") { send(peer.ws, "error", { message: "Send guest_auth to enter online play" }); return; }
    if (peer.authenticating) return;
    try {
      peer.authenticating = true;
      const user = guestUserFromToken(message.guestToken, message.displayName);
      if (peer.ws.readyState !== WebSocket.OPEN) return;
      const previousPeer = peers.get(user.id);
      if (previousPeer && previousPeer !== peer) {
        manager.disconnect(user.id);
        previousPeer.ws.close(4001, "Guest session moved to another connection");
      }
      peer.user = user;
      const restored = manager.reconnect(user.id);
      peers.set(user.id, peer);
      clearTimeout(peer.authTimer);
      send(peer.ws, "authenticated", { userId: user.id, displayName: user.name });
      if (restored) joinPeerRoom(peer, restored);
    } catch (error) {
      send(peer.ws, "error", { message: error.message || "Guest connection failed" });
      peer.ws.close(4401, "Guest connection failed");
    } finally {
      peer.authenticating = false;
    }
    return;
  }

  if (message.type === "create_room") {
    const summary = manager.createRoom(peer.user, { privateRoom: true });
    joinPeerRoom(peer, summary);
  } else if (message.type === "join_room") {
    try { joinPeerRoom(peer, manager.joinRoom(message.code, peer.user)); }
    catch (error) { send(peer.ws, "error", { message: error.message }); }
  } else if (message.type === "join_world") {
    try { joinPeerRoom(peer, manager.joinWorld(peer.user, { worldId: message.worldId || "global" })); }
    catch (error) { send(peer.ws, "error", { message: error.message }); }
  } else if (message.type === "quick_match") {
    joinPeerRoom(peer, manager.quickMatch(peer.user));
  } else if (message.type === "spawn") {
    if (!manager.setSpawn(peer.user.id, message.spawn)) send(peer.ws, "error", { message: "Invalid spawn position" });
  } else if (message.type === "input") {
    manager.setInput(peer.user.id, message.input);
  } else if (message.type === "leave_room") {
    manager.leave(peer.user.id);
    peer.roomId = null;
    send(peer.ws, "left_room");
  } else if (message.type === "ping") {
    send(peer.ws, "pong", { at: Date.now() });
  } else {
    send(peer.ws, "error", { message: "Unsupported message type" });
  }
}

http.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (origin && (!ALLOWED_ORIGINS.size || !ALLOWED_ORIGINS.has(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  const peer = { ws, user: null, roomId: null, messageWindow: Date.now(), messageCount: 0, alive: true };
  peer.authTimer = setTimeout(() => { if (!peer.user) ws.close(4401, "Guest handshake timeout"); }, AUTH_TIMEOUT_MS);
  peersBySocket.set(ws, peer);
  ws.on("pong", () => { peer.alive = true; });
  ws.on("message", (raw) => {
    const now = Date.now();
    if (now - peer.messageWindow >= 1000) { peer.messageWindow = now; peer.messageCount = 0; }
    if (++peer.messageCount > MAX_MESSAGES_PER_SECOND) { ws.close(4408, "Rate limit exceeded"); return; }
    handleMessage(peer, raw).catch(() => send(ws, "error", { message: "Server error" }));
  });
  ws.on("close", () => {
    clearTimeout(peer.authTimer);
    if (peer.user && peers.get(peer.user.id) === peer) {
      peers.delete(peer.user.id);
      manager.disconnect(peer.user.id);
      const room = manager.roomForUser(peer.user.id);
      if (room) broadcastRoom(room);
    }
  });
  ws.on("error", () => {});
});

const simulationTimer = setInterval(() => {
  manager.step(0.05);
  manager.removeExpired();
  for (const room of manager.rooms.values()) broadcastRoom(room);
}, 50);

const heartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    const peer = peersBySocket.get(ws);
    if (peer && !peer.alive) { ws.terminate(); continue; }
    if (peer) { peer.alive = false; ws.ping(); }
  }
}, 15000);

function shutdown() {
  clearInterval(simulationTimer);
  clearInterval(heartbeatTimer);
  for (const ws of wss.clients) ws.close(1001, "Server shutting down");
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

http.listen(PORT, "0.0.0.0", () => {
  console.log(`Apex Moto realtime server listening on :${PORT}`);
});
