import {
  flushOutbox,
  get,
  getCurrentUserId,
  getSession,
  health,
  resetLocalState,
  resolveApiBase,
  send,
  serverReachable,
  setApiBase,
  setSession,
} from "./api.js";
import { cacheGet, cacheSet, clearUserCache, outboxCount } from "./offline.js";
import {
  connectRealtime,
  disconnectRealtime,
  reconnectRealtime,
  realtimeStatus,
} from "./realtime.js";
import {
  confirmDialog,
  copyText,
  debounce,
  el,
  emptyState,
  formatDate,
  formatDateTime,
  icon,
  initials,
  isModalOpen,
  modal,
  relativeTime,
  spinner,
  toast,
  uid,
} from "./ui.js";

const CATEGORIES = [
  "Fruits & légumes",
  "Produits frais",
  "Viande & poisson",
  "Épicerie",
  "Boissons",
  "Maison",
  "Autres",
];

const ROLE_LABELS = {
  owner: "Propriétaire",
  admin: "Administrateur",
  member: "Membre",
};

const HOUSEHOLD_KEY = "mes.household.v1";
const PENDING_INVITE_KEY = "mes.pendingInvite.v1";
const LAST_LIST_PREFIX = "mes.lastList.v1.";

const appRoot = document.getElementById("app");

const state = {
  session: null,
  households: [],
  householdId: null,
  household: null,
  meLoaded: false,
  lists: [],
  listsLoaded: false,
  listsError: null,
  currentListId: null,
  list: null,
  items: [],
  role: "member",
  loadingList: false,
  members: [],
  membersLoading: false,
  invitations: [],
  stats: null,
  statsLoading: false,
  activity: [],
  filter: "all",
  lastCategory: "Fruits & légumes",
  view: "login",
  online: navigator.onLine,
  realtime: "off",
  connectedHouseholdId: null,
  inviteToken: null,
  invitePreview: null,
  inviteError: null,
  lastInviteUrl: null,
  installPrompt: null,
  pendingRefresh: false,
  expiring: false,
};

/* ------------------------------------------------------------------ */
/* Utilitaires d'état local                                            */
/* ------------------------------------------------------------------ */

const lastListKey = () =>
  `${LAST_LIST_PREFIX}${state.householdId || "none"}`;

const storedHouseholdId = () => localStorage.getItem(HOUSEHOLD_KEY);

const pendingInviteToken = () => localStorage.getItem(PENDING_INVITE_KEY);

function setPendingInvite(token) {
  if (!token) localStorage.removeItem(PENDING_INVITE_KEY);
  else localStorage.setItem(PENDING_INVITE_KEY, token);
}

function isOffline() {
  return !navigator.onLine || !serverReachable();
}

function currentRole() {
  return state.household?.role || state.role || "member";
}

function canAdmin() {
  const role = currentRole();
  return role === "owner" || role === "admin";
}

function isOwner() {
  return currentRole() === "owner";
}

function appVersion() {
  const version = window.MES_CONFIG?.buildVersion;
  if (!version || String(version).includes("__")) return "développement";
  return version;
}

/* ------------------------------------------------------------------ */
/* Petits composants                                                   */
/* ------------------------------------------------------------------ */

function button(
  label,
  {
    variant = "primary",
    iconName,
    type = "button",
    onClick,
    className = "",
    title,
    disabled = false,
    ...rest
  } = {},
) {
  const node = el(
    "button",
    {
      class: `button ${variant} ${className}`.trim(),
      type,
      onclick: onClick,
      title,
      disabled,
      ...rest,
    },
    iconName ? icon(iconName) : null,
    label ? el("span", { text: label }) : null,
  );
  return node;
}

function iconButton(iconName, label, onClick, className = "") {
  return el(
    "button",
    {
      class: `icon-button ${className}`.trim(),
      type: "button",
      "aria-label": label,
      title: label,
      onclick: onClick,
    },
    icon(iconName),
  );
}

function field(label, control, hint) {
  return el(
    "label",
    { class: "field" },
    el("span", { class: "field-label", text: label }),
    control,
    hint ? el("span", { class: "field-hint", text: hint }) : null,
  );
}

function badge(label, tone = "neutral") {
  return el("span", { class: `badge badge-${tone}`, text: label });
}

function progressBar(done, total, mini = false) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return el(
    "div",
    {
      class: `progress-track${mini ? " progress-mini" : ""}`,
      role: "progressbar",
      "aria-valuemin": "0",
      "aria-valuemax": String(total),
      "aria-valuenow": String(done),
      "aria-label": `${pct}% terminé`,
    },
    el("div", { class: "progress-fill", style: `width:${pct}%` }),
  );
}

function menuItem(iconName, label, onClick, { danger = false } = {}) {
  return el(
    "button",
    {
      class: `menu-item${danger ? " danger" : ""}`,
      type: "button",
      onclick: onClick,
    },
    icon(iconName),
    el("span", { text: label }),
  );
}

function sectionCard(title, content, { description, actions } = {}) {
  return el(
    "section",
    { class: "card section-card" },
    title
      ? el(
          "div",
          { class: "section-head" },
          el(
            "div",
            {},
            el("h2", { text: title }),
            description ? el("p", { text: description }) : null,
          ),
          actions || null,
        )
      : null,
    content,
  );
}

function submitButton(form) {
  const external = form.id
    ? document.querySelector(`button[type="submit"][form="${form.id}"]`)
    : null;
  return external || form.querySelector('button[type="submit"]');
}

function inlineError(message) {
  return el("p", { class: "form-error", role: "alert", text: message });
}

function avatar(name, size = "normal") {
  return el(
    "span",
    { class: `avatar avatar-${size}`, "aria-hidden": "true", text: initials(name) },
  );
}

function roleBadge(role) {
  const tone =
    role === "owner" ? "owner" : role === "admin" ? "admin" : "member";
  return badge(ROLE_LABELS[role] || role, tone);
}

/* ------------------------------------------------------------------ */
/* Gestion des erreurs et de la session                                */
/* ------------------------------------------------------------------ */

function markOffline() {
  state.online = false;
  updateSyncUI();
  updateOfflineBar();
}

function handleError(error, { quiet = false } = {}) {
  if (!error) return;
  if (error.status === 401) {
    expireSession();
    return;
  }
  if (error.status === 0) {
    markOffline();
  }
  if (!quiet) {
    toast(
      error.message || "Une erreur est survenue. Réessayez.",
      { type: "error" },
    );
  }
}

function resetAppState() {
  state.session = null;
  state.households = [];
  state.householdId = null;
  state.household = null;
  state.lists = [];
  state.listsLoaded = false;
  state.currentListId = null;
  state.list = null;
  state.items = [];
  state.members = [];
  state.invitations = [];
  state.stats = null;
  state.activity = [];
  state.connectedHouseholdId = null;
  state.meLoaded = false;
}

function expireSession() {
  if (state.expiring) return;
  state.expiring = true;
  disconnectRealtime();
  setSession(null);
  resetAppState();
  toast("Votre session a expiré. Reconnectez-vous.", { type: "error" });
  go("#/login", { replace: true });
  state.expiring = false;
}

function logout() {
  disconnectRealtime();
  resetLocalState();
  resetAppState();
  setPendingInvite(null);
  go("#/login", { replace: true });
  toast("Vous êtes déconnecté.", { type: "info" });
}

function applyMe(data) {
  state.session = {
    ...(state.session || {}),
    user: data.user,
    households: data.households,
  };
  state.households = data.households;
  state.meLoaded = true;
  setSession(state.session);
  ensureHousehold();
}

async function refreshMe({ silent = false } = {}) {
  try {
    const { data, stale } = await get("/api/auth/me");
    applyMe(data);
    if (stale) markOffline();
    else updateSyncUI();
    return data;
  } catch (error) {
    if (error.status === 401) {
      expireSession();
      return null;
    }
    if (!silent) handleError(error, { quiet: true });
    state.meLoaded = true;
    return null;
  }
}

function ensureHousehold() {
  if (!state.households.length) {
    state.householdId = null;
    state.household = null;
    return;
  }
  const household =
    state.households.find((entry) => entry.id === state.householdId) ||
    state.households[0];
  const changed = state.householdId !== household.id;
  state.householdId = household.id;
  state.household = household;
  localStorage.setItem(HOUSEHOLD_KEY, household.id);
  if (changed) {
    state.lists = [];
    state.listsLoaded = false;
    state.currentListId = null;
    state.list = null;
    state.items = [];
    state.listsError = null;
  }
  if (state.connectedHouseholdId !== household.id) {
    state.connectedHouseholdId = household.id;
    connectForHousehold();
  }
}

function switchHousehold(id) {
  if (id === state.householdId) return;
  state.householdId = id;
  const household = state.households.find((entry) => entry.id === id);
  if (household) state.household = household;
  localStorage.setItem(HOUSEHOLD_KEY, id);
  state.lists = [];
  state.listsLoaded = false;
  state.list = null;
  state.items = [];
  state.currentListId = null;
  state.connectedHouseholdId = null;
  ensureHousehold();
  go("#/app", { replace: false });
}

/* ------------------------------------------------------------------ */
/* Chargement des données                                              */
/* ------------------------------------------------------------------ */

async function loadLists({ silent = false } = {}) {
  if (!state.householdId) return;
  try {
    const { data, stale } = await get(
      `/api/households/${state.householdId}/lists`,
    );
    state.lists = Array.isArray(data.lists) ? data.lists : [];
    state.listsLoaded = true;
    state.listsError = null;
    if (stale) markOffline();
    else updateSyncUI();
  } catch (error) {
    state.listsError = error.message;
    if (!silent) handleError(error, { quiet: true });
  }
}

async function openList(id) {
  state.currentListId = id;
  state.view = "lists";
  state.loadingList = true;
  render();
  try {
    const { data, stale } = await get(`/api/lists/${id}`);
    state.list = data.list;
    state.items = Array.isArray(data.items) ? data.items : [];
    state.role = data.role || "member";
    if (stale) markOffline();
    localStorage.setItem(lastListKey(), id);
    if (!state.listsLoaded) await loadLists({ silent: true });
  } catch (error) {
    state.list = null;
    state.items = [];
    if (error.status === 404) {
      toast("Cette liste n'existe plus.", { type: "error" });
      state.loadingList = false;
      go("#/app", { replace: true });
      return;
    }
    handleError(error, { quiet: true });
    if (error.status === 0) {
      state.listsError = "Liste indisponible hors-ligne.";
    }
  } finally {
    state.loadingList = false;
    if (state.view === "lists") render();
  }
}

async function loadStats({ silent = false } = {}) {
  if (!state.householdId) return;
  state.statsLoading = true;
  if (!silent) render();
  try {
    const [stats, activity] = await Promise.all([
      get(`/api/households/${state.householdId}/stats`),
      get(`/api/households/${state.householdId}/activity?limit=25`),
    ]);
    state.stats = stats.data.stats;
    state.activity = activity.data.activity;
    if (stats.stale || activity.stale) markOffline();
    else updateSyncUI();
  } catch (error) {
    handleError(error);
  } finally {
    state.statsLoading = false;
    if (state.view === "stats") render();
  }
}

async function loadMembers({ silent = false } = {}) {
  if (!state.householdId) return;
  state.membersLoading = true;
  if (!silent) render();
  try {
    const members = await get(
      `/api/households/${state.householdId}/members`,
    );
    state.members = members.data.members;
    if (canAdmin()) {
      try {
        const invitations = await get(
          `/api/households/${state.householdId}/invitations`,
        );
        state.invitations = invitations.data.invitations;
      } catch (error) {
        if (error.status !== 403) throw error;
        state.invitations = [];
      }
    } else {
      state.invitations = [];
    }
    if (members.stale) markOffline();
    else updateSyncUI();
  } catch (error) {
    handleError(error);
  } finally {
    state.membersLoading = false;
    if (state.view === "members") render();
  }
}

/* ------------------------------------------------------------------ */
/* Temps réel et synchronisation                                       */
/* ------------------------------------------------------------------ */

const onRealtimeChange = debounce(async (message) => {
  if (!message || message.householdId !== state.householdId) return;
  if (isModalOpen()) {
    state.pendingRefresh = true;
    return;
  }
  await refreshCurrent({ silent: true });
}, 350);

