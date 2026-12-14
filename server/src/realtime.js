import { WebSocketServer } from "ws";
import { membershipFor } from "./access.js";
import { originAllowed } from "./cors.js";
import { verifyToken } from "./security.js";

export function attachRealtime({ server, db, config, bus }) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map();

  function leaveCurrent(ws) {
    if (!ws.householdId) return;
    const room = rooms.get(ws.householdId);
    if (room) {
      room.delete(ws);
      if (!room.size) rooms.delete(ws.householdId);
    }
    ws.householdId = null;
  }

  server.on("upgrade", (req, socket, head) => {
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      socket.destroy();
      return;
    }
    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }
    if (!originAllowed(req.headers.origin, config)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    const token = url.searchParams.get("token");
    const payload = verifyToken(token, config.jwtSecret);
    const user = payload?.sub
      ? db
          .prepare(
            "SELECT id, email, display_name FROM users WHERE id = ?",
          )
          .get(payload.sub)
      : null;
    if (!user) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.user = user;
      ws.isAlive = true;
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    ws.householdId = null;

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!message || typeof message !== "object") return;

      if (message.type === "subscribe") {
        const householdId =
          typeof message.householdId === "string" ? message.householdId : null;
        if (!householdId) return;
        if (!membershipFor(db, householdId, ws.user.id)) {
          ws.send(
            JSON.stringify({ type: "error", code: "forbidden", message: "Foyer inaccessible." }),
          );
          return;
        }
        leaveCurrent(ws);
        ws.householdId = householdId;
        if (!rooms.has(householdId)) rooms.set(householdId, new Set());
        rooms.get(householdId).add(ws);
        ws.send(JSON.stringify({ type: "subscribed", householdId }));
        return;
      }

      if (message.type === "unsubscribe") {
        leaveCurrent(ws);
        return;
      }

      if (message.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", at: Date.now() }));
      }
    });

    ws.on("close", () => leaveCurrent(ws));
    ws.on("error", () => leaveCurrent(ws));
  });

  const onChange = (change) => {
    const room = rooms.get(change.householdId);
    if (!room || !room.size) return;
    const payload = JSON.stringify({
      ...change,
      type: "change",
      changeType: change.type,
    });
    for (const client of room) {
      if (client.readyState === 1) client.send(payload);
    }
  };
  bus.on("change", onChange);

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (!client.isAlive) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 30000);
  heartbeat.unref?.();

  return {
    wss,
    close() {
      clearInterval(heartbeat);
      bus.off("change", onChange);
      for (const client of wss.clients) client.close(1001, "server shutdown");
      wss.close();
    },
  };
}
