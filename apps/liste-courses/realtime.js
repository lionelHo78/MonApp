import { getSession, wsUrl } from "./api.js";

let socket = null;
let householdId = null;
let onChange = null;
let onStatus = null;
let retryTimer = null;
let retryCount = 0;
let manualClose = false;
let status = "off";

function setStatus(next) {
  status = next;
  onStatus?.(next);
}

function cleanupSocket() {
  if (!socket) return;
  socket.onopen = null;
  socket.onmessage = null;
  socket.onerror = null;
  socket.onclose = null;
  try {
    socket.close();
  } catch {
    // ignore
  }
  socket = null;
}

function scheduleRetry() {
  if (manualClose || !householdId || !getSession()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  clearTimeout(retryTimer);
  retryCount += 1;
  const delay = Math.min(30000, 1000 * 2 ** Math.min(retryCount, 5));
  retryTimer = setTimeout(open, delay);
}

function open() {
  if (!householdId || !getSession()) return;
  cleanupSocket();
  setStatus("connecting");
  try {
    socket = new WebSocket(wsUrl(getSession().token));
  } catch {
    setStatus("offline");
    scheduleRetry();
    return;
  }
  socket.onopen = () => {
    retryCount = 0;
    socket.send(JSON.stringify({ type: "subscribe", householdId }));
  };
  socket.onmessage = (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message.type === "subscribed") {
      setStatus("online");
      return;
    }
    if (message.type === "change") {
      onChange?.(message);
      return;
    }
    if (message.type === "error") {
      setStatus("offline");
    }
  };
  socket.onerror = () => {
    try {
      socket?.close();
    } catch {
      // ignore
    }
  };
  socket.onclose = () => {
    socket = null;
    if (manualClose) {
      setStatus("off");
      return;
    }
    setStatus("offline");
    scheduleRetry();
  };
}

export function connectRealtime(nextHouseholdId, handlers = {}) {
  disconnectRealtime();
  householdId = nextHouseholdId;
  onChange = handlers.onChange || null;
  onStatus = handlers.onStatus || null;
  manualClose = false;
  retryCount = 0;
  if (!householdId || !getSession()) {
    setStatus("off");
    return;
  }
  open();
}

export function reconnectRealtime() {
  if (!householdId) return;
  manualClose = false;
  retryCount = 0;
  open();
}

export function disconnectRealtime() {
  manualClose = true;
  clearTimeout(retryTimer);
  retryTimer = null;
  cleanupSocket();
  householdId = null;
  onChange = null;
  onStatus = null;
  setStatus("off");
}

export function realtimeStatus() {
  return status;
}