function connectForHousehold() {
  if (!state.householdId || !state.session) return;
  connectRealtime(state.householdId, {
    onChange: onRealtimeChange,
    onStatus: (status) => {
      state.realtime = status;
      updateSyncUI();
    },
  });
}

async function refreshCurrent({ silent = true } = {}) {
  if (!state.session || !state.householdId) return;
  if (state.view === "stats") {
    await loadStats({ silent });
    return;
  }
  if (state.view === "members") {
    await loadMembers({ silent });
    return;
  }
  if (state.view === "lists") {
    await loadLists({ silent });
    if (state.currentListId && state.list) {
      try {
        const { data, stale } = await get(
          `/api/lists/${state.currentListId}`,
        );
        state.list = data.list;
        state.items = Array.isArray(data.items) ? data.items : [];
        state.role = data.role || state.role;
        if (stale) markOffline();
        else updateSyncUI();
      } catch (error) {
        if (error.status === 404) {
          state.list = null;
          state.items = [];
        } else {
          handleError(error, { quiet: true });
        }
      }
    }
    render();
  }
}

async function flushAndRefresh({ announce = true } = {}) {
  if (!state.session) return;
  const result = await flushOutbox();
  if (result.sent && announce) {
    toast(
      `${result.sent} modification${result.sent > 1 ? "s" : ""} synchronisée${result.sent > 1 ? "s" : ""}.`,
      { type: "success" },
    );
  }
  if (result.dropped && announce) {
    toast(
      `${result.dropped} modification(s) n'ont pas pu être appliquées.`,
      { type: "warning" },
    );
  }
  if (result.failed) {
    markOffline();
    return;
  }
  await refreshMe({ silent: true });
  await refreshCurrent({ silent: true });
  updateSyncUI();
  updateOfflineBar();
}

async function retryConnection() {
  toast("Nouvelle tentative de connexion…", { type: "info", duration: 2000 });
  const result = await health();
  if (!result.ok) {
    markOffline();
    toast("Le serveur reste injoignable.", { type: "error" });
    return;
  }
  state.online = true;
  if (state.session) {
    reconnectRealtime();
    await flushAndRefresh();
  }
  updateSyncUI();
  updateOfflineBar();
  render();
  toast("Connexion rétablie.", { type: "success" });
}

function updateSyncUI() {
  const node = document.querySelector("[data-sync]");
  if (!node) return;
  const offline = !navigator.onLine || !serverReachable();
  const pending = outboxCount();
  let tone;
  let label;
  if (!navigator.onLine) {
    tone = "offline";
    label = pending ? `${pending} en attente` : "Hors ligne";
  } else if (offline) {
    tone = "offline";
    label = pending ? `Serveur indisponible · ${pending}` : "Serveur indisponible";
  } else if (state.realtime === "online") {
    tone = "online";
    label = pending ? `${pending} en attente` : "Synchronisé";
  } else if (state.realtime === "connecting") {
    tone = "wait";
    label = "Connexion…";
  } else {
    tone = "wait";
    label = pending ? `${pending} en attente` : "Synchronisation…";
  }
  node.className = `sync-pill sync-${tone}`;
  node.replaceChildren(
    icon(tone === "offline" ? "cloudOff" : "cloud"),
    el("span", { text: label }),
  );
  node.title =
    tone === "offline"
      ? "Les modifications sont conservées sur cet appareil et seront synchronisées au retour du serveur."
      : "Synchronisé avec le serveur.";
}

