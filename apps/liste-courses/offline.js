const OUTBOX_KEY = "mes.outbox.v1";
const CACHE_PREFIX = "mes.cache.v1.";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function outboxEntries() {
  const entries = readJson(OUTBOX_KEY, []);
  return Array.isArray(entries) ? entries : [];
}

export function outboxCount() {
  return outboxEntries().length;
}

function writeOutbox(entries) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(entries));
  } catch {
    // Le quota peut être saturé ; l'utilisateur est prévenu par l'appelant.
  }
  emit("mes:outbox", { count: entries.length });
}

export function enqueue({ method, path, body }) {
  const entries = outboxEntries();
  entries.push({
    id: globalThis.crypto?.randomUUID?.() || String(Date.now() + Math.random()),
    method,
    path,
    body,
    at: Date.now(),
  });
  writeOutbox(entries);
  return entries.length;
}

export function removeFromOutbox(id) {
  const entries = outboxEntries().filter((entry) => entry.id !== id);
  writeOutbox(entries);
  return entries.length;
}

export function clearOutbox() {
  writeOutbox([]);
}

export function clearOutboxForUser() {
  clearOutbox();
}

function cacheKey(userId, path) {
  return `${CACHE_PREFIX}${userId || "anon"}.${path}`;
}

export function cacheSet(userId, path, data) {
  try {
    localStorage.setItem(
      cacheKey(userId, path),
      JSON.stringify({ at: Date.now(), data }),
    );
  } catch {
    // Cache best-effort : on ignore les erreurs de quota.
  }
}

export function cacheGet(userId, path) {
  const entry = readJson(cacheKey(userId, path), null);
  if (!entry || typeof entry !== "object") return null;
  return entry;
}

export function clearUserCache(userId) {
  if (!userId) return;
  const prefix = `${CACHE_PREFIX}${userId}.`;
  const keys = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  keys.forEach((key) => localStorage.removeItem(key));
}
