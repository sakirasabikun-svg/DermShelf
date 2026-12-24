import {
  authApi,
  clearAuth,
  escapeHtml,
  getStoredUser,
  getToken,
  productsApi,
  setAuth,
} from "./api.js";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      {
        id: "dashboard",
        href: "dashboard.html",
        text: "Dashboard",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`,
      },
      {
        id: "shelf",
        href: "shelf.html",
        text: "My Shelf",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M4 15h16"/><path d="M7 7V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v3"/><path d="M14 7V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2"/><path d="M8 15v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v4"/><path d="M4 19h16"/></svg>`,
      },
      {
        id: "routine",
        href: "routine.html",
        text: "AM / PM Routine",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
      },
      {
        id: "expiry",
        href: "expiry.html",
        text: "Expiry Tracker",
        badgeId: "nav-badge-expiry",
        badgeClass: "warning",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
      },
    ],
  },
  {
    label: "Skin Lab",
    items: [
      {
        id: "ingredients",
        href: "ingredients.html",
        text: "Ingredient Lab",
        badgeId: "nav-badge-conflicts",
        badgeClass: "danger",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6.5L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.5V3"/><path d="M8.5 14h7"/></svg>`,
      },
      {
        id: "lookup",
        href: "lookup.html",
        text: "Live Lookup",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
      },
    ],
  },
  {
    label: "Daily Skin Hub",
    items: [
      {
        id: "climate",
        href: "climate.html",
        text: "Skin Forecast",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
      },
      {
        id: "journal",
        href: "journal.html",
        text: "Skin Journal",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
      },
      {
        id: "tips",
        href: "tips.html",
        text: "Daily Tips",
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M8.5 14a4.5 4.5 0 1 1 7 0c-.6.6-1 1.4-1 2.2V17h-5v-.8c0-.8-.4-1.6-1-2.2Z"/><path d="M10 21h4"/></svg>`,
      },
    ],
  },
];

let toastTimer = null;

export function showToast(message, type = "") {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.textContent = String(message ?? "");
  toast.className = `toast ${type}`.trim();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3200);
}

export function updateNavBadges({ conflicts = 0, expiring = 0 } = {}) {
  const conflictCount = Math.max(0, Number(conflicts) || 0);
  const expiryCount = Math.max(0, Number(expiring) || 0);

  const conflictBadge = document.getElementById("nav-badge-conflicts");
  const expiryBadge = document.getElementById("nav-badge-expiry");

  if (conflictBadge) {
    conflictBadge.textContent = String(conflictCount);
    conflictBadge.classList.toggle("hidden", conflictCount <= 0);
  }
  if (expiryBadge) {
    expiryBadge.textContent = String(expiryCount);
    expiryBadge.classList.toggle("hidden", expiryCount <= 0);
  }
}

export async function refreshNavBadges() {
  if (!getToken()) return;
  try {
    const [conflictRes, expiryRes] = await Promise.all([
      productsApi.conflicts(),
      productsApi.expiring(30),
    ]);
    const conflicts =
      Number(conflictRes?.count) ||
      (Array.isArray(conflictRes?.conflicts) ? conflictRes.conflicts.length : 0);
    const expiredCount = Array.isArray(expiryRes?.expired)
      ? expiryRes.expired.length
      : 0;
    const soonCount = Array.isArray(expiryRes?.expiringSoon)
      ? expiryRes.expiringSoon.length
      : 0;
    updateNavBadges({ conflicts, expiring: expiredCount + soonCount });
  } catch {
    // Keep current badge state silently if background fetch fails
  }
}

function renderSidebarNav(activePage) {
  return NAV_GROUPS.map((group) => {
    const links = group.items
      .map((item) => {
        const isActive = item.id === activePage;
        const activeClass = isActive ? "active" : "";
        const ariaCurrent = isActive ? ' aria-current="page"' : "";
        const badgeHtml = item.badgeId
          ? `<span id="${item.badgeId}" class="nav-badge ${item.badgeClass} hidden">0</span>`
          : "";
        return `
          <a href="${item.href}" class="nav-link ${activeClass}"${ariaCurrent}>
            ${item.icon}
            <span>${item.text}</span>
            ${badgeHtml}
          </a>
        `;
      })
      .join("");
    return `<div class="nav-section-label">${group.label}</div>${links}`;
  }).join("");
}

function applyUserInfo(user) {
  const name = String(user?.name || "Member").trim() || "Member";
  const email = String(user?.email || "").trim();
  const initials =
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "DS";

  const avatarEl = document.getElementById("sidebar-avatar");
  const nameEl = document.getElementById("sidebar-user-name");
  const emailEl = document.getElementById("sidebar-user-email");

  if (avatarEl) avatarEl.textContent = initials;
  if (nameEl) nameEl.textContent = name;
  if (emailEl) emailEl.textContent = email;
}

export async function initAppLayout({
  activePage,
  title,
  subtitle = "",
  topbarActions = "",
  autoBadges = true,
} = {}) {
  if (!getToken()) {
    window.location.href = "auth.html";
    return null;
  }

  const pageMain = document.getElementById("page-content");
  const shell = document.createElement("div");
  shell.className = "app-shell";

  shell.innerHTML = `
    <div id="sidebar-backdrop" class="sidebar-backdrop hidden"></div>
    <aside id="sidebar" class="sidebar" aria-label="Primary navigation">
      <div class="sidebar-head">
        <a href="dashboard.html" class="brand-link">
          <div class="brand-mark sm">DS</div>
          <div class="brand-wordmark">
            <strong>DermShelf</strong>
            <span>Apothecary Suite</span>
          </div>
        </a>
      </div>
      <nav class="sidebar-nav">${renderSidebarNav(activePage)}</nav>
      <div class="sidebar-footer">
        <div class="sidebar-user">
          <div id="sidebar-avatar" class="user-avatar">DS</div>
          <div class="user-meta">
            <span id="sidebar-user-name" class="user-name-text">Loading...</span>
            <span id="sidebar-user-email" class="user-email-text"></span>
          </div>
        </div>
        <button type="button" id="sidebar-logout" class="btn btn-secondary btn-sm btn-full">Logout</button>
      </div>
    </aside>
    <div class="app-main">
      <header class="app-topbar">
        <div class="topbar-left">
          <button
            type="button"
            id="menu-toggle"
            class="menu-toggle"
            aria-label="Toggle navigation"
            aria-expanded="false"
            aria-controls="sidebar"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></svg>
          </button>
          <div>
            <h1 class="page-title">${escapeHtml(title || "DermShelf")}</h1>
            ${subtitle ? `<p class="page-subtitle">${escapeHtml(subtitle)}</p>` : ""}
          </div>
        </div>
        <div class="topbar-right">${topbarActions}</div>
      </header>
      <main id="layout-content-slot" class="page-content"></main>
    </div>
  `;

  if (pageMain) {
    const slot = shell.querySelector("#layout-content-slot");
    while (pageMain.firstChild) {
      slot.appendChild(pageMain.firstChild);
    }
    pageMain.replaceWith(shell);
  } else {
    document.body.prepend(shell);
  }

  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const toggleBtn = document.getElementById("menu-toggle");
  const logoutBtn = document.getElementById("sidebar-logout");

  function setSidebarOpen(open) {
    sidebar?.classList.toggle("open", open);
    backdrop?.classList.toggle("hidden", !open);
    toggleBtn?.setAttribute("aria-expanded", String(open));
  }

  toggleBtn?.addEventListener("click", () => {
    setSidebarOpen(!sidebar?.classList.contains("open"));
  });

  backdrop?.addEventListener("click", () => setSidebarOpen(false));

  sidebar?.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth <= 860) setSidebarOpen(false);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebar?.classList.contains("open")) {
      setSidebarOpen(false);
    }
  });

  logoutBtn?.addEventListener("click", () => {
    clearAuth();
    window.location.href = "index.html";
  });

  const cached = getStoredUser();
  if (cached) applyUserInfo(cached);

  try {
    const data = await authApi.me();
    const user = data?.user || data;
    setAuth(getToken(), user);
    applyUserInfo(user);
    if (autoBadges) refreshNavBadges();
    return user;
  } catch (err) {
    if (err?.status === 401) {
      return null;
    }
    const fallbackUser = cached || { name: "Member", email: "" };
    applyUserInfo(fallbackUser);
    return fallbackUser;
  }
}