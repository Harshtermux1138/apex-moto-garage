// Browser WebSocket adapter for anonymous guest multiplayer.
// Guest IDs identify a device in the game only; they are not secure accounts.
export class MultiplayerClient {
  constructor({ url, guestId, displayName = "Rider", onMessage = () => {}, onStatus = () => {} }) {
    this.url = url;
    this.guestId = String(guestId || "");
    this.displayName = String(displayName).slice(0, 18);
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.socket = null;
    this.authenticated = false;
  }

  async connect() {
    if (this.connecting) return this.connecting;
    this.connecting = this._connect();
    try { return await this.connecting; }
    finally { this.connecting = null; }
  }

  async _connect() {
    if (!this.url) throw new Error("Multiplayer server URL is not configured");
    if (this.socket?.readyState === WebSocket.OPEN && this.authenticated) return true;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(this.guestId)) {
      throw new Error("Guest identity is invalid. Reload the game to create a new guest ID.");
    }
    const url = new URL(this.url);
    if (url.protocol !== "wss:" && !(url.protocol === "ws:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("Multiplayer requires a secure WSS connection");
    }

    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      this.socket = socket;
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) { settled = true; socket.close(); reject(new Error("Multiplayer connection timed out")); }
      }, 22000);
      socket.addEventListener("open", () => {
        this.onStatus("connected");
        socket.send(JSON.stringify({ type: "guest_join", guestId: this.guestId, displayName: this.displayName }));
      });
      socket.addEventListener("message", (event) => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === "authenticated" && !settled) {
          settled = true; clearTimeout(timeout); this.authenticated = true; this.userId = message.userId; resolve(true);
        }
        if (message.type === "error" && !settled) {
          settled = true; clearTimeout(timeout); reject(new Error(message.message || "Multiplayer error"));
        }
        this.onMessage(message);
      });
      socket.addEventListener("close", () => {
        this.authenticated = false;
        this.onStatus("disconnected");
        if (!settled) { settled = true; clearTimeout(timeout); reject(new Error("Multiplayer connection closed")); }
      });
      socket.addEventListener("error", () => this.onStatus("error"));
    });
  }

  send(type, payload = {}) {
    if (!this.authenticated || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ type, ...payload }));
    return true;
  }

  createRoom() { return this.send("create_room"); }
  joinRoom(code) { return this.send("join_room", { code: String(code || "").trim().toUpperCase() }); }
  joinWorld(worldId = "global") { return this.send("join_world", { worldId: String(worldId || "global") }); }
  quickMatch() { return this.send("quick_match"); }
  leaveRoom() { return this.send("leave_room"); }
  setSpawn(spawn) {
    return this.send("spawn", { spawn: { x: Number(spawn?.x) || 0, z: Number(spawn?.z) || 0, yaw: Number(spawn?.yaw) || 0 } });
  }

  sendInput(input) {
    return this.send("input", {
      input: {
        throttle: input?.throttle === true,
        brake: input?.brake === true,
        boost: input?.boost === true,
        steer: Math.max(-1, Math.min(1, Number(input?.steer) || 0))
      }
    });
  }

  disconnect() {
    this.authenticated = false;
    this.socket?.close(1000, "Client disconnected");
    this.socket = null;
  }
}
