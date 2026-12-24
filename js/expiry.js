import {
  escapeHtml,
  formatDate,
  formatDaysText,
  productsApi,
} from "./api.js";
import { initAppLayout, showToast, updateNavBadges } from "./layout.js";

const ALLOWED_WINDOWS = new Set([30, 60, 90]);

let selectedDays = 30;
let requestSeq = 0;

let allProducts = [];
let expiredProducts = [];
let expiringSoonProducts = [];
let conflictCount = 0;
let hasLoadedOnce = false;

let statExpiredEl = null;
let statSoonEl = null;
let statSoonHintEl = null;
let statSafeEl = null;
let statMissingEl = null;

let tabsEl = null;
let searchInputEl = null;

let expiredBadgeEl = null;
let expiredListEl = null;
let soonTitleEl = null;
let soonBadgeEl = null;
let soonListEl = null;
let safeBadgeEl = null;
let safeListEl = null;
let missingBadgeEl = null;
let missingListEl = null;

function getProductId(product) {
  return String(product?._id || product?.id || "");
}

function getSlotBadgeClass(slot) {
  const normalized = String(slot || "BOTH").toUpperCase();
  if (normalized === "AM") return "badge-am";
  if (normalized === "PM") return "badge-pm";
  return "badge-both";
}

function formatCategory(category) {
  const text = String(category || "other").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Other";
}

function getDaysRemaining(expiryDate) {
  if (!expiryDate) return null;
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return null;
  const now = new Date();
  const todayStart = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const expiryStart = Date.UTC(
    exp.getUTCFullYear(),
    exp.getUTCMonth(),
    exp.getUTCDate()
  );
  return Math.round((expiryStart - todayStart) / (1000 * 60 * 60 * 24));
}

