const ICONS = {
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h2l2.4 12h12.8L22 7H6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.36a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.64 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.64h.09A1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.36 9v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4M12 2v13"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.1 9.5 4.5 4.5 0 0 0 6.5 19Z"/>',
  cloudOff: '<path d="M3 3l18 18"/><path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97 6 6 0 0 0-9.4-6.6M6.1 9.5A4.5 4.5 0 0 0 6.5 19H15"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  archive: '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9M10 13h4"/>',
  copyList: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  store: '<path d="M3 9 5 3h14l2 6M4 9h16v11H4z"/><path d="M9 20v-6h6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sparkles: '<path d="m12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9Z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
  wifiOff: '<path d="M2 2l20 20"/><path d="M8.5 8.5a10 10 0 0 1 11 1.5M5 12a14 14 0 0 1 3-2M12 20h.01M2 8.8A17 17 0 0 1 8 5.4"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  invite: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
};

export function icon(name, className = "") {
  const span = document.createElement("span");
  span.className = `icon ${className}`.trim();
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
  return span;
}

function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props && typeof props === "object" && !(props instanceof Node)) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class" || key === "className") node.className = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "html") node.innerHTML = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, value);
    }
    append(node, children);
  } else if (props !== undefined) {
    append(node, [props, ...children]);
  }
  return node;
}

export function clear(node) {
  node.replaceChildren();
  return node;
}

export function initials(name) {
  return String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});
const relativeFormatter = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });

export function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return dateFormatter.format(date);
}

export function formatDateTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${dateFormatter.format(date)} à ${timeFormatter.format(date)}`;
}

export function relativeTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diff = (date.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "à l'instant";
  if (abs < 3600) return relativeFormatter.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return relativeFormatter.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return relativeFormatter.format(Math.round(diff / 86400), "day");
  return formatDate(iso);
}

export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function uid() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = el("textarea", {
      style: "position:fixed;opacity:0;pointer-events:none",
    });
    area.value = value;
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function toast(message, { type = "info", duration = 4000, action } = {}) {
  const root = document.getElementById("toasts");
  if (!root) return;
  const node = el(
    "div",
    { class: `toast toast-${type}`, role: "status" },
    el("span", { class: "toast-message", text: message }),
  );
  if (action) {
    node.append(
      el(
        "button",
        {
          class: "toast-action",
          type: "button",
          onclick: () => {
            action.onClick?.();
            node.remove();
          },
        },
        action.label,
      ),
    );
  }
  node.append(
    el(
      "button",
      {
        class: "toast-close",
        type: "button",
        "aria-label": "Fermer",
        onclick: () => node.remove(),
      },
      icon("x"),
    ),
  );
  root.append(node);
  setTimeout(() => node.remove(), duration);
}

let modalOpen = false;

export function isModalOpen() {
  return modalOpen;
}

export function modal({ title, body, footer, onClose, size = "normal" }) {
  modalOpen = true;
  const previousFocus = document.activeElement;
  const overlay = el("div", {
    class: "modal-overlay",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": title || "Fenêtre",
  });
  const close = () => {
    if (!overlay.isConnected) return;
    overlay.remove();
    modalOpen = document.querySelectorAll(".modal-overlay").length > 0;
    document.removeEventListener("keydown", onKeydown, true);
    if (previousFocus instanceof HTMLElement) previousFocus.focus();
    onClose?.();
  };
  const onKeydown = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  };
  const panel = el(
    "div",
    { class: `modal modal-${size}` },
    el(
      "header",
      { class: "modal-header" },
      el("h2", { text: title }),
      el(
        "button",
        {
          class: "icon-button",
          type: "button",
          "aria-label": "Fermer",
          onclick: close,
        },
        icon("x"),
      ),
    ),
    el("div", { class: "modal-body" }, body),
    footer ? el("footer", { class: "modal-footer" }, footer) : null,
  );
  overlay.append(panel);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener("keydown", onKeydown, true);
  document.body.append(overlay);
  const focusTarget = panel.querySelector(
    "input:not([type=hidden]), select, textarea, button",
  );
  focusTarget?.focus();
  return { close, overlay, panel };
}

export function confirmDialog({
  title = "Confirmer",
  message,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  danger = false,
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      dialog.close();
    };
    const dialog = modal({
      title,
      body: el("p", { class: "confirm-message", text: message }),
      footer: [
        el(
          "button",
          { class: "button ghost", type: "button", onclick: () => finish(false) },
          cancelLabel,
        ),
        el(
          "button",
          {
            class: `button ${danger ? "danger" : "primary"}`,
            type: "button",
            onclick: () => finish(true),
          },
          confirmLabel,
        ),
      ],
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      },
    });
  });
}

export function spinner(label = "Chargement…") {
  return el(
    "div",
    { class: "loading-state", role: "status" },
    el("span", { class: "spinner", "aria-hidden": "true" }),
    el("span", { text: label }),
  );
}

export function emptyState({ iconName = "cart", title, text, action }) {
  return el(
    "div",
    { class: "empty-state" },
    el("div", { class: "empty-icon" }, icon(iconName)),
    el("h3", { text: title }),
    text ? el("p", { text }) : null,
    action || null,
  );
}
