import {
  cacheGet,
  cacheSet,
  clearOutbox,
  clearUserCache,
  enqueue,
  outboxEntries,
  removeFromOutbox,
} from "./offline.js";

const API_KEY = "mes.apiBase.v1";
const SESSION_KEY = "mes.session.v1";
const REQUEST_TIMEOUT = 20000;

let currentUserId = null;
let reachable = true;

export class ApiError extends Error {
  constructor(message, status = 0, code = "error") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function resolveApiBase() {
  const override = localStorage.getItem(API_KEY);
  if (override !== null) return override.replace(/\/+$/, "");
  const config = window.MES_CONFIG || {};
  let base = typeof config.apiBaseUrl === "string" ? config.apiBaseUrl.trim() : "";
  if (base.includes("__API_BASE_URL__")) base = "";
  if (base === "same-origin") base = "";
  if (!base && window.location.protocol === "file:") {
    base = "http://localhost:3000";
  }
  return base.replace(/\/+$/, "");
}

export function setApiBase(value) {
  const normalized = String(value || "").trim().replace(/\/+$/, "");
  if (normalized) localStorage.setItem(API_KEY, normalized);
  else localStorage.removeItem(API_KEY);
}

export function apiUrl(path) {
  return `${resolveApiBase()}${path}`;
}

export function wsUrl(token) {
  const base = resolveApiBase();
  const url = base
    ? new URL(base)
    : new URL(window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/ws`;
  url.search = `?token=${encodeURIComponent(token)}`;
  url.hash = "";
  return url.toString();
}

export function getSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (!parsed?.token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    currentUserId = null;
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  currentUserId = session.user.id;
}

export function getCurrentUserId() {
  return currentUserId;
}

export function serverReachable() {
  return reachable;
}

export function resetLocalState() {
  const session = getSession();
  if (session?.user?.id) clearUserCache(session.user.id);
  clearOutbox();
  setSession(null);
}

function headerValues(extra = {}) {
  return {
    Accept: "application/json",
    ...extra,
  };
}

async function rawFetch(path, { method = "GET", body, token, timeout = REQUEST_TIMEOUT } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(apiUrl(path), {
      method,
      headers: headerValues({
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      mode: "cors",
      credentials: "omit",
      signal: controller.signal,
    });
    reachable = true;
    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      throw new ApiError(
        data?.error?.message || `Erreur ${response.status}.`,
        response.status,
        data?.error?.code || "http_error",
      );
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    reachable = false;
    throw new ApiError(
      "Serveur injoignable. Vérifiez votre connexion ou l'URL du serveur.",
      0,
      "network",
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Requête GET avec cache local pour le mode hors-ligne.
 */
export async function get(path, { cache = true, userId = currentUserId } = {}) {
  const token = getSession()?.token;
  try {
    const data = await rawFetch(path, { token });
    if (cache && userId) cacheSet(userId, path, data);
    return { data, stale: false };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.dispatchEvent(new CustomEvent("mes:unauthorized"));
    }
    if (error.status === 0 && cache && userId) {
      const hit = cacheGet(userId, path);
      if (hit) return { data: hit.data, stale: true, cachedAt: hit.at };
    }
    throw error;
  }
}

/**
 * Requête d'écriture. En cas d'indisponibilité réseau, la mutation est
 * placée dans une file locale puis rejouée à la reconnexion.
 */
export async function send(method, path, body, { queue = true } = {}) {
  const token = getSession()?.token;
  try {
    const data = await rawFetch(path, { method, body, token });
    return { data, queued: false };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.dispatchEvent(new CustomEvent("mes:unauthorized"));
    }
    if (queue && error.status === 0) {
      enqueue({ method, path, body });
      return { queued: true };
    }
    throw error;
  }
}

let flushing = false;

export async function flushOutbox() {
  if (flushing) return { sent: 0, dropped: 0, failed: 0 };
  if (!getSession()) return { sent: 0, dropped: 0, failed: 0 };
  flushing = true;
  let sent = 0;
  let dropped = 0;
  let failed = 0;
  try {
    const pending = outboxEntries();
    for (const entry of pending) {
      try {
        await rawFetch(entry.path, {
          method: entry.method,
          body: entry.body,
          token: getSession()?.token,
        });
        removeFromOutbox(entry.id);
        sent += 1;
      } catch (error) {
        if (error.status === 0 || error.status === 401) {
          failed += 1;
          break;
        }
        removeFromOutbox(entry.id);
        dropped += 1;
      }
    }
  } finally {
    flushing = false;
  }
  if (sent || dropped) {
    window.dispatchEvent(
      new CustomEvent("mes:outbox-flushed", { detail: { sent, dropped, failed } }),
    );
  }
  return { sent, dropped, failed };
}

export async function health() {
  try {
    const data = await rawFetch("/api/health", { timeout: 6000 });
    return { ok: Boolean(data?.ok), data };
  } catch (error) {
    return { ok: false, error };
  }
}