function updateOfflineBar() {
  const root = document.getElementById("offline-bar-root");
  if (!root) return;
  if (!state.session) {
    if (navigator.onLine && serverReachable()) {
      root.replaceChildren();
      return;
    }
  }
  if (!isOffline()) {
    root.replaceChildren();
    return;
  }
  const pending = outboxCount();
  root.replaceChildren(
    el(
      "div",
      { class: "offline-bar", role: "status" },
      icon("cloudOff"),
      el("span", {
        text: navigator.onLine
          ? pending
            ? `Serveur indisponible — ${pending} modification(s) conservée(s) sur cet appareil.`
            : "Serveur indisponible — données enregistrées affichées."
          : pending
            ? `Hors ligne — ${pending} modification(s) conservée(s).`
            : "Hors ligne — données enregistrées affichées.",
      }),
      el(
        "button",
        {
          class: "button small ghost",
          type: "button",
          onclick: retryConnection,
        },
        "Réessayer",
      ),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Cache et mises à jour optimistes                                    */
/* ------------------------------------------------------------------ */

function cacheListsCache() {
  const userId = getCurrentUserId();
  if (!userId || !state.householdId) return;
  cacheSet(userId, `/api/households/${state.householdId}/lists`, {
    lists: state.lists,
  });
}

function cacheCurrentList() {
  const userId = getCurrentUserId();
  if (!userId || !state.list) return;
  cacheSet(userId, `/api/lists/${state.list.id}`, {
    list: state.list,
    items: state.items,
    role: state.role,
  });
  const summary = state.lists.find((entry) => entry.id === state.list.id);
  if (summary) {
    summary.itemCount = state.items.length;
    summary.doneCount = state.items.filter((item) => item.done).length;
    summary.updatedAt = state.list.updatedAt || summary.updatedAt;
  }
  cacheListsCache();
}

function seedListCache(list, items, role) {
  const userId = getCurrentUserId();
  if (!userId) return;
  cacheSet(userId, `/api/lists/${list.id}`, { list, items, role });
}

function syncListSummary() {
  if (!state.list) return;
  const summary = state.lists.find((entry) => entry.id === state.list.id);
  if (summary) {
    summary.name = state.list.name;
    summary.store = state.list.store;
    summary.status = state.list.status;
    summary.updatedAt = state.list.updatedAt;
    summary.itemCount = state.items.length;
    summary.doneCount = state.items.filter((item) => item.done).length;
  }
  cacheCurrentList();
}

function updateCachedListField(listId, patch) {
  const userId = getCurrentUserId();
  if (!userId || !state.householdId) return;
  const hit = cacheGet(
    userId,
    `/api/households/${state.householdId}/lists`,
  );
  if (!hit) return;
  const lists = hit.data?.lists;
  if (!Array.isArray(lists)) return;
  const entry = lists.find((item) => item.id === listId);
  if (entry) Object.assign(entry, patch);
  cacheSet(userId, `/api/households/${state.householdId}/lists`, {
    lists,
  });
}

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

function go(hash, { replace = false } = {}) {
  if (replace) {
    if (window.location.hash === hash) {
      handleRoute();
    } else {
      history.replaceState(null, "", hash);
      handleRoute();
    }
    return;
  }
  if (window.location.hash === hash) {
    handleRoute();
  } else {
    window.location.hash = hash;
  }
}

function inviteUrl(token) {
  const url = new URL(window.location.href);
  url.hash = `#/invite/${encodeURIComponent(token)}`;
  return url.toString();
}

async function handleRoute() {
  const hash = window.location.hash || "#/";
  const inviteMatch = hash.match(/^#\/invite\/([^/?#]+)$/);
  if (inviteMatch) {
    await showInvite(decodeURIComponent(inviteMatch[1]));
    return;
  }

  if (!state.session) {
    state.view = hash === "#/register" ? "register" : "login";
    render();
    return;
  }

  if (hash === "#/login" || hash === "#/register") {
    go("#/app", { replace: true });
    return;
  }

  if (!state.households.length) {
    if (!state.meLoaded) await refreshMe({ silent: true });
    if (state.households.length) {
      ensureHousehold();
    } else {
      state.view = "onboarding";
      render();
      return;
    }
  }

  ensureHousehold();

  if (hash === "#/app" || hash === "#/app/" || hash === "#/app/lists") {
    state.view = "lists";
    if (!state.listsLoaded) {
      state.loadingList = true;
      render();
      await loadLists();
      state.loadingList = false;
    }
    if (!state.lists.length) {
      state.currentListId = null;
      state.list = null;
      state.items = [];
      render();
      return;
    }
    const active = state.lists.filter((entry) => entry.status === "active");
    const preferred =
      localStorage.getItem(lastListKey()) || state.currentListId;
    const target =
      active.find((entry) => entry.id === preferred) ||
      active[0] ||
      state.lists[0];
    go(`#/app/list/${target.id}`, { replace: true });
    return;
  }

  const listMatch = hash.match(/^#\/app\/list\/([^/?#]+)$/);
  if (listMatch) {
    await openList(decodeURIComponent(listMatch[1]));
    return;
  }

  if (hash === "#/app/stats") {
    state.view = "stats";
    render();
    await loadStats();
    return;
  }

  if (hash === "#/app/members") {
    state.view = "members";
    render();
    await loadMembers();
    return;
  }

  if (hash === "#/app/settings") {
    state.view = "settings";
    render();
    return;
  }

  go("#/app", { replace: true });
}

async function showInvite(token) {
  state.view = "invite";
  state.inviteToken = token;
  state.inviteError = null;
  setPendingInvite(token);
  if (state.invitePreview?.token !== token) {
    try {
      const { data } = await get(`/api/invitations/${token}`, {
        cache: false,
      });
      state.invitePreview = { ...data.invitation, token };
    } catch (error) {
      state.inviteError = error.message;
      state.invitePreview = null;
    }
  }
  render();
}

/* ------------------------------------------------------------------ */
/* Démarrage                                                           */
/* ------------------------------------------------------------------ */

function wireGlobalEvents() {
  window.addEventListener("hashchange", () => {
    handleRoute();
  });

  window.addEventListener("online", () => {
    state.online = true;
    reconnectRealtime();
    flushAndRefresh();
    updateOfflineBar();
  });

  window.addEventListener("offline", () => {
    state.online = false;
    updateSyncUI();
    updateOfflineBar();
  });

  window.addEventListener("mes:outbox", () => {
    updateSyncUI();
    updateOfflineBar();
  });

  window.addEventListener("mes:outbox-flushed", () => {
    updateSyncUI();
    updateOfflineBar();
  });

  window.addEventListener("mes:unauthorized", () => {
    if (state.session) expireSession();
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    updateInstallButton();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state.session) {
      if (navigator.onLine && outboxCount()) flushAndRefresh();
    }
  });

  setInterval(() => {
    if (!state.session || !navigator.onLine) return;
    if (isModalOpen()) return;
    if (realtimeStatus() !== "online") refreshCurrent({ silent: true });
  }, 30000);
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol === "file:") return;
  const configured = window.MES_CONFIG?.buildVersion || "dev";
  const version = String(configured).replace(/[^a-zA-Z0-9._-]/g, "") || "dev";
  try {
    await navigator.serviceWorker.register(`sw.js?v=${version}`, {
      scope: "./",
    });
  } catch (error) {
    console.warn("[pwa] service worker non enregistré", error);
  }
}

async function boot() {
  wireGlobalEvents();
  registerServiceWorker();

  const saved = getSession();
  if (saved) {
    setSession(saved);
    state.session = saved;
    state.households = saved.households || [];
    state.householdId = storedHouseholdId();
  }

  updateOfflineBar();
  try {
    await handleRoute();
  } finally {
    document.getElementById("boot-splash")?.remove();
  }

  if (!saved) return;

  flushOutbox()
    .then(() => refreshMe({ silent: true }))
    .then(() => {
      if (!state.session) return;
      if (!state.households.length) {
        state.view = "onboarding";
        render();
        return;
      }
      ensureHousehold();
      if (state.view === "onboarding") {
        go("#/app", { replace: true });
        return;
      }
      return refreshCurrent({ silent: true });
    })
    .catch(() => {
      markOffline();
    });
}

/* ------------------------------------------------------------------ */
/* Rendu global                                                        */
/* ------------------------------------------------------------------ */

function render() {
  const active = document.activeElement;
  const focusId =
    active instanceof HTMLElement && !isModalOpen() ? active.id : null;
  const selection =
    active && typeof active.selectionStart === "number"
      ? [active.selectionStart, active.selectionEnd]
      : null;
  const activeValue =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement
      ? active.value
      : null;
  const scrollY = window.scrollY;

  let view;
  if (!state.session) {
    view = renderAuth();
  } else if (state.view === "invite") {
    view = renderInvite();
  } else if (state.view === "onboarding") {
    view = renderOnboarding();
  } else {
    view = renderShell();
  }
  appRoot.replaceChildren(view);

  if (focusId) {
    const next = document.getElementById(focusId);
    if (next instanceof HTMLElement) {
      if (
        activeValue !== null &&
        "value" in next &&
        !next.value &&
        activeValue
      ) {
        next.value = activeValue;
      }
      next.focus({ preventScroll: true });
      if (selection && typeof next.setSelectionRange === "function") {
        try {
          next.setSelectionRange(selection[0], selection[1]);
        } catch {
          // certains types de champs ne supportent pas la sélection
        }
      }
    }
  }
  window.scrollTo(0, scrollY);
  updateSyncUI();
  updateOfflineBar();
  updateInstallButton();

  if (state.pendingRefresh && !isModalOpen()) {
    state.pendingRefresh = false;
    refreshCurrent({ silent: true });
  }
}

function brandMark() {
  return el(
    "a",
    { class: "brand", href: "#/app", "aria-label": "Ma Liste — accueil" },
    el("span", { class: "brand-logo" }, icon("cart")),
    el(
      "span",
      { class: "brand-text" },
      el("strong", { text: "Ma Liste" }),
      el("small", { text: "Courses en famille" }),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Authentification                                                    */
/* ------------------------------------------------------------------ */

function inviteBanner() {
  if (!state.inviteToken) return null;
  const preview = state.invitePreview;
  if (state.inviteError) {
    return el(
      "div",
      { class: "invite-banner invite-banner-error" },
      icon("invite"),
      el("p", {
        text: `Invitation indisponible : ${state.inviteError}`,
      }),
    );
  }
  if (!preview) {
    return el(
      "div",
      { class: "invite-banner" },
      icon("invite"),
      el("p", { text: "Invitation en cours de vérification…" }),
    );
  }
  if (!preview.valid) {
    return el(
      "div",
      { class: "invite-banner invite-banner-error" },
      icon("invite"),
      el("p", {
        text: preview.accepted
          ? "Cette invitation a déjà été utilisée."
          : "Cette invitation a expiré.",
      }),
    );
  }
  return el(
    "div",
    { class: "invite-banner" },
    icon("invite"),
    el(
      "div",
      {},
      el("strong", { text: `Invitation à rejoindre « ${preview.householdName} »` }),
      el("p", {
        text: `${preview.inviterName} vous invite en tant que ${ROLE_LABELS[preview.role] || preview.role}. Connectez-vous pour accepter.`,
      }),
    ),
  );
}

function renderAuth() {
  const registering = state.view === "register";
  const online = !isOffline();

  const nameInput = el("input", {
    id: "auth-name",
    name: "name",
    type: "text",
    autocomplete: "name",
    placeholder: "Ex. Camille Martin",
    minlength: "2",
    maxlength: "60",
    required: true,
  });
  const emailInput = el("input", {
    id: "auth-email",
    name: "email",
    type: "email",
    autocomplete: "email",
    placeholder: "vous@exemple.fr",
    required: true,
  });
  const passwordInput = el("input", {
    id: "auth-password",
    name: "password",
    type: "password",
    autocomplete: registering ? "new-password" : "current-password",
    placeholder: registering ? "8 caractères minimum" : "Votre mot de passe",
    minlength: registering ? "8" : undefined,
    required: true,
  });
  const confirmInput = el("input", {
    id: "auth-confirm",
    name: "confirm",
    type: "password",
    autocomplete: "new-password",
    placeholder: "Confirmez le mot de passe",
    minlength: "8",
    required: true,
  });

  const submit = button(registering ? "Créer mon compte" : "Se connecter", {
    type: "submit",
    iconName: registering ? "sparkles" : "arrowLeft",
    className: "auth-submit",
  });

  const form = el(
    "form",
    {
      class: "form-stack auth-form",
      onsubmit: async (event) => {
        event.preventDefault();
        const errorNode = form.querySelector(".form-error");
        errorNode?.remove();
        submit.disabled = true;
        try {
          if (registering && passwordInput.value !== confirmInput.value) {
            throw Object.assign(new Error("Les deux mots de passe ne correspondent pas."), {
              status: 400,
            });
          }
          const payload = registering
            ? {
                displayName: nameInput.value,
                email: emailInput.value,
                password: passwordInput.value,
              }
            : {
                email: emailInput.value,
                password: passwordInput.value,
              };
          const { data } = await send(
            "POST",
            registering ? "/api/auth/register" : "/api/auth/login",
            payload,
            { queue: false },
          );
          await completeAuth(data);
        } catch (error) {
          if (error.status === 0) markOffline();
          form.append(inlineError(error.message || "Connexion impossible."));
          submit.disabled = false;
        }
      },
    },
    inviteBanner(),
    registering
      ? field("Votre nom", nameInput, "Il sera affiché aux autres membres du foyer.")
      : null,
    field("Adresse e-mail", emailInput),
    field(
      "Mot de passe",
      passwordInput,
      registering ? "Au moins 8 caractères." : null,
    ),
    registering ? field("Confirmer le mot de passe", confirmInput) : null,
    submit,
  );

  const features = [
    ["users", "Toute la famille", "Plusieurs comptes, des rôles et des listes partagées."],
    ["cloud", "Synchro temps réel", "Les cases cochées apparaissent instantanément chez les autres."],
    ["cloudOff", "Hors-ligne", "Continuez vos courses même sans réseau, tout se synchronise ensuite."],
  ];

  return el(
    "div",
    { class: "auth-page" },
    el(
      "section",
      { class: "auth-hero" },
      brandMark(),
      el("p", { class: "eyebrow", text: "LE QUOTIDIEN PARTAGÉ" }),
      el("h1", {}, "Les courses,", el("br"), "sans rien oublier."),
      el("p", {
        class: "auth-tagline",
        text: "Une liste commune, mise à jour en direct par toute la famille. Sur ordinateur comme sur mobile.",
      }),
      el(
        "ul",
        { class: "feature-list" },
        features.map(([iconName, title, text]) =>
          el(
            "li",
            {},
            el("span", { class: "feature-icon" }, icon(iconName)),
            el(
              "div",
              {},
              el("strong", { text: title }),
              el("span", { text }),
            ),
          ),
        ),
      ),
      el(
        "div",
        { class: "auth-hero-foot" },
        el("span", {
          class: "status-dot",
          style: online
            ? "background:#9fce7e"
            : "background:#f0b072",
        }),
        el("span", {
          text: online
            ? "Serveur connecté"
            : "Serveur injoignable — vérifiez l'URL du serveur",
        }),
      ),
    ),
    el(
      "section",
      { class: "auth-card card" },
      el(
        "div",
        { class: "auth-card-head" },
        el("h2", {
          text: registering ? "Créer un compte" : "Bon retour parmi nous",
        }),
        el("p", {
          text: registering
            ? "Quelques secondes suffisent pour commencer."
            : "Connectez-vous pour retrouver vos listes.",
        }),
      ),
      form,
      el(
        "p",
        { class: "auth-switch" },
        registering ? "Déjà un compte ? " : "Pas encore de compte ? ",
        el("a", {
          href: registering ? "#/login" : "#/register",
          text: registering ? "Se connecter" : "Créer un compte",
        }),
      ),
      el(
        "div",
        { class: "auth-links" },
        el(
          "button",
          {
            class: "text-button",
            type: "button",
            onclick: openServerSettings,
          },
          icon("settings"),
          "Configurer le serveur",
        ),
        el(
          "button",
          {
            class: "text-button",
            type: "button",
            onclick: () =>
              modal({
                title: "À propos",
                body: el(
                  "div",
                  { class: "prose" },
                  el("p", {
                    text: "Ma Liste est une application de courses partagée, pensée pour une famille. Les données sont hébergées sur votre propre serveur.",
                  }),
                  el("p", {
                    text: "Elle fonctionne hors-ligne et se synchronise automatiquement au retour du réseau.",
                  }),
                  el("p", {
                    text: "Version du client : " + appVersion(),
                  }),
                ),
              }),
          },
          icon("sparkles"),
          "À propos",
        ),
      ),
    ),
  );
}

async function completeAuth(payload) {
  setSession(payload);
  state.session = {
    token: payload.token,
    user: payload.user,
    households: payload.households,
  };
  state.households = payload.households || [];
  state.meLoaded = true;
  ensureHousehold();

  const token = state.inviteToken || pendingInviteToken();
  if (token) {
    if (state.invitePreview && !state.invitePreview.valid) {
      setPendingInvite(null);
      state.inviteToken = null;
      toast(
        state.invitePreview.accepted
          ? "Cette invitation a déjà été utilisée."
          : "Cette invitation a expiré.",
        { type: "warning" },
      );
    } else {
      await acceptInvite(token, { auto: true });
      return;
    }
  }
  if (!state.households.length) {
    state.view = "onboarding";
    render();
    return;
  }
  go("#/app", { replace: true });
  flushOutbox()
    .then((result) => {
      if (result.sent) refreshCurrent({ silent: true });
    })
    .catch(() => {});
}

async function acceptInvite(token, { auto = false } = {}) {
  try {
    const { data } = await send(
      "POST",
      `/api/invitations/${encodeURIComponent(token)}/accept`,
      undefined,
      { queue: false },
    );
    setPendingInvite(null);
    state.inviteToken = null;
    state.invitePreview = null;
    state.inviteError = null;
    toast(`Bienvenue dans « ${data.household.name} » !`, { type: "success" });
    await refreshMe({ silent: true });
    state.householdId = data.household.id;
    ensureHousehold();
    go("#/app", { replace: true });
  } catch (error) {
    if (error.status === 401) {
      expireSession();
      return;
    }
    state.inviteError = error.message;
    if (auto) {
      render();
    } else {
      handleError(error);
    }
  }
}

function renderInvite() {
  if (!state.session) return renderAuth();

  const preview = state.invitePreview;
  let content;
  if (state.inviteError) {
    content = emptyState({
      iconName: "invite",
      title: "Invitation indisponible",
      text: state.inviteError,
      action: button("Retour à mes listes", {
        variant: "primary",
        onClick: () => {
          setPendingInvite(null);
          go("#/app", { replace: true });
        },
      }),
    });
  } else if (!preview) {
    content = spinner("Vérification de l'invitation…");
  } else if (!preview.valid) {
    content = emptyState({
      iconName: "invite",
      title: preview.accepted
        ? "Invitation déjà utilisée"
        : "Invitation expirée",
      text: "Demandez un nouveau lien à un administrateur du foyer.",
      action: button("Retour à mes listes", {
        variant: "primary",
        onClick: () => {
          setPendingInvite(null);
          go("#/app", { replace: true });
        },
      }),
    });
  } else {
    content = el(
      "div",
      { class: "invite-page-card" },
      el("div", { class: "invite-page-icon" }, icon("invite")),
      el("p", { class: "eyebrow", text: "INVITATION" }),
      el("h1", { text: `Rejoindre « ${preview.householdName} »` }),
      el("p", {
        class: "muted",
        text: `${preview.inviterName} vous invite à partager les listes de courses du foyer en tant que ${ROLE_LABELS[preview.role] || preview.role}.`,
      }),
      el(
        "div",
        { class: "invite-page-actions" },
        button("Rejoindre le foyer", {
          iconName: "check",
          onClick: () =>
            acceptInvite(preview.token || state.inviteToken),
        }),
        button("Plus tard", {
          variant: "ghost",
          onClick: () => {
            setPendingInvite(null);
            go("#/app", { replace: true });
          },
        }),
      ),
    );
  }

  return el(
    "div",
    { class: "centered-page" },
    el(
      "div",
      { class: "centered-topbar" },
      brandMark(),
      el(
        "div",
        { class: "account-chip" },
        avatar(state.session.user.displayName, "small"),
        el("span", { text: state.session.user.displayName }),
        el(
          "button",
          { class: "text-button", type: "button", onclick: logout },
          icon("logout"),
          "Se déconnecter",
        ),
      ),
    ),
    el("main", { class: "centered-card card" }, content),
  );
}

/* ------------------------------------------------------------------ */
/* Première configuration (aucun foyer)                                */
/* ------------------------------------------------------------------ */

function renderOnboarding() {
  const nameInput = el("input", {
    id: "household-name",
    placeholder: "Ex. Foyer Martin",
    maxlength: "80",
    required: true,
  });
  const createForm = el(
    "form",
    {
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(createForm);
        submit.disabled = true;
        createForm.querySelector(".form-error")?.remove();
        try {
          const { data } = await send(
            "POST",
            "/api/households",
            { name: nameInput.value },
            { queue: false },
          );
          await refreshMe({ silent: true });
          state.householdId = data.household.id;
          ensureHousehold();
          toast(`Foyer « ${data.household.name} » créé.`, { type: "success" });
          go("#/app", { replace: true });
        } catch (error) {
          createForm.append(inlineError(error.message));
          submit.disabled = false;
        }
      },
    },
    field("Nom du foyer", nameInput, "Vous pourrez le modifier plus tard."),
    button("Créer mon foyer", {
      type: "submit",
      iconName: "plus",
    }),
  );

  const inviteInput = el("input", {
    id: "invite-code",
    placeholder: "Collez le lien ou le code d'invitation",
  });
  const joinForm = el(
    "form",
    {
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(joinForm);
        submit.disabled = true;
        joinForm.querySelector(".form-error")?.remove();
        try {
          const raw = inviteInput.value.trim();
          const match = raw.match(/#\/invite\/([^/?#\s]+)/);
          const token = match ? decodeURIComponent(match[1]) : raw;
          if (!token) throw new Error("Saisissez un lien ou un code d'invitation.");
          await acceptInvite(token, { auto: false });
        } catch (error) {
          joinForm.append(inlineError(error.message));
          submit.disabled = false;
        }
      },
    },
    field("Lien d'invitation", inviteInput),
    button("Rejoindre le foyer", {
      type: "submit",
      variant: "secondary",
      iconName: "invite",
    }),
  );

  return el(
    "div",
    { class: "centered-page" },
    el(
      "div",
      { class: "centered-topbar" },
      brandMark(),
      el(
        "div",
        { class: "account-chip" },
        avatar(state.session.user.displayName, "small"),
        el("span", { text: state.session.user.displayName }),
        el(
          "button",
          { class: "text-button", type: "button", onclick: logout },
          icon("logout"),
          "Se déconnecter",
        ),
      ),
    ),
    el(
      "main",
      { class: "onboarding" },
      el(
        "div",
        { class: "onboarding-head" },
        el("p", { class: "eyebrow", text: "BIENVENUE" }),
        el("h1", { text: "Créez ou rejoignez votre foyer" }),
        el("p", {
          class: "muted",
          text: "Un foyer regroupe les membres et les listes de courses de la famille. Vous pouvez en créer plusieurs si besoin.",
        }),
      ),
      el(
        "div",
        { class: "onboarding-grid" },
        el(
          "section",
          { class: "card" },
          el("h2", { text: "Créer un foyer" }),
          el("p", {
            class: "muted",
            text: "Vous en serez le propriétaire et pourrez inviter votre famille.",
          }),
          createForm,
        ),
        el(
          "section",
          { class: "card" },
          el("h2", { text: "Rejoindre un foyer" }),
          el("p", {
            class: "muted",
            text: "Un proche vous a envoyé un lien d'invitation ? Collez-le ici.",
          }),
          joinForm,
        ),
      ),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Coque principale                                                    */
/* ------------------------------------------------------------------ */

function renderShell() {
  return el(
    "div",
    { class: "shell" },
    renderTopbar(),
    renderTabs(),
    el(
      "div",
      { class: `shell-body${state.view === "lists" ? "" : " shell-body-full"}` },
      state.view === "lists" ? renderSidebar() : null,
      el("main", { class: "content" }, renderContent()),
    ),
  );
}

function renderTopbar() {
  const households = state.households;
  const select =
    households.length > 1
      ? el(
          "select",
          {
            class: "household-select",
            "aria-label": "Changer de foyer",
            onchange: (event) => switchHousehold(event.target.value),
          },
          households.map((household) =>
            el(
              "option",
              {
                value: household.id,
                selected: household.id === state.householdId,
              },
              household.name,
            ),
          ),
        )
      : el(
          "span",
          { class: "household-chip" },
          icon("users"),
          el("span", { text: state.household?.name || "Mon foyer" }),
        );

  return el(
    "header",
    { class: "topbar" },
    el("div", { class: "topbar-left" }, brandMark(), select),
    el(
      "div",
      { class: "topbar-right" },
      el("span", { class: "sync-pill", "data-sync": "" }),
      el(
        "details",
        { class: "user-menu" },
        el(
          "summary",
          { class: "user-summary", "aria-label": "Menu du compte" },
          avatar(state.session.user.displayName, "small"),
          el("span", {
            class: "user-name",
            text: state.session.user.displayName,
          }),
          icon("chevron"),
        ),
        el(
          "div",
          { class: "menu-panel user-panel" },
          el(
            "div",
            { class: "user-panel-head" },
            avatar(state.session.user.displayName),
            el(
              "div",
              {},
              el("strong", { text: state.session.user.displayName }),
              el("span", { text: state.session.user.email }),
              roleBadge(currentRole()),
            ),
          ),
          el("hr"),
          el("a", { class: "menu-item", href: "#/app/settings" }, icon("settings"), el("span", { text: "Réglages" })),
          el(
            "button",
            { class: "menu-item", type: "button", onclick: installApp },
            icon("share"),
            el("span", { text: "Installer l'application" }),
          ),
          el("hr"),
          el(
            "button",
            {
              class: "menu-item danger",
              type: "button",
              onclick: logout,
            },
            icon("logout"),
            el("span", { text: "Se déconnecter" }),
          ),
        ),
      ),
    ),
  );
}

function renderTabs() {
  const tabs = [
    ["lists", "Mes listes", "list", "#/app"],
    ["stats", "Statistiques", "chart", "#/app/stats"],
    ["members", "Famille", "users", "#/app/members"],
    ["settings", "Réglages", "settings", "#/app/settings"],
  ];
  return el(
    "nav",
    { class: "tabs", "aria-label": "Navigation principale" },
    tabs.map(([key, label, iconName, href]) =>
      el(
        "a",
        {
          class: `tab${state.view === key ? " active" : ""}`,
          href,
          "aria-current": state.view === key ? "page" : undefined,
        },
        icon(iconName),
        el("span", { text: label }),
      ),
    ),
  );
}

function renderContent() {
  switch (state.view) {
    case "lists":
      return renderList();
    case "stats":
      return renderStats();
    case "members":
      return renderMembers();
    case "settings":
      return renderSettings();
    default:
      return spinner();
  }
}

function renderSidebar() {
  const active = state.lists
    .filter((entry) => entry.status === "active")
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const archived = state.lists
    .filter((entry) => entry.status === "archived")
    .sort((a, b) => String(b.archivedAt || b.updatedAt).localeCompare(String(a.archivedAt || a.updatedAt)));

  const listLink = (list) => {
    const done = list.doneCount ?? 0;
    const total = list.itemCount ?? 0;
    return el(
      "a",
      {
        class: `list-link${list.id === state.currentListId ? " active" : ""}`,
        href: `#/app/list/${list.id}`,
      },
      el(
        "span",
        { class: "list-link-top" },
        el("strong", { text: list.name }),
        el("span", { class: "list-link-count", text: `${done}/${total}` }),
      ),
      list.store
        ? el("span", { class: "list-link-store" }, icon("store"), list.store)
        : null,
      progressBar(done, total, true),
    );
  };

  return el(
    "aside",
    { class: "sidebar" },
    el(
      "div",
      { class: "sidebar-head" },
      el(
        "div",
        {},
        el("h2", { text: "Mes listes" }),
        el("span", {
          class: "muted small",
          text: `${active.length} liste${active.length > 1 ? "s" : ""} en cours`,
        }),
      ),
      iconButton("plus", "Nouvelle liste", openNewListModal, "primary"),
    ),
    active.length
      ? el("div", { class: "list-links" }, active.map(listLink))
      : el("p", { class: "sidebar-empty", text: "Aucune liste active." }),
    archived.length
      ? el(
          "details",
          { class: "archive-block" },
          el(
            "summary",
            {},
            icon("archive"),
            el("span", { text: `Archives (${archived.length})` }),
            icon("chevron"),
          ),
          el("div", { class: "list-links" }, archived.map(listLink)),
        )
      : null,
    el(
      "div",
      { class: "sidebar-foot" },
      el(
        "span",
        { class: "sidebar-members" },
        icon("users"),
        el("span", {
          text: `${state.household?.memberCount || 1} membre${(state.household?.memberCount || 1) > 1 ? "s" : ""}`,
        }),
      ),
      canAdmin()
        ? el(
            "button",
            {
              class: "text-button",
              type: "button",
              onclick: openInviteModal,
            },
            icon("invite"),
            "Inviter",
          )
        : null,
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Vue liste                                                           */
/* ------------------------------------------------------------------ */

function renderList() {
  if (state.loadingList && !state.list) {
    return el("div", { class: "view" }, spinner("Chargement de la liste…"));
  }

  if (!state.list) {
    if (state.listsError) {
      return el(
        "div",
        { class: "view" },
        emptyState({
          iconName: "cloudOff",
          title: "Liste indisponible",
          text: state.listsError,
          action: button("Réessayer", {
            iconName: "refresh",
            onClick: () => {
              state.listsLoaded = false;
              go("#/app", { replace: true });
            },
          }),
        }),
      );
    }
    return el(
      "div",
      { class: "view" },
      emptyState({
        iconName: "cart",
        title: "Aucune liste pour le moment",
        text: "Créez une liste de courses pour commencer, puis partagez-la avec votre famille.",
        action: button("Créer une liste", {
          iconName: "plus",
          onClick: openNewListModal,
        }),
      }),
    );
  }

  const list = state.list;
  const archived = list.status === "archived";
  const total = state.items.length;
  const done = state.items.filter((item) => item.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return el(
    "div",
    { class: "view list-view" },
    el(
      "div",
      { class: "view-head" },
      el(
        "div",
        { class: "view-title" },
        el(
          "p",
          { class: "eyebrow" },
          list.store ? [icon("store"), list.store] : archived ? "LISTE ARCHIVÉE" : "LISTE DE COURSES",
        ),
        el("h1", { text: list.name }),
        el("p", {
          class: "muted small",
          text: `${total} article${total > 1 ? "s" : ""} · ${done} acheté${done > 1 ? "s" : ""} · mise à jour ${relativeTime(list.updatedAt)}`,
        }),
      ),
      el(
        "details",
        { class: "menu" },
        el(
          "summary",
          {
            class: "icon-button",
            "aria-label": "Actions de la liste",
            title: "Actions de la liste",
          },
          icon("menu"),
        ),
        el(
          "div",
          { class: "menu-panel" },
          menuItem("edit", "Renommer la liste", renameListDialog),
          menuItem("copyList", "Dupliquer la liste", duplicateList),
          archived
            ? menuItem("refresh", "Rouvrir la liste", reopenList)
            : menuItem("archive", "Archiver la liste", archiveList),
          el("hr"),
          menuItem("trash", "Supprimer la liste", deleteList, { danger: true }),
        ),
      ),
    ),

    archived
      ? el(
          "div",
          { class: "notice notice-archive" },
          icon("archive"),
          el(
            "div",
            {},
            el("strong", { text: "Cette liste est archivée." }),
            el("span", {
              text: "Elle est en lecture seule. Rouvrez-la pour ajouter ou modifier des articles.",
            }),
          ),
          button("Rouvrir", {
            variant: "secondary",
            iconName: "refresh",
            onClick: reopenList,
          }),
        )
      : null,

    el(
      "section",
      { class: `progress-card${archived ? " muted-card" : ""}` },
      el(
        "div",
        { class: "progress-summary" },
        el(
          "div",
          { class: "progress-count" },
          el("strong", { text: String(Math.max(total - done, 0)) }),
          el("span", {
            text: `article${total - done > 1 ? "s" : ""} restant${total - done > 1 ? "s" : ""}`,
          }),
        ),
        el(
          "div",
          { class: "progress-percent" },
          el("strong", { text: `${pct}%` }),
          el("span", { text: "terminé" }),
        ),
      ),
      progressBar(done, total),
    ),

    archived ? null : renderAddForm(),

    el(
      "div",
      { class: "filters" },
      el("span", { class: "filters-label", text: "Afficher" }),
      [
        ["all", "Tout", total],
        ["todo", "À acheter", total - done],
        ["done", "Achetés", done],
      ].map(([key, label, count]) =>
        el(
          "button",
          {
            class: `filter${state.filter === key ? " active" : ""}`,
            type: "button",
            "aria-pressed": state.filter === key ? "true" : "false",
            onclick: () => {
              state.filter = key;
              render();
            },
          },
          el("span", { text: label }),
          el("span", { class: "filter-count", text: String(count) }),
        ),
      ),
    ),

    renderItems(archived),

    el(
      "footer",
      { class: "list-footer" },
      done
        ? button(`Effacer les ${done} article${done > 1 ? "s" : ""} acheté${done > 1 ? "s" : ""}`, {
            variant: "ghost",
            iconName: "trash",
            onClick: clearDone,
          })
        : el("span", { class: "muted small", text: "Cochez les articles au fur et à mesure de vos achats." }),
      el("span", { class: "muted small" }, icon("users"), "Partagé avec le foyer"),
    ),
  );
}

function renderAddForm() {
  const nameInput = el("input", {
    id: "item-name",
    placeholder: "Ex. tomates, lait, pain…",
    autocomplete: "off",
    maxlength: "120",
    required: true,
    "aria-label": "Nom de l'article",
  });
  const categorySelect = el(
    "select",
    {
      id: "item-category",
      "aria-label": "Catégorie",
      onchange: (event) => {
        state.lastCategory = event.target.value;
      },
    },
    CATEGORIES.map((category) =>
      el(
        "option",
        { value: category, selected: category === state.lastCategory },
        category,
      ),
    ),
  );
  const quantityInput = el("input", {
    id: "item-quantity",
    class: "quantity-input",
    placeholder: "Quantité",
    autocomplete: "off",
    maxlength: "40",
    "aria-label": "Quantité",
  });
  const submit = button("Ajouter", {
    type: "submit",
    iconName: "plus",
    className: "add-submit",
  });
  const hint = el("p", {
    class: "form-hint-line",
    text: isOffline()
      ? "Hors-ligne : l'article sera conservé puis synchronisé automatiquement."
      : "Appuyez sur Entrée pour ajouter rapidement.",
  });

  const form = el(
    "form",
    {
      class: "add-card card",
      id: "add-item-form",
      onsubmit: async (event) => {
        event.preventDefault();
        const name = nameInput.value.trim();
        if (!name) {
          nameInput.focus();
          return;
        }
        submit.disabled = true;
        const category = categorySelect.value;
        const quantity = quantityInput.value.trim();
        nameInput.value = "";
        quantityInput.value = "";
        state.lastCategory = category;
        await addItem({ name, category, quantity });
        submit.disabled = false;
      },
    },
    el(
      "div",
      { class: "add-head" },
      el("h2", {}, "Ajouter un article ", el("span", { text: "· en quelques secondes" })),
      hint,
    ),
    el(
      "div",
      { class: "add-grid" },
      nameInput,
      categorySelect,
      quantityInput,
      submit,
    ),
  );
  return form;
}

function renderItems(archived) {
  const visible = state.items.filter((item) => {
    if (state.filter === "todo") return !item.done;
    if (state.filter === "done") return item.done;
    return true;
  });

  if (!visible.length) {
    const messages = {
      all: {
        title: "Votre liste est vide",
        text: archived
          ? "Cette liste archivée ne contient aucun article."
          : "Ajoutez vos premiers articles dans le formulaire ci-dessus.",
      },
      todo: {
        title: "Tout est acheté !",
        text: "Aucun article ne reste à acheter pour cette liste.",
      },
      done: {
        title: "Aucun article acheté",
        text: "Cochez un article pour le voir apparaître ici.",
      },
    };
    const message = messages[state.filter] || messages.all;
    return el(
      "section",
      { class: "items-card card" },
      emptyState({
        iconName: state.filter === "todo" ? "check" : "cart",
        title: message.title,
        text: message.text,
      }),
    );
  }

  const groups = new Map();
  for (const category of CATEGORIES) groups.set(category, []);
  for (const item of visible) {
    const category = CATEGORIES.includes(item.category)
      ? item.category
      : "Autres";
    groups.get(category).push(item);
  }

  return el(
    "section",
    { class: "items-card" },
    [...groups.entries()]
      .filter(([, items]) => items.length)
      .map(([category, items]) =>
        el(
          "div",
          { class: "category-group" },
          el(
            "h3",
            { class: "category-title" },
            el("span", { text: category }),
            el("span", { class: "category-count", text: String(items.length) }),
          ),
          el("ul", { class: "items" }, items.map((item) => itemRow(item, archived))),
        ),
      ),
  );
}

function itemRow(item, archived) {
  const toggle = el(
    "button",
    {
      class: `check${item.done ? " done" : ""}`,
      type: "button",
      role: "checkbox",
      "aria-checked": item.done ? "true" : "false",
      "aria-label": item.done
        ? `Marquer ${item.name} comme non acheté`
        : `Marquer ${item.name} comme acheté`,
      disabled: archived,
      onclick: () => toggleItem(item, archived),
    },
    item.done ? icon("check") : null,
  );

  return el(
    "li",
    { class: `item${item.done ? " done" : ""}` },
    toggle,
    el(
      "button",
      {
        class: "item-main",
        type: "button",
        disabled: archived,
        title: archived ? "Liste archivée" : "Modifier l'article",
        onclick: () => openItemModal(item),
      },
      el("span", { class: "item-name", text: item.name }),
      item.quantity
        ? el("span", { class: "item-qty", text: item.quantity })
        : null,
    ),
    item.done && item.doneAt
      ? el("span", { class: "item-time", text: relativeTime(item.doneAt) })
      : null,
    archived
      ? null
      : el(
          "button",
          {
            class: "icon-button delete",
            type: "button",
            "aria-label": `Supprimer ${item.name}`,
            title: "Supprimer",
            onclick: () => deleteItem(item),
          },
          icon("trash"),
        ),
  );
}

/* ------------------------------------------------------------------ */
/* Vue statistiques                                                    */
/* ------------------------------------------------------------------ */

function monthlySeries(monthly) {
  const map = new Map((monthly || []).map((entry) => [entry.month, entry.count]));
  const formatter = new Intl.DateTimeFormat("fr-FR", { month: "short" });
  const now = new Date();
  const series = [];
  for (let index = 5; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    series.push({
      key,
      label: formatter.format(date),
      count: map.get(key) || 0,
    });
  }
  return series;
}

function activityText(entry) {
  const data = entry.data || {};
  switch (entry.type) {
    case "household.created":
      return "a créé le foyer";
    case "household.renamed":
      return "a renommé le foyer";
    case "list.created":
      return `a créé la liste « ${data.name || ""} »`;
    case "list.renamed":
      return `a renommé la liste en « ${data.name || ""} »`;
    case "list.archived":
      return `a archivé la liste « ${data.name || ""} »`;
    case "list.reopened":
      return `a rouvert la liste « ${data.name || ""} »`;
    case "list.duplicated":
      return `a dupliqué « ${data.source || ""} »`;
    case "list.deleted":
      return `a supprimé la liste « ${data.name || ""} »`;
    case "item.added":
      return `a ajouté « ${data.name || ""} »`;
    case "item.completed":
      return `a acheté « ${data.name || ""} »`;
    case "item.deleted":
      return `a supprimé « ${data.name || ""} »`;
    case "items.cleared":
      return `a effacé ${data.count || 0} article(s) acheté(s)`;
    case "member.joined":
      return "a rejoint le foyer";
    case "member.left":
      return "a quitté le foyer";
    case "member.removed":
      return `a retiré ${data.targetName || "un membre"}`;
    case "member.role_changed":
      return `a changé un rôle en ${ROLE_LABELS[data.role] || data.role}`;
    case "invitation.created":
      return "a créé une invitation";
    default:
      return "a effectué une action";
  }
}

function activityIcon(type) {
  if (type.startsWith("item.completed")) return "check";
  if (type.startsWith("item.")) return "plus";
  if (type.startsWith("member.")) return "users";
  if (type.startsWith("invitation.")) return "invite";
  if (type.startsWith("list.")) return "list";
  return "settings";
}

function renderStats() {
  if (state.statsLoading && !state.stats) {
    return el("div", { class: "view" }, spinner("Calcul des statistiques…"));
  }
  if (!state.stats) {
    return el(
      "div",
      { class: "view" },
      emptyState({
        iconName: "chart",
        title: "Statistiques indisponibles",
        text: "Les statistiques apparaîtront après vos premières courses.",
        action: button("Réessayer", {
          iconName: "refresh",
          onClick: () => loadStats(),
        }),
      }),
    );
  }

  const stats = state.stats;
  const series = monthlySeries(stats.monthly);
  const max = Math.max(1, ...series.map((entry) => entry.count));

  const cards = [
    ["cart", "Achats enregistrés", stats.purchasesTotal, "depuis la création"],
    ["check", "Ces 30 derniers jours", stats.purchasesLast30Days, "articles achetés"],
    ["list", "Listes actives", stats.activeLists, `${stats.archivedLists} archivée(s)`],
    ["users", "Membres du foyer", stats.members, "comptes partagés"],
  ];

  return el(
    "div",
    { class: "view stats-view" },
    el(
      "div",
      { class: "view-head" },
      el(
        "div",
        { class: "view-title" },
        el("p", { class: "eyebrow", text: "VUE D'ENSEMBLE" }),
        el("h1", { text: "Statistiques" }),
        el("p", {
          class: "muted small",
          text: `Activité du foyer « ${state.household?.name || ""} »`,
        }),
      ),
      button("Actualiser", {
        variant: "ghost",
        iconName: "refresh",
        onClick: () => loadStats(),
      }),
    ),

    el(
      "div",
      { class: "stat-grid" },
      cards.map(([iconName, label, value, hint]) =>
        el(
          "div",
          { class: "stat-card card" },
          el("span", { class: "stat-icon" }, icon(iconName)),
          el("strong", { class: "stat-value", text: String(value) }),
          el("span", { class: "stat-label", text: label }),
          el("span", { class: "stat-hint", text: hint }),
        ),
      ),
    ),

    el(
      "section",
      { class: "card chart-card" },
      el(
        "div",
        { class: "section-head" },
        el(
          "div",
          {},
          el("h2", { text: "Achats par mois" }),
          el("p", { text: "Articles cochés sur les six derniers mois." }),
        ),
      ),
      el(
        "div",
        { class: "bar-chart", role: "img", "aria-label": "Graphique des achats mensuels" },
        series.map((entry) =>
          el(
            "div",
            { class: "bar-column", title: `${entry.count} achat(s) en ${entry.label}` },
            el("span", { class: "bar-value", text: entry.count ? String(entry.count) : "" }),
            el(
              "div",
              { class: "bar-track" },
              el("div", {
                class: "bar-fill",
                style: `height:${Math.max((entry.count / max) * 100, entry.count ? 8 : 2)}%`,
              }),
            ),
            el("span", { class: "bar-label", text: entry.label }),
          ),
        ),
      ),
    ),

    el(
      "div",
      { class: "stats-columns" },
      el(
        "section",
        { class: "card" },
        el("h2", { text: "Articles les plus achetés" }),
        stats.topItems.length
          ? el(
              "ol",
              { class: "top-items" },
              stats.topItems.map((item, index) =>
                el(
                  "li",
                  {},
                  el("span", { class: "rank", text: String(index + 1) }),
                  el("span", { class: "top-name", text: item.name }),
                  el("span", { class: "top-count", text: `${item.count}×` }),
                ),
              ),
            )
          : el("p", { class: "muted", text: "Aucun achat enregistré pour l'instant." }),
      ),
      el(
        "section",
        { class: "card" },
        el("h2", { text: "Activité récente" }),
        state.activity.length
          ? el(
              "ul",
              { class: "activity-list" },
              state.activity.slice(0, 14).map((entry) =>
                el(
                  "li",
                  {},
                  el("span", { class: "activity-icon" }, icon(activityIcon(entry.type))),
                  el(
                    "div",
                    { class: "activity-body" },
                    el(
                      "p",
                      {},
                      el("strong", { text: entry.userName || "Quelqu'un" }),
                      " ",
                      activityText(entry),
                    ),
                    el("span", {
                      class: "activity-time",
                      text: relativeTime(entry.createdAt),
                    }),
                  ),
                ),
              ),
            )
          : el("p", { class: "muted", text: "Aucune activité pour l'instant." }),
      ),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Vue famille                                                         */
/* ------------------------------------------------------------------ */

function renderMembers() {
  const me = state.session.user.id;
  const owner = isOwner();
  const admin = canAdmin();

  const membersCard = el(
    "section",
    { class: "card" },
    el(
      "div",
      { class: "section-head" },
      el(
        "div",
        {},
        el("h2", { text: "Membres du foyer" }),
        el("p", {
          text: `${state.members.length} personne${state.members.length > 1 ? "s" : ""} partage${state.members.length > 1 ? "nt" : ""} ces listes.`,
        }),
      ),
      admin
        ? button("Inviter", {
            iconName: "invite",
            onClick: openInviteModal,
          })
        : null,
    ),
    state.membersLoading && !state.members.length
      ? spinner()
      : el(
          "div",
          { class: "member-list" },
          state.members.map((member) => {
            const isSelf = member.id === me;
            const editable =
              owner && member.role !== "owner" && !isSelf;
            const removable =
              !isSelf &&
              member.role !== "owner" &&
              (owner || (currentRole() === "admin" && member.role === "member"));
            return el(
              "div",
              { class: `member-row${isSelf ? " self" : ""}` },
              avatar(member.displayName),
              el(
                "div",
                { class: "member-identity" },
                el(
                  "strong",
                  {},
                  member.displayName,
                  isSelf ? el("span", { class: "you-tag", text: "vous" }) : null,
                ),
                el("span", { text: member.email }),
              ),
              roleBadge(member.role),
              editable
                ? el(
                    "select",
                    {
                      class: "role-select",
                      "aria-label": `Rôle de ${member.displayName}`,
                      onchange: (event) =>
                        changeRole(member, event.target.value),
                    },
                    el(
                      "option",
                      { value: "member", selected: member.role === "member" },
                      "Membre",
                    ),
                    el(
                      "option",
                      { value: "admin", selected: member.role === "admin" },
                      "Administrateur",
                    ),
                  )
                : null,
              removable
                ? iconButton(
                    "trash",
                    `Retirer ${member.displayName}`,
                    () => removeMember(member),
                    "danger",
                  )
                : null,
              isSelf && member.role !== "owner"
                ? button("Quitter", {
                    variant: "ghost",
                    className: "small",
                    onClick: leaveHousehold,
                  })
                : null,
            );
          }),
        ),
  );

  const inviteCard = admin
    ? el(
        "section",
        { class: "card" },
        el(
          "div",
          { class: "section-head" },
          el(
            "div",
            {},
            el("h2", { text: "Inviter un proche" }),
            el("p", {
              text: "Le lien permet de rejoindre le foyer. Il expire après quelques jours et peut être révoqué.",
            }),
          ),
        ),
        renderInviteForm(),
        state.lastInviteUrl
          ? el(
              "div",
              { class: "invite-result" },
              el("p", { class: "success-line" }, icon("check"), "Lien d'invitation prêt à partager :"),
              el(
                "div",
                { class: "copy-row" },
                el("input", {
                  class: "copy-input",
                  readonly: true,
                  value: state.lastInviteUrl,
                  "aria-label": "Lien d'invitation",
                }),
                button("Copier", {
                  variant: "secondary",
                  iconName: "copy",
                  onClick: async () => {
                    const ok = await copyText(state.lastInviteUrl);
                    toast(ok ? "Lien copié." : "Copie impossible.", {
                      type: ok ? "success" : "error",
                    });
                  },
                }),
              ),
            )
          : null,
        state.invitations.length
          ? el(
              "div",
              { class: "pending-invites" },
              el("h3", { text: "Invitations en attente" }),
              state.invitations
                .filter((invite) => !invite.acceptedAt)
                .map((invite) =>
                  el(
                    "div",
                    { class: "pending-invite" },
                    icon("invite"),
                    el(
                      "div",
                      { class: "pending-invite-main" },
                      el("strong", {
                        text: invite.email || "Lien ouvert",
                      }),
                      el("span", {
                        text: `${ROLE_LABELS[invite.role] || invite.role} · expire ${relativeTime(invite.expiresAt)}`,
                      }),
                    ),
                    el(
                      "button",
                      {
                        class: "icon-button",
                        type: "button",
                        title: "Copier le lien",
                        "aria-label": "Copier le lien d'invitation",
                        onclick: async () => {
                          const ok = await copyText(inviteUrl(invite.token));
                          toast(ok ? "Lien copié." : "Copie impossible.", {
                            type: ok ? "success" : "error",
                          });
                        },
                      },
                      icon("copy"),
                    ),
                    el(
                      "button",
                      {
                        class: "icon-button danger",
                        type: "button",
                        title: "Révoquer",
                        "aria-label": "Révoquer l'invitation",
                        onclick: () => revokeInvitation(invite),
                      },
                      icon("trash"),
                    ),
                  ),
                ),
            )
          : null,
      )
    : null;

  return el(
    "div",
    { class: "view members-view" },
    el(
      "div",
      { class: "view-head" },
      el(
        "div",
        { class: "view-title" },
        el("p", { class: "eyebrow", text: "LE FOYER" }),
        el("h1", { text: "Famille & partage" }),
        el("p", {
          class: "muted small",
          text: "Gérez les membres, les rôles et les invitations.",
        }),
      ),
      button("Inviter un proche", {
        iconName: "invite",
        onClick: openInviteModal,
        disabled: !admin,
      }),
    ),
    membersCard,
    inviteCard,
    !admin
      ? el(
          "p",
          { class: "muted small notice-line" },
          icon("users"),
          "Seuls les administrateurs du foyer peuvent inviter ou retirer des membres.",
        )
      : null,
  );
}

function renderInviteForm() {
  const emailInput = el("input", {
    id: "invite-email",
    type: "email",
    placeholder: "facultatif : e-mail de la personne",
    autocomplete: "off",
  });
  const roleSelect = el(
    "select",
    { id: "invite-role", "aria-label": "Rôle proposé" },
    el("option", { value: "member" }, "Membre"),
    el("option", { value: "admin" }, "Administrateur"),
  );
  const form = el(
    "form",
    {
      class: "invite-form",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(form);
        submit.disabled = true;
        form.querySelector(".form-error")?.remove();
        try {
          await createInvitation({
            email: emailInput.value.trim(),
            role: roleSelect.value,
          });
          emailInput.value = "";
        } catch (error) {
          form.append(inlineError(error.message));
        } finally {
          submit.disabled = false;
        }
      },
    },
    emailInput,
    roleSelect,
    button("Créer le lien", { type: "submit", iconName: "invite" }),
  );
  return form;
}

/* ------------------------------------------------------------------ */
/* Vue réglages                                                        */
/* ------------------------------------------------------------------ */

function renderSettings() {
  const user = state.session.user;
  const household = state.household;

  const profileName = el("input", {
    id: "profile-name",
    value: user.displayName,
    maxlength: "60",
    required: true,
  });
  const profileForm = el(
    "form",
    {
      class: "form-row",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(profileForm);
        submit.disabled = true;
        try {
          await saveProfile(profileName.value);
        } finally {
          submit.disabled = false;
        }
      },
    },
    profileName,
    button("Enregistrer", { type: "submit" }),
  );
  const profileCard = sectionCard(
    "Mon profil",
    el(
      "div",
      { class: "settings-stack" },
      el(
        "div",
        { class: "account-line" },
        avatar(user.displayName),
        el(
          "div",
          {},
          el("strong", { text: user.email }),
          el("span", {
            text: `Membre du foyer depuis le ${formatDate(household?.createdAt)}`,
          }),
        ),
      ),
      profileForm,
      el(
        "div",
        { class: "settings-actions" },
        button("Changer mon mot de passe", {
          variant: "ghost",
          iconName: "settings",
          onClick: openPasswordModal,
        }),
        button("Se déconnecter", {
          variant: "ghost",
          iconName: "logout",
          onClick: logout,
        }),
      ),
    ),
    {
      description: "Votre nom est visible par les autres membres du foyer.",
    },
  );

  const serverCard = sectionCard(
    "Serveur de synchronisation",
    el(
      "div",
      { class: "settings-stack" },
      el(
        "div",
        { class: "server-line" },
        el("span", { class: "badge badge-neutral", text: resolveApiBase() || "Même origine" }),
        el("span", {
          class: "muted small",
          text: isOffline()
            ? "Actuellement injoignable. Les données enregistrées sont affichées."
            : "Connecté. Les modifications sont synchronisées en temps réel.",
        }),
      ),
      el(
        "p",
        { class: "muted small" },
        "Sur GitHub Pages, cette URL pointe vers votre serveur (par exemple un Codespace). Un Codespace s'arrête après inactivité : relancez-le puis utilisez « Réessayer ».",
      ),
      el(
        "div",
        { class: "settings-actions" },
        button("Configurer l'URL", {
          variant: "secondary",
          iconName: "settings",
          onClick: openServerSettings,
        }),
        button("Tester la connexion", {
          variant: "ghost",
          iconName: "refresh",
          onClick: retryConnection,
        }),
      ),
    ),
  );

  const pending = outboxCount();
  const syncCard = sectionCard(
    "Hors-ligne & synchronisation",
    el(
      "div",
      { class: "settings-stack" },
      el(
        "p",
        { class: "muted" },
        pending
          ? `${pending} modification${pending > 1 ? "s" : ""} attend${pending > 1 ? "ent" : ""} d'être synchronisée${pending > 1 ? "s" : ""}.`
          : "Tout est synchronisé. Les données restent disponibles hors-ligne sur cet appareil.",
      ),
      el(
        "div",
        { class: "settings-actions" },
        button("Synchroniser maintenant", {
          iconName: "refresh",
          onClick: () => flushAndRefresh(),
          disabled: !pending,
        }),
        button("Vider le cache local", {
          variant: "ghost",
          onClick: async () => {
            const ok = await confirmDialog({
              title: "Vider le cache local",
              message:
                "Les données enregistrées pour le mode hors-ligne seront supprimées de cet appareil. Les données du serveur et les modifications en attente ne sont pas touchées.",
              confirmLabel: "Vider le cache",
              danger: true,
            });
            if (!ok) return;
            clearUserCache(getCurrentUserId());
            toast("Cache local vidé.", { type: "success" });
            render();
          },
        }),
      ),
    ),
    { description: "L'application conserve les dernières données sur l'appareil." },
  );

  const householdName = el("input", {
    id: "household-name-settings",
    value: household?.name || "",
    maxlength: "80",
    required: true,
  });
  const renameForm = el(
    "form",
    {
      class: "form-row",
      onsubmit: async (event) => {
        event.preventDefault();
        await renameHousehold(householdName.value);
      },
    },
    householdName,
    button("Renommer", { type: "submit" }),
  );

  const householdCard = sectionCard(
    "Mon foyer",
    el(
      "div",
      { class: "settings-stack" },
      el(
        "div",
        { class: "household-summary-line" },
        roleBadge(currentRole()),
        el("span", {
          class: "muted small",
          text: `${household?.memberCount || 1} membre(s) · ${household?.activeListCount ?? state.lists.filter((entry) => entry.status === "active").length} liste(s) active(s)`,
        }),
      ),
      canAdmin() ? renameForm : null,
      el(
        "div",
        { class: "settings-actions" },
        el("a", { class: "button ghost", href: "#/app/members" }, icon("users"), el("span", { text: "Gérer les membres" })),
        currentRole() === "owner"
          ? button("Supprimer ce foyer", {
              variant: "danger-ghost",
              iconName: "trash",
              onClick: deleteHousehold,
            })
          : button("Quitter le foyer", {
              variant: "danger-ghost",
              iconName: "logout",
              onClick: leaveHousehold,
            }),
      ),
    ),
    { description: "Le foyer rassemble les membres et toutes les listes partagées." },
  );

  const installCard = sectionCard(
    "Application installable",
    el(
      "div",
      { class: "settings-stack" },
      el("p", {
        class: "muted",
        text: state.installPrompt
          ? "Installez Ma Liste sur cet appareil pour un accès rapide, comme une application native."
          : "Sur mobile, utilisez « Ajouter à l'écran d'accueil » dans le menu du navigateur. Sur ordinateur, une icône d'installation apparaît dans la barre d'adresse.",
      }),
      el(
        "div",
        { class: "settings-actions" },
        button("Installer l'application", {
          iconName: "share",
          onClick: installApp,
          disabled: !state.installPrompt,
        }),
        el("span", {
          class: "muted small",
          text: `Version ${appVersion()}`,
        }),
      ),
    ),
  );

  return el(
    "div",
    { class: "view settings-view" },
    el(
      "div",
      { class: "view-head" },
      el(
        "div",
        { class: "view-title" },
        el("p", { class: "eyebrow", text: "PRÉFÉRENCES" }),
        el("h1", { text: "Réglages" }),
        el("p", {
          class: "muted small",
          text: "Compte, foyer et synchronisation.",
        }),
      ),
    ),
    el(
      "div",
      { class: "settings-grid" },
      profileCard,
      syncCard,
      serverCard,
      householdCard,
      installCard,
    ),
  );
}

function updateInstallButton() {
  const nodes = document.querySelectorAll("[data-install-button]");
  nodes.forEach((node) => {
    node.disabled = !state.installPrompt;
  });
}

/* ------------------------------------------------------------------ */
/* Actions sur les articles                                            */
/* ------------------------------------------------------------------ */

async function addItem({ name, category, quantity }) {
  if (!state.list || state.list.status === "archived") return;
  const id = uid();
  const now = new Date().toISOString();
  const optimistic = {
    id,
    listId: state.list.id,
    name,
    category,
    quantity,
    done: false,
    doneBy: null,
    doneAt: null,
    createdBy: state.session.user.id,
    createdAt: now,
    updatedAt: now,
    position: state.items.length,
  };
  state.items.push(optimistic);
  state.list.updatedAt = now;
  cacheCurrentList();
  render();

  try {
    const { data, queued } = await send(
      "POST",
      `/api/lists/${state.list.id}/items`,
      { id, name, category, quantity },
    );
    if (queued) {
      toast("Article conservé hors-ligne, il sera synchronisé.", {
        type: "warning",
      });
    } else {
      const index = state.items.findIndex((entry) => entry.id === id);
      if (index >= 0) state.items[index] = data.item;
      state.list.updatedAt = data.item.updatedAt;
      cacheCurrentList();
      render();
    }
  } catch (error) {
    state.items = state.items.filter((entry) => entry.id !== id);
    cacheCurrentList();
    render();
    handleError(error);
  }
  document.getElementById("item-name")?.focus();
}

async function toggleItem(item, archived = false) {
  if (archived) return;
  const previous = { ...item };
  const now = new Date().toISOString();
  item.done = !item.done;
  item.doneAt = item.done ? now : null;
  item.doneBy = item.done ? state.session.user.id : null;
  item.updatedAt = now;
  cacheCurrentList();
  render();
  try {
    const { data, queued } = await send(
      "PATCH",
      `/api/items/${item.id}`,
      { done: item.done },
    );
    if (queued) {
      updateSyncUI();
    } else {
      Object.assign(item, data.item);
      cacheCurrentList();
      render();
    }
  } catch (error) {
    Object.assign(item, previous);
    cacheCurrentList();
    render();
    handleError(error);
  }
}

async function deleteItem(item) {
  const snapshot = state.items;
  state.items = state.items.filter((entry) => entry.id !== item.id);
  cacheCurrentList();
  render();
  try {
    const { queued } = await send("DELETE", `/api/items/${item.id}`);
    if (queued) {
      toast("Suppression conservée hors-ligne.", { type: "warning" });
    }
  } catch (error) {
    state.items = snapshot;
    cacheCurrentList();
    render();
    handleError(error);
  }
}

function openItemModal(item) {
  if (state.list?.status === "archived") return;
  const nameInput = el("input", {
    id: "edit-item-name",
    value: item.name,
    maxlength: "120",
    required: true,
  });
  const categorySelect = el(
    "select",
    { id: "edit-item-category" },
    CATEGORIES.map((category) =>
      el(
        "option",
        { value: category, selected: category === item.category },
        category,
      ),
    ),
  );
  const quantityInput = el("input", {
    id: "edit-item-quantity",
    value: item.quantity || "",
    placeholder: "Ex. 1 kg, 2 paquets…",
    maxlength: "40",
  });
  const form = el(
    "form",
    {
      id: "edit-item-form",
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        const previous = { ...item };
        const now = new Date().toISOString();
        Object.assign(item, {
          name: nameInput.value.trim(),
          category: categorySelect.value,
          quantity: quantityInput.value.trim(),
          updatedAt: now,
        });
        cacheCurrentList();
        dialog.close();
        render();
        try {
          const { data, queued } = await send(
            "PATCH",
            `/api/items/${item.id}`,
            {
              name: item.name,
              category: item.category,
              quantity: item.quantity,
            },
          );
          if (queued) {
            toast("Modification conservée hors-ligne.", { type: "warning" });
          } else {
            Object.assign(item, data.item);
          }
          cacheCurrentList();
          render();
        } catch (error) {
          Object.assign(item, previous);
          cacheCurrentList();
          render();
          handleError(error);
        }
      },
    },
    field("Nom de l'article", nameInput),
    field("Catégorie", categorySelect),
    field("Quantité", quantityInput, "Facultatif : texte libre."),
  );
  const dialog = modal({
    title: "Modifier l'article",
    body: form,
    footer: [
      button("Supprimer", {
        variant: "danger-ghost",
        iconName: "trash",
        onClick: () => {
          dialog.close();
          deleteItem(item);
        },
      }),
      el("span", { class: "spacer" }),
      button("Annuler", {
        variant: "ghost",
        onClick: () => dialog.close(),
      }),
      el("button", {
        class: "button primary",
        type: "submit",
        form: "edit-item-form",
        text: "Enregistrer",
      }),
    ],
  });
}

async function clearDone() {
  const done = state.items.filter((item) => item.done).length;
  if (!done) return;
  const ok = await confirmDialog({
    title: "Effacer les articles achetés",
    message: `${done} article${done > 1 ? "s" : ""} acheté${done > 1 ? "s" : ""} seront retirés de la liste. Les statistiques d'achat sont conservées.`,
    confirmLabel: "Effacer",
  });
  if (!ok) return;
  const snapshot = state.items;
  state.items = state.items.filter((item) => !item.done);
  cacheCurrentList();
  render();
  try {
    const { queued } = await send(
      "POST",
      `/api/lists/${state.list.id}/clear-done`,
    );
    if (queued) {
      toast("Nettoyage conservé hors-ligne.", { type: "warning" });
    }
  } catch (error) {
    state.items = snapshot;
    cacheCurrentList();
    render();
    handleError(error);
  }
}

/* ------------------------------------------------------------------ */
/* Actions sur les listes                                              */
/* ------------------------------------------------------------------ */

function openNewListModal() {
  const nameInput = el("input", {
    id: "new-list-name",
    placeholder: "Ex. Courses de la semaine",
    maxlength: "80",
    required: true,
  });
  const storeInput = el("input", {
    id: "new-list-store",
    placeholder: "Ex. Marché, supermarché…",
    maxlength: "80",
  });
  const form = el(
    "form",
    {
      id: "new-list-form",
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(form);
        submit.disabled = true;
        form.querySelector(".form-error")?.remove();
        try {
          await createList(nameInput.value, storeInput.value);
          dialog.close();
        } catch (error) {
          form.append(inlineError(error.message));
          submit.disabled = false;
        }
      },
    },
    field("Nom de la liste", nameInput),
    field("Magasin", storeInput, "Facultatif. Aide à distinguer les listes."),
  );
  const dialog = modal({
    title: "Nouvelle liste",
    body: form,
    footer: [
      button("Annuler", {
        variant: "ghost",
        onClick: () => dialog.close(),
      }),
      el("button", {
        class: "button primary",
        type: "submit",
        form: "new-list-form",
      }, icon("plus"), el("span", { text: "Créer la liste" })),
    ],
  });
}

async function createList(name, store) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Le nom de la liste est obligatoire.");
  const id = uid();
  const now = new Date().toISOString();
  const { data, queued } = await send(
    "POST",
    `/api/households/${state.householdId}/lists`,
    { id, name: cleanName, store: String(store || "").trim() },
  );
  const list = queued
    ? {
        id,
        householdId: state.householdId,
        name: cleanName,
        store: String(store || "").trim(),
        status: "active",
        createdBy: state.session.user.id,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        itemCount: 0,
        doneCount: 0,
      }
    : { ...data.list, itemCount: 0, doneCount: 0 };
  state.lists = [list, ...state.lists.filter((entry) => entry.id !== list.id)];
  state.listsLoaded = true;
  cacheListsCache();
  if (queued) {
    seedListCache(list, [], currentRole());
    toast("Liste créée hors-ligne, elle sera synchronisée.", {
      type: "warning",
    });
  }
  go(`#/app/list/${list.id}`, { replace: false });
}

function renameListDialog() {
  if (!state.list) return;
  const input = el("input", {
    id: "rename-list-name",
    value: state.list.name,
    maxlength: "80",
    required: true,
  });
  const storeInput = el("input", {
    id: "rename-list-store",
    value: state.list.store || "",
    maxlength: "80",
  });
  const form = el(
    "form",
    {
      id: "rename-list-form",
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        form.querySelector(".form-error")?.remove();
        try {
          await renameList(input.value, storeInput.value);
          dialog.close();
        } catch (error) {
          form.append(inlineError(error.message));
        }
      },
    },
    field("Nom de la liste", input),
    field("Magasin", storeInput),
  );
  const dialog = modal({
    title: "Renommer la liste",
    body: form,
    footer: [
      button("Annuler", { variant: "ghost", onClick: () => dialog.close() }),
      el("button", {
        class: "button primary",
        type: "submit",
        form: "rename-list-form",
        text: "Enregistrer",
      }),
    ],
  });
}

async function renameList(name, store) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Le nom de la liste est obligatoire.");
  const previous = { name: state.list.name, store: state.list.store };
  state.list.name = cleanName;
  state.list.store = String(store || "").trim();
  state.list.updatedAt = new Date().toISOString();
  syncListSummary();
  render();
  try {
    const { data, queued } = await send(
      "PATCH",
      `/api/lists/${state.list.id}`,
      { name: state.list.name, store: state.list.store },
    );
    if (!queued) {
      Object.assign(state.list, data);
      updateCachedListField(state.list.id, {
        name: state.list.name,
        store: state.list.store,
      });
    } else {
      toast("Renommage conservé hors-ligne.", { type: "warning" });
    }
    syncListSummary();
    render();
  } catch (error) {
    state.list.name = previous.name;
    state.list.store = previous.store;
    syncListSummary();
    render();
    handleError(error);
    throw error;
  }
}

async function setListStatus(action) {
  if (!state.list) return;
  const archived = action === "archive";
  const previous = { ...state.list };
  state.list.status = archived ? "archived" : "active";
  state.list.archivedAt = archived ? new Date().toISOString() : null;
  syncListSummary();
  render();
  try {
    const { data, queued } = await send(
      "POST",
      `/api/lists/${state.list.id}/${action}`,
    );
    if (!queued) Object.assign(state.list, data.list);
    else
      toast(
        archived
          ? "Archivage conservé hors-ligne."
          : "Réouverture conservée hors-ligne.",
        { type: "warning" },
      );
    syncListSummary();
    await loadLists({ silent: true });
    render();
  } catch (error) {
    Object.assign(state.list, previous);
    syncListSummary();
    render();
    handleError(error);
  }
}

async function archiveList() {
  await setListStatus("archive");
}

async function reopenList() {
  await setListStatus("reopen");
}

async function duplicateList() {
  if (!state.list) return;
  try {
    const { data } = await send(
      "POST",
      `/api/lists/${state.list.id}/duplicate`,
      {},
      { queue: false },
    );
    toast("Liste dupliquée.", { type: "success" });
    await loadLists({ silent: true });
    go(`#/app/list/${data.list.id}`);
  } catch (error) {
    if (error.status === 0) {
      toast("La duplication nécessite une connexion au serveur.", {
        type: "error",
      });
    } else {
      handleError(error);
    }
  }
}

async function deleteList() {
  if (!state.list) return;
  const ok = await confirmDialog({
    title: "Supprimer la liste",
    message: `« ${state.list.name} » sera définitivement supprimée pour tous les membres. Les statistiques d'achat déjà enregistrées sont conservées.`,
    confirmLabel: "Supprimer",
    danger: true,
  });
  if (!ok) return;
  const listId = state.list.id;
  try {
    const { queued } = await send("DELETE", `/api/lists/${listId}`);
    state.lists = state.lists.filter((entry) => entry.id !== listId);
    state.list = null;
    state.items = [];
    cacheListsCache();
    if (queued) toast("Suppression conservée hors-ligne.", { type: "warning" });
    else toast("Liste supprimée.", { type: "success" });
    go("#/app", { replace: true });
  } catch (error) {
    handleError(error);
  }
}

/* ------------------------------------------------------------------ */
/* Actions sur le foyer et les membres                                 */
/* ------------------------------------------------------------------ */

async function createInvitation({ email, role }) {
  const { data } = await send(
    "POST",
    `/api/households/${state.householdId}/invitations`,
    { email: email || undefined, role },
    { queue: false },
  );
  state.lastInviteUrl = inviteUrl(data.token);
  state.invitations = [
    {
      id: data.invitation.id,
      email: data.invitation.email,
      role: data.invitation.role,
      token: data.invitation.token,
      createdAt: data.invitation.created_at,
      expiresAt: data.invitation.expires_at,
      acceptedAt: null,
    },
    ...state.invitations,
  ];
  toast("Invitation créée.", { type: "success" });
  render();
  return data;
}

async function revokeInvitation(invitation) {
  const ok = await confirmDialog({
    title: "Révoquer l'invitation",
    message: `Le lien${invitation.email ? ` pour ${invitation.email}` : ""} ne sera plus utilisable.`,
    confirmLabel: "Révoquer",
    danger: true,
  });
  if (!ok) return;
  try {
    await send(
      "DELETE",
      `/api/households/${state.householdId}/invitations/${invitation.id}`,
      undefined,
      { queue: false },
    );
    state.invitations = state.invitations.filter(
      (entry) => entry.id !== invitation.id,
    );
    render();
    toast("Invitation révoquée.", { type: "success" });
  } catch (error) {
    handleError(error);
  }
}

async function changeRole(member, role) {
  try {
    const { data } = await send(
      "PATCH",
      `/api/households/${state.householdId}/members/${member.id}`,
      { role },
      { queue: false },
    );
    state.members = data.members;
    render();
    toast(
      `${member.displayName} est maintenant ${ROLE_LABELS[role] || role}.`,
      { type: "success" },
    );
  } catch (error) {
    handleError(error);
    await loadMembers({ silent: true });
  }
}

async function removeMember(member) {
  const ok = await confirmDialog({
    title: "Retirer ce membre",
    message: `${member.displayName} n'aura plus accès aux listes du foyer.`,
    confirmLabel: "Retirer",
    danger: true,
  });
  if (!ok) return;
  try {
    await send(
      "DELETE",
      `/api/households/${state.householdId}/members/${member.id}`,
      undefined,
      { queue: false },
    );
    state.members = state.members.filter((entry) => entry.id !== member.id);
    toast(`${member.displayName} a été retiré du foyer.`, {
      type: "success",
    });
    await refreshMe({ silent: true });
    render();
  } catch (error) {
    handleError(error);
  }
}

async function leaveHousehold() {
  const householdName = state.household?.name || "ce foyer";
  const ok = await confirmDialog({
    title: "Quitter le foyer",
    message: `Vous n'aurez plus accès aux listes de « ${householdName} ». Vos modifications déjà synchronisées restent visibles pour les autres membres.`,
    confirmLabel: "Quitter",
    danger: true,
  });
  if (!ok) return;
  try {
    await send(
      "DELETE",
      `/api/households/${state.householdId}/members/${state.session.user.id}`,
      undefined,
      { queue: false },
    );
    const leftId = state.householdId;
    state.householdId = null;
    state.connectedHouseholdId = null;
    disconnectRealtime();
    await refreshMe({ silent: true });
    if (state.households.length) {
      ensureHousehold();
      go("#/app", { replace: true });
    } else {
      state.view = "onboarding";
      render();
    }
    toast(`Vous avez quitté « ${householdName} ».`, { type: "info" });
    localStorage.removeItem(`${LAST_LIST_PREFIX}${leftId}`);
  } catch (error) {
    handleError(error);
  }
}

async function deleteHousehold() {
  if (!isOwner()) return;
  const name = state.household?.name || "";
  const ok = await confirmDialog({
    title: "Supprimer le foyer",
    message: `Le foyer « ${name} », ses listes, ses membres et ses invitations seront définitivement supprimés. Cette action est irréversible.`,
    confirmLabel: "Supprimer définitivement",
    danger: true,
  });
  if (!ok) return;
  try {
    await send(
      "DELETE",
      `/api/households/${state.householdId}`,
      undefined,
      { queue: false },
    );
    state.householdId = null;
    state.connectedHouseholdId = null;
    disconnectRealtime();
    await refreshMe({ silent: true });
    if (state.households.length) {
      ensureHousehold();
      go("#/app", { replace: true });
    } else {
      state.view = "onboarding";
      render();
    }
    toast("Le foyer a été supprimé.", { type: "success" });
  } catch (error) {
    handleError(error);
  }
}

async function renameHousehold(name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    toast("Le nom du foyer est obligatoire.", { type: "error" });
    return;
  }
  try {
    await send(
      "PATCH",
      `/api/households/${state.householdId}`,
      { name: cleanName },
      { queue: false },
    );
    await refreshMe({ silent: true });
    render();
    toast("Foyer renommé.", { type: "success" });
  } catch (error) {
    handleError(error);
  }
}

/* ------------------------------------------------------------------ */
/* Compte, serveur, installation                                      */
/* ------------------------------------------------------------------ */

async function saveProfile(displayName) {
  try {
    const { data } = await send(
      "PATCH",
      "/api/auth/me",
      { displayName },
      { queue: false },
    );
    state.session.user = data.user;
    setSession(state.session);
    render();
    toast("Profil mis à jour.", { type: "success" });
  } catch (error) {
    if (error.status === 0) {
      toast("La modification du profil nécessite une connexion.", {
        type: "error",
      });
    } else {
      handleError(error);
    }
  }
}

function openPasswordModal() {
  const current = el("input", {
    id: "current-password",
    type: "password",
    autocomplete: "current-password",
    required: true,
  });
  const next = el("input", {
    id: "new-password",
    type: "password",
    autocomplete: "new-password",
    minlength: "8",
    required: true,
  });
  const confirm = el("input", {
    id: "confirm-password",
    type: "password",
    autocomplete: "new-password",
    minlength: "8",
    required: true,
  });
  const form = el(
    "form",
    {
      id: "password-form",
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        form.querySelector(".form-error")?.remove();
        const submit = submitButton(form);
        submit.disabled = true;
        try {
          if (next.value !== confirm.value) {
            throw new Error("Les deux nouveaux mots de passe ne correspondent pas.");
          }
          await send(
            "POST",
            "/api/auth/me/password",
            { currentPassword: current.value, newPassword: next.value },
            { queue: false },
          );
          dialog.close();
          toast("Mot de passe modifié.", { type: "success" });
        } catch (error) {
          form.append(inlineError(error.message));
          submit.disabled = false;
        }
      },
    },
    field("Mot de passe actuel", current),
    field("Nouveau mot de passe", next, "Au moins 8 caractères."),
    field("Confirmer le nouveau mot de passe", confirm),
  );
  const dialog = modal({
    title: "Changer mon mot de passe",
    body: form,
    footer: [
      button("Annuler", { variant: "ghost", onClick: () => dialog.close() }),
      el("button", {
        class: "button primary",
        type: "submit",
        form: "password-form",
        text: "Modifier",
      }),
    ],
  });
}

function openInviteModal() {
  if (!canAdmin()) {
    toast("Seuls les administrateurs peuvent inviter.", { type: "error" });
    return;
  }
  const emailInput = el("input", {
    id: "quick-invite-email",
    type: "email",
    placeholder: "facultatif : e-mail de la personne",
    autocomplete: "off",
  });
  const roleSelect = el(
    "select",
    {},
    el("option", { value: "member" }, "Membre"),
    el("option", { value: "admin" }, "Administrateur"),
  );
  const form = el(
    "form",
    {
      id: "quick-invite-form",
      class: "form-stack",
      onsubmit: async (event) => {
        event.preventDefault();
        const submit = submitButton(form);
        submit.disabled = true;
        form.querySelector(".form-error")?.remove();
        try {
          await createInvitation({
            email: emailInput.value.trim(),
            role: roleSelect.value,
          });
          dialog.close();
          go("#/app/members");
        } catch (error) {
          form.append(inlineError(error.message));
          submit.disabled = false;
        }
      },
    },
    field("E-mail (facultatif)", emailInput, "Sans e-mail, le lien peut être utilisé par la personne de votre choix."),
    field("Rôle proposé", roleSelect),
    el("p", {
      class: "muted small",
      text: "Un lien d'invitation sera généré, à partager par message ou e-mail.",
    }),
  );
  const dialog = modal({
    title: "Inviter un proche",
    body: form,
    footer: [
      button("Annuler", { variant: "ghost", onClick: () => dialog.close() }),
      el("button", {
        class: "button primary",
        type: "submit",
        form: "quick-invite-form",
      }, icon("invite"), el("span", { text: "Créer le lien" })),
    ],
  });
}

function openServerSettings() {
  const original = resolveApiBase();
  const input = el("input", {
    id: "server-url",
    value: original,
    placeholder: "https://mon-serveur.example.com",
  });
  const status = el("p", { class: "field-hint", text: "" });
  const form = el(
    "div",
    { class: "form-stack" },
    field(
      "URL du serveur",
      input,
      "Laisser vide pour utiliser le serveur qui sert cette page (pratique en local).",
    ),
    el(
      "div",
      { class: "settings-actions" },
      button("Tester", {
        variant: "secondary",
        iconName: "refresh",
        onClick: async () => {
          status.textContent = "Test en cours…";
          setApiBase(input.value);
          const result = await health();
          status.textContent = result.ok
            ? "✓ Serveur joignable."
            : "✗ Serveur injoignable. Vérifiez l'URL et que le serveur est démarré.";
        },
      }),
      button("Réinitialiser", {
        variant: "ghost",
        onClick: () => {
          input.value = "";
          status.textContent = "";
        },
      }),
    ),
    status,
    el("p", { class: "muted small" }, "Sur GitHub Pages, indiquez l'URL publique de l'API (par exemple https://votre-codespace-3000.app.github.dev). Un Codespace s'arrête après inactivité : relancez-le, puis testez à nouveau."),
  );
  let saved = false;
  const dialog = modal({
    title: "Serveur de synchronisation",
    body: form,
    footer: [
      button("Annuler", {
        variant: "ghost",
        onClick: () => dialog.close(),
      }),
      button("Enregistrer et recharger", {
        onClick: () => {
          saved = true;
          setApiBase(input.value);
          location.reload();
        },
      }),
    ],
    onClose: () => {
      if (saved) return;
      setApiBase(original);
      health().then(() => {
        state.online = navigator.onLine;
        updateSyncUI();
        updateOfflineBar();
      });
    },
  });
}

async function installApp() {
  if (!state.installPrompt) {
    toast(
      "Utilisez le menu du navigateur puis « Ajouter à l'écran d'accueil » pour installer l'application.",
      { type: "info", duration: 6000 },
    );
    return;
  }
  state.installPrompt.prompt();
  try {
    const choice = await state.installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      toast("Application installée.", { type: "success" });
    }
  } catch {
    // l'invite a peut-être été fermée
  }
  state.installPrompt = null;
  updateInstallButton();
}

/* ------------------------------------------------------------------ */
/* Démarrage de l'application                                          */
/* ------------------------------------------------------------------ */

boot();