function matchesSearch(product, query) {
  if (!query) return true;
  const ingredients = Array.isArray(product?.ingredients)
    ? product.ingredients
    : [];
  const haystack = [
    product?.name,
    product?.brand,
    product?.category,
    product?.routineSlot,
    ...ingredients,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function splitRemainingProducts(products, thresholdDays) {
  const safe = [];
  const missing = [];

  for (const product of products) {
    const days = getDaysRemaining(product?.expiryDate);
    if (days === null) {
      missing.push(product);
    } else if (days > thresholdDays) {
      safe.push({ ...product, daysRemaining: days });
    }
  }

  safe.sort((a, b) => a.daysRemaining - b.daysRemaining);
  missing.sort((a, b) =>
    String(a?.name || "").localeCompare(String(b?.name || ""))
  );

  return { safe, missing };
}

function countFlaggedWithin30Days(products) {
  let count = 0;
  for (const product of products) {
    const days = getDaysRemaining(product?.expiryDate);
    if (days !== null && days <= 30) {
      count += 1;
    }
  }
  return count;
}

function updateActiveTabUi() {
  if (!tabsEl) return;
  tabsEl.querySelectorAll(".expiry-tab").forEach((btn) => {
    const days = Number(btn.dataset.days);
    const active = days === selectedDays;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function renderLoadingLists() {
  const skeleton = Array.from({ length: 2 })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
      </div>
    `
    )
    .join("");

  if (expiredListEl) expiredListEl.innerHTML = skeleton;
  if (soonListEl) soonListEl.innerHTML = skeleton;
  if (safeListEl) safeListEl.innerHTML = skeleton;
  if (missingListEl) missingListEl.innerHTML = skeleton;
}

function renderLoadError(message) {
  const errHtml = `
    <div class="alert-item high">
      <div class="alert-top">
        <span class="alert-title">Could not load expiry data</span>
        <span class="badge badge-danger">Offline</span>
      </div>
      <p class="alert-desc">${escapeHtml(message)}</p>
      <div>
        <button type="button" class="btn btn-primary btn-sm" data-retry="expiry">Retry</button>
      </div>
    </div>
  `;

  if (expiredListEl) expiredListEl.innerHTML = errHtml;
  if (soonListEl) soonListEl.innerHTML = errHtml;
  if (safeListEl) safeListEl.innerHTML = "";
  if (missingListEl) missingListEl.innerHTML = "";

  document
    .querySelectorAll('[data-retry="expiry"]')
    .forEach((btn) => btn.addEventListener("click", () => loadExpiryData()));
}

function renderExpiryItem(product, { level, badgeClass }) {
  const id = getProductId(product);
  const slot = String(product.routineSlot || "BOTH").toUpperCase();
  const brand = product.brand || "Unbranded";
  const category = formatCategory(product.category);
  const days = Number(product.daysRemaining);
  const daysLabel = formatDaysText(days);
  const expText = formatDate(product.expiryDate);

  return `
    <article class="alert-item ${level}" data-id="${escapeHtml(id)}">
      <div class="alert-top">
        <div>
          <span class="alert-title">${escapeHtml(product.name)}</span>
          <p class="alert-desc">
            ${escapeHtml(brand)} · ${escapeHtml(category)} · Exp ${escapeHtml(expText)}
          </p>
        </div>
        <div class="product-meta">
          <span class="badge ${getSlotBadgeClass(slot)}">${escapeHtml(slot)}</span>
          <span class="badge ${badgeClass} tabular">${escapeHtml(daysLabel)}</span>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:0.2rem;">
        <a href="shelf.html?edit=${encodeURIComponent(id)}" class="btn btn-secondary btn-sm">Edit</a>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          data-action="delete"
          data-id="${escapeHtml(id)}"
        >Delete</button>
      </div>
    </article>
  `;
}

function renderMissingItem(product) {
  const id = getProductId(product);
  const slot = String(product.routineSlot || "BOTH").toUpperCase();
  const brand = product.brand || "Unbranded";
  const category = formatCategory(product.category);

  return `
    <article class="alert-item" data-id="${escapeHtml(id)}">
      <div class="alert-top">
        <div>
          <span class="alert-title">${escapeHtml(product.name)}</span>
          <p class="alert-desc">${escapeHtml(brand)} · ${escapeHtml(category)}</p>
        </div>
        <span class="badge ${getSlotBadgeClass(slot)}">${escapeHtml(slot)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:0.25rem;">
        <input
          type="date"
          aria-label="Set expiry date for ${escapeHtml(product.name)}"
          style="width:auto;min-width:155px;padding:0.4rem 0.6rem;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--surface);color:var(--text);"
        />
        <button
          type="button"
          class="btn btn-primary btn-sm"
          data-action="save-date"
          data-id="${escapeHtml(id)}"
        >Save Date</button>
        <a href="shelf.html?edit=${encodeURIComponent(id)}" class="btn btn-ghost btn-sm">Edit</a>
      </div>
    </article>
  `;
}

function renderView() {
  const query = String(searchInputEl?.value || "").trim().toLowerCase();
  const { safe, missing } = splitRemainingProducts(allProducts, selectedDays);

  if (statExpiredEl) statExpiredEl.textContent = String(expiredProducts.length);
  if (statSoonEl) statSoonEl.textContent = String(expiringSoonProducts.length);
  if (statSoonHintEl) {
    statSoonHintEl.textContent = `Due within ${selectedDays} days`;
  }
  if (statSafeEl) statSafeEl.textContent = String(safe.length);
  if (statMissingEl) statMissingEl.textContent = String(missing.length);
  if (soonTitleEl) {
    soonTitleEl.textContent = `Expiring Soon (Next ${selectedDays} Days)`;
  }

  const flagged30 =
    selectedDays === 30
      ? expiredProducts.length + expiringSoonProducts.length
      : countFlaggedWithin30Days(allProducts);

  updateNavBadges({
    conflicts: conflictCount,
    expiring: flagged30,
  });

  const filteredExpired = expiredProducts.filter((p) => matchesSearch(p, query));
  const filteredSoon = expiringSoonProducts.filter((p) =>
    matchesSearch(p, query)
  );
  const filteredSafe = safe.filter((p) => matchesSearch(p, query));
  const filteredMissing = missing.filter((p) => matchesSearch(p, query));

  if (expiredBadgeEl) {
    expiredBadgeEl.textContent = String(filteredExpired.length);
  }
  if (soonBadgeEl) {
    soonBadgeEl.textContent = String(filteredSoon.length);
  }
  if (safeBadgeEl) {
    safeBadgeEl.textContent = String(filteredSafe.length);
  }
  if (missingBadgeEl) {
    missingBadgeEl.textContent = String(filteredMissing.length);
  }

  if (expiredListEl) {
    if (filteredExpired.length === 0) {
      expiredListEl.innerHTML = `
        <div class="alert-item safe">
          <div class="alert-top">
            <span class="alert-title">${query ? "No matching expired products" : "No expired products"}</span>
            <span class="badge badge-safe">Clean shelf</span>
          </div>
          <p class="alert-desc">${
            query
              ? "Try clearing your search term to see all expired items."
              : "None of your tracked formulas are past their expiry date."
          }</p>
        </div>
      `;
    } else {
      expiredListEl.innerHTML = filteredExpired
        .map((product) =>
          renderExpiryItem(product, {
            level: "high",
            badgeClass: "badge-danger",
          })
        )
        .join("");
    }
  }

  if (soonListEl) {
    if (filteredSoon.length === 0) {
      soonListEl.innerHTML = `
        <div class="alert-item safe">
          <div class="alert-top">
            <span class="alert-title">${query ? "No matching upcoming expiries" : `Nothing due within ${selectedDays} days`}</span>
            <span class="badge badge-safe">All clear</span>
          </div>
          <p class="alert-desc">${
            query
              ? "Try clearing your search or switching to a wider day window."
              : "Switch to a wider window above (60 or 90 days) to plan ahead."
          }</p>
        </div>
      `;
    } else {
      soonListEl.innerHTML = filteredSoon
        .map((product) => {
          const days = Number(product.daysRemaining);
          const urgent = days <= 7;
          return renderExpiryItem(product, {
            level: urgent ? "high" : "medium",
            badgeClass: urgent ? "badge-danger" : "badge-warning",
          });
        })
        .join("");
    }
  }

  if (safeListEl) {
    if (filteredSafe.length === 0) {
      safeListEl.innerHTML = `
        <div class="empty-state">
          <h3>${query ? "No matching fresh items" : `No items beyond ${selectedDays} days`}</h3>
          <p>${
            query
              ? "Try another search term."
              : "Products with expiry dates further out than this window will appear here."
          }</p>
        </div>
      `;
    } else {
      safeListEl.innerHTML = filteredSafe
        .map((product) =>
          renderExpiryItem(product, {
            level: "safe",
            badgeClass: "badge-safe",
          })
        )
        .join("");
    }
  }

  if (missingListEl) {
    if (filteredMissing.length === 0) {
      missingListEl.innerHTML = `
        <div class="alert-item safe">
          <div class="alert-top">
            <span class="alert-title">${query ? "No matching undated products" : "All products have expiry dates"}</span>
            <span class="badge badge-safe">Complete</span>
          </div>
          <p class="alert-desc">${
            query
              ? "Try clearing your search term."
              : "Every product on your shelf is being tracked for freshness."
          }</p>
        </div>
      `;
    } else {
      missingListEl.innerHTML = filteredMissing.map(renderMissingItem).join("");
    }
  }
}

async function loadExpiryData({ notify = false } = {}) {
  const currentSeq = ++requestSeq;
  const refreshBtn = document.getElementById("btn-refresh-expiry");

  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (!hasLoadedOnce) {
    renderLoadingLists();
  }

  try {
    const [expiryRes, productsRes, conflictsRes] = await Promise.all([
      productsApi.expiring(selectedDays),
      productsApi.list(),
      productsApi.conflicts().catch(() => ({ count: 0, conflicts: [] })),
    ]);

    if (currentSeq !== requestSeq) return;

    expiredProducts = Array.isArray(expiryRes?.expired)
      ? expiryRes.expired
      : [];
    expiringSoonProducts = Array.isArray(expiryRes?.expiringSoon)
      ? expiryRes.expiringSoon
      : [];
    allProducts = Array.isArray(productsRes?.products)
      ? productsRes.products
      : [];
    conflictCount =
      Number(conflictsRes?.count) ||
      (Array.isArray(conflictsRes?.conflicts)
        ? conflictsRes.conflicts.length
        : 0);

    hasLoadedOnce = true;
    renderView();

    if (notify) {
      showToast(`Expiry tracker updated (${selectedDays}-day window).`, "success");
    }
  } catch (err) {
    if (currentSeq !== requestSeq) return;
    renderLoadError(
      err?.message || "Cannot reach DermShelf backend on port 5000."
    );
    if (notify) {
      showToast(err?.message || "Could not refresh expiry tracker.", "error");
    }
  } finally {
    if (currentSeq === requestSeq && refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

async function handleDelete(id, btn) {
  const product = allProducts.find((item) => getProductId(item) === id);
  const name = product?.name || "this product";

  const confirmed = window.confirm(
    `Delete "${name}" from your shelf? This action cannot be undone.`
  );
  if (!confirmed) return;

  btn.disabled = true;
  btn.textContent = "Deleting...";

  try {
    await productsApi.remove(id);
    showToast(`Deleted "${name}".`, "success");
    await loadExpiryData();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Delete";
    showToast(err?.message || "Could not delete product.", "error");
  }
}

async function handleSaveDate(id, btn) {
  const card = btn.closest("article");
  const input = card?.querySelector('input[type="date"]');
  const dateValue = input?.value?.trim() || "";

  if (!dateValue) {
    showToast("Please pick an expiry date first.", "error");
    input?.focus();
    return;
  }

  const product = allProducts.find((item) => getProductId(item) === id);
  const name = product?.name || "product";

  btn.disabled = true;
  btn.textContent = "Saving...";

  try {
    await productsApi.update(id, { expiryDate: dateValue });
    showToast(`Saved expiry date for "${name}".`, "success");
    await loadExpiryData();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Save Date";
    showToast(err?.message || "Could not update expiry date.", "error");
  }
}

function handleListClick(event) {
  const deleteBtn = event.target.closest('[data-action="delete"]');
  if (deleteBtn?.dataset.id) {
    handleDelete(deleteBtn.dataset.id, deleteBtn);
    return;
  }

  const saveDateBtn = event.target.closest('[data-action="save-date"]');
  if (saveDateBtn?.dataset.id) {
    handleSaveDate(saveDateBtn.dataset.id, saveDateBtn);
  }
}

async function init() {
  const user = await initAppLayout({
    activePage: "expiry",
    title: "Expiry Tracker",
    subtitle: "Spot expired items and stay ahead of upcoming 30, 60, or 90 day expiries",
    autoBadges: false,
    topbarActions: `
      <button type="button" id="btn-refresh-expiry" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="shelf.html?action=add" class="btn btn-primary btn-sm">+ Add Product</a>
    `,
  });

  if (!user) return;

  statExpiredEl = document.getElementById("expiry-expired-count");
  statSoonEl = document.getElementById("expiry-soon-count");
  statSoonHintEl = document.getElementById("expiry-soon-hint");
  statSafeEl = document.getElementById("expiry-safe-count");
  statMissingEl = document.getElementById("expiry-missing-count");

  tabsEl = document.getElementById("expiry-window-tabs");
  searchInputEl = document.getElementById("expiry-search");

  expiredBadgeEl = document.getElementById("expiry-expired-badge");
  expiredListEl = document.getElementById("expiry-expired-list");
  soonTitleEl = document.getElementById("expiry-soon-title");
  soonBadgeEl = document.getElementById("expiry-soon-badge");
  soonListEl = document.getElementById("expiry-soon-list");
  safeBadgeEl = document.getElementById("expiry-safe-badge");
  safeListEl = document.getElementById("expiry-safe-list");
  missingBadgeEl = document.getElementById("expiry-missing-badge");
  missingListEl = document.getElementById("expiry-missing-list");

  const params = new URLSearchParams(window.location.search);
  const paramDays = Number(params.get("days"));
  if (ALLOWED_WINDOWS.has(paramDays)) {
    selectedDays = paramDays;
  }
  updateActiveTabUi();

  document
    .getElementById("btn-refresh-expiry")
    ?.addEventListener("click", () => loadExpiryData({ notify: true }));

  tabsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest(".expiry-tab");
    if (!btn) return;
    const days = Number(btn.dataset.days);
    if (!ALLOWED_WINDOWS.has(days) || days === selectedDays) return;
    selectedDays = days;
    updateActiveTabUi();
    loadExpiryData();
  });

  searchInputEl?.addEventListener("input", renderView);

  expiredListEl?.addEventListener("click", handleListClick);
  soonListEl?.addEventListener("click", handleListClick);
  safeListEl?.addEventListener("click", handleListClick);
  missingListEl?.addEventListener("click", handleListClick);

  await loadExpiryData();
}

init();