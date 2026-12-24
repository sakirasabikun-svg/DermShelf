import {
  buildClimateAdvice,
  escapeHtml,
  formatDate,
  formatDaysText,
  getSavedCity,
  getSkinClimate,
  getUvMeta,
  productsApi,
} from "./api.js";
import { initAppLayout, showToast, updateNavBadges } from "./layout.js";

const ALLOWED_SLOTS = new Set(["AM", "PM", "BOTH"]);

const AM_CATEGORY_ORDER = {
  cleanser: 1,
  toner: 2,
  serum: 3,
  treatment: 4,
  moisturizer: 5,
  sunscreen: 6,
  other: 7,
};

const PM_CATEGORY_ORDER = {
  cleanser: 1,
  toner: 2,
  treatment: 3,
  serum: 4,
  moisturizer: 5,
  other: 6,
  sunscreen: 7,
};

let allProducts = [];
let allConflicts = [];
let expiredCount = 0;
let expiringSoonCount = 0;
let isLoading = false;

let statAmEl = null;
let statPmEl = null;
let statBothEl = null;
let statSlotConflictsEl = null;
let climateNoteEl = null;
let conflictsBannerEl = null;
let amCountBadgeEl = null;
let pmCountBadgeEl = null;
let amConflictStripEl = null;
let pmConflictStripEl = null;
let amListEl = null;
let pmListEl = null;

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

function getLayerTip(category, slot) {
  const cat = String(category || "other").toLowerCase();
  if (cat === "cleanser") return "Wash gently & pat damp";
  if (cat === "toner") return "Apply to clean skin";
  if (cat === "serum") return "Thin targeted layer";
  if (cat === "treatment") {
    return slot === "AM" ? "Follow with SPF 30+" : "Apply on dry skin if strong";
  }
  if (cat === "moisturizer") return "Seal in hydration";
  if (cat === "sunscreen") {
    return slot === "PM"
      ? "Tip: usually best moved to AM"
      : "Final AM step (generous layer)";
  }
  return "Follow product directions";
}

function sortByRoutineOrder(products, slot) {
  const orderMap = slot === "AM" ? AM_CATEGORY_ORDER : PM_CATEGORY_ORDER;
  return [...products].sort((a, b) => {
    const rankA = orderMap[String(a.category || "other").toLowerCase()] ?? 99;
    const rankB = orderMap[String(b.category || "other").toLowerCase()] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

function getSlotConflicts(slot) {
  const targetSlot = slot === "AM" ? "AM" : "PM";
  return allConflicts.filter((conflict) => {
    if (!conflict?.sameRoutineSlot) return false;
    const involved = Array.isArray(conflict.products) ? conflict.products : [];
    const inSlot = involved.filter((prod) => {
      const pSlot = String(prod?.routineSlot || "BOTH").toUpperCase();
      return pSlot === targetSlot || pSlot === "BOTH";
    });
    return (
      inSlot.length >= 2 || (involved.length === 1 && inSlot.length === 1)
    );
  });
}

function getFlaggedProductSeverityMap(conflicts) {
  const map = new Map();
  for (const conflict of conflicts) {
    const severity = conflict?.severity === "high" ? "high" : "medium";
    const items = Array.isArray(conflict?.products) ? conflict.products : [];
    for (const prod of items) {
      const id = getProductId(prod);
      if (!id) continue;
      const existing = map.get(id);
      if (!existing || severity === "high") {
        map.set(id, severity);
      }
    }
  }
  return map;
}

function renderSummary(amProducts, pmProducts, bothCount, sameSlotConflicts) {
  if (statAmEl) statAmEl.textContent = String(amProducts.length);
  if (statPmEl) statPmEl.textContent = String(pmProducts.length);
  if (statBothEl) statBothEl.textContent = String(bothCount);
  if (statSlotConflictsEl) {
    statSlotConflictsEl.textContent = String(sameSlotConflicts.length);
  }

  updateNavBadges({
    conflicts: allConflicts.length,
    expiring: expiredCount + expiringSoonCount,
  });
}

function renderConflictsBanner(sameSlotConflicts) {
  if (!conflictsBannerEl) return;

  if (allConflicts.length === 0) {
    conflictsBannerEl.innerHTML = `
      <div class="alert-item safe">
        <div class="alert-top">
          <span class="alert-title">No routine conflicts detected</span>
          <span class="badge badge-safe">Balanced</span>
        </div>
        <p class="alert-desc">Your AM and PM layering order has no flagged ingredient clashes.</p>
      </div>
    `;
    return;
  }

  if (sameSlotConflicts.length === 0) {
    conflictsBannerEl.innerHTML = `
      <div class="alert-item safe">
        <div class="alert-top">
          <span class="alert-title">All clashing actives are safely split across slots</span>
          <span class="badge badge-safe">${allConflicts.length} separated</span>
        </div>
        <p class="alert-desc">
          You have ingredient pairs that normally conflict, but they sit in separate AM and PM routines. Keep them apart to reduce irritation risk.
        </p>
      </div>
    `;
    return;
  }

  const rows = sameSlotConflicts
    .map((conflict) => {
      const severity = conflict?.severity === "high" ? "high" : "medium";
      const pairLabel = Array.isArray(conflict.pair)
        ? conflict.pair.map((p) => String(p).toUpperCase()).join(" + ")
        : "Ingredient Pair";
      const names = Array.isArray(conflict.products)
        ? conflict.products
            .map(
              (p) =>
                `${escapeHtml(p.name)} (${escapeHtml(String(p.routineSlot || "BOTH").toUpperCase())})`
            )
            .join(", ")
        : "";
      const matched = Array.isArray(conflict.matchedIngredients)
        ? conflict.matchedIngredients
            .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
            .join("")
        : "";

      return `
        <article class="alert-item ${severity}">
          <div class="alert-top">
            <span class="alert-title">${escapeHtml(pairLabel)}</span>
            <div class="product-meta">
              <span class="badge ${severity === "high" ? "badge-danger" : "badge-warning"}">
                ${severity === "high" ? "High risk" : "Medium risk"}
              </span>
              <span class="badge badge-danger">Same slot</span>
            </div>
          </div>
          <p class="alert-desc">${escapeHtml(conflict.reason || "Potential irritation when layered together.")}</p>
          ${names ? `<p class="alert-desc"><strong>Switch slot on one:</strong> ${names}</p>` : ""}
          ${matched ? `<div class="chip-list">${matched}</div>` : ""}
        </article>
      `;
    })
    .join("");

  conflictsBannerEl.innerHTML = `<div class="alert-stack">${rows}</div>`;
}

function renderColumnConflictStrip(container, slotConflicts, slotLabel) {
  if (!container) return;

  if (slotConflicts.length === 0) {
    container.innerHTML = "";
    container.classList.add("hidden");
    return;
  }

  const hasHigh = slotConflicts.some((c) => c?.severity === "high");
  const levelClass = hasHigh ? "high" : "medium";
  const pairs = slotConflicts
    .map((c) =>
      Array.isArray(c.pair)
        ? c.pair.map((p) => String(p).toUpperCase()).join(" + ")
        : "Conflict"
    )
    .map((label) => escapeHtml(label))
    .join(", ");

  container.classList.remove("hidden");
  container.innerHTML = `
    <div class="alert-item ${levelClass}">
      <div class="alert-top">
        <span class="alert-title">${slotConflicts.length} ${escapeHtml(slotLabel)} conflict${slotConflicts.length === 1 ? "" : "s"}</span>
        <span class="badge ${hasHigh ? "badge-danger" : "badge-warning"}">Action suggested</span>
      </div>
      <p class="alert-desc">Overlapping pair${slotConflicts.length === 1 ? "" : "s"}: ${pairs}. Use the slot selector on a step below to separate them.</p>
    </div>
  `;
}

function renderRoutineColumn(listEl, countBadgeEl, products, slot, slotConflicts) {
  if (!listEl) return;

  if (countBadgeEl) {
    countBadgeEl.textContent = `${products.length} step${products.length === 1 ? "" : "s"}`;
  }

  if (products.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <h3>No ${escapeHtml(slot)} steps yet</h3>
        <p>Assign products to ${escapeHtml(slot)} or BOTH from My Shelf to build your ${slot === "AM" ? "morning" : "evening"} lineup.</p>
        <a href="shelf.html?action=add&routineSlot=${escapeHtml(slot)}" class="btn btn-primary btn-sm">+ Add ${escapeHtml(slot)} Product</a>
      </div>
    `;
    return;
  }

  const flaggedMap = getFlaggedProductSeverityMap(slotConflicts);
  const sorted = sortByRoutineOrder(products, slot);

  listEl.innerHTML = sorted
    .map((product, index) => {
      const id = getProductId(product);
      const currentSlot = String(product.routineSlot || "BOTH").toUpperCase();
      const brand = product.brand ? `${product.brand} · ` : "";
      const category = String(product.category || "other").toLowerCase();
      const days = getDaysRemaining(product.expiryDate);
      const conflictSeverity = flaggedMap.get(id);

      const badges = [];
      badges.push(
        `<span class="badge ${getSlotBadgeClass(currentSlot)}">${escapeHtml(currentSlot)}</span>`
      );
      if (conflictSeverity) {
        badges.push(
          `<span class="badge ${conflictSeverity === "high" ? "badge-danger" : "badge-warning"}">${conflictSeverity === "high" ? "Conflict" : "Caution"}</span>`
        );
      }
      if (days !== null && days < 0) {
        badges.push(
          `<span class="badge badge-danger tabular">${escapeHtml(formatDaysText(days))}</span>`
        );
      } else if (days !== null && days <= 30) {
        badges.push(
          `<span class="badge badge-warning tabular">${escapeHtml(formatDaysText(days))}</span>`
        );
      }

      if (slot === "PM" && category === "sunscreen") {
        badges.push(`<span class="badge badge-warning">Move to AM?</span>`);
      }

      const expiryHint = product.expiryDate
        ? ` · Exp ${escapeHtml(formatDate(product.expiryDate))}`
        : "";

      return `
        <article class="routine-item" data-id="${escapeHtml(id)}">
          <div class="routine-order tabular">${index + 1}</div>
          <div class="routine-info">
            <strong>${escapeHtml(product.name)}</strong>
            <span>${escapeHtml(brand)}${escapeHtml(formatCategory(category))} · ${escapeHtml(getLayerTip(category, slot))}${expiryHint}</span>
            <div class="product-meta" style="margin-top:0.45rem;">
              ${badges.join("")}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:0.4rem;">
            <select
              class="filter-select"
              data-role="slot-select"
              data-id="${escapeHtml(id)}"
              data-prev-slot="${escapeHtml(currentSlot)}"
              aria-label="Routine slot for ${escapeHtml(product.name)}"
              style="min-width:90px;padding:0.36rem 0.55rem;font-size:0.8rem;"
            >
              <option value="AM"${currentSlot === "AM" ? " selected" : ""}>AM</option>
              <option value="PM"${currentSlot === "PM" ? " selected" : ""}>PM</option>
              <option value="BOTH"${currentSlot === "BOTH" ? " selected" : ""}>BOTH</option>
            </select>
            <a
              href="shelf.html?edit=${encodeURIComponent(id)}"
              class="btn btn-ghost btn-sm"
              style="padding:0.36rem 0.6rem;"
            >Edit</a>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderLoadingColumns() {
  const skeletonHtml = Array.from({ length: 3 })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
      </div>
    `
    )
    .join("");
  if (amListEl) amListEl.innerHTML = skeletonHtml;
  if (pmListEl) pmListEl.innerHTML = skeletonHtml;
}

function renderRoutineView() {
  const amProducts = allProducts.filter((p) => {
    const slot = String(p.routineSlot || "BOTH").toUpperCase();
    return slot === "AM" || slot === "BOTH";
  });
  const pmProducts = allProducts.filter((p) => {
    const slot = String(p.routineSlot || "BOTH").toUpperCase();
    return slot === "PM" || slot === "BOTH";
  });
  const bothCount = allProducts.filter(
    (p) => String(p.routineSlot || "BOTH").toUpperCase() === "BOTH"
  ).length;

  const sameSlotConflicts = allConflicts.filter((c) => c?.sameRoutineSlot);
  const amConflicts = getSlotConflicts("AM");
  const pmConflicts = getSlotConflicts("PM");

  renderSummary(amProducts, pmProducts, bothCount, sameSlotConflicts);
  renderConflictsBanner(sameSlotConflicts);
  renderColumnConflictStrip(amConflictStripEl, amConflicts, "AM");
  renderColumnConflictStrip(pmConflictStripEl, pmConflicts, "PM");
  renderRoutineColumn(amListEl, amCountBadgeEl, amProducts, "AM", amConflicts);
  renderRoutineColumn(pmListEl, pmCountBadgeEl, pmProducts, "PM", pmConflicts);
}

function showLoadError(message) {
  const errHtml = `
    <div class="empty-state">
      <h3>Could not load routine</h3>
      <p>${escapeHtml(message)}</p>
      <button type="button" class="btn btn-primary btn-sm" data-retry="routine">Retry</button>
    </div>
  `;
  if (amListEl) amListEl.innerHTML = errHtml;
  if (pmListEl) pmListEl.innerHTML = errHtml;
  document
    .querySelectorAll('[data-retry="routine"]')
    .forEach((btn) => btn.addEventListener("click", () => loadRoutineData()));
}

async function loadRoutineData({ notify = false } = {}) {
  if (isLoading) return;
  isLoading = true;

  const refreshBtn = document.getElementById("btn-refresh-routine");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (allProducts.length === 0) {
    renderLoadingColumns();
  }

  try {
    const [productsRes, conflictsRes, expiryRes] = await Promise.all([
      productsApi.list(),
      productsApi.conflicts().catch(() => ({ conflicts: [] })),
      productsApi.expiring(30).catch(() => ({ expired: [], expiringSoon: [] })),
    ]);

    allProducts = Array.isArray(productsRes?.products)
      ? productsRes.products
      : [];
    allConflicts = Array.isArray(conflictsRes?.conflicts)
      ? conflictsRes.conflicts
      : [];
    expiredCount = Array.isArray(expiryRes?.expired)
      ? expiryRes.expired.length
      : 0;
    expiringSoonCount = Array.isArray(expiryRes?.expiringSoon)
      ? expiryRes.expiringSoon.length
      : 0;

    renderRoutineView();

    if (notify) {
      showToast("Routine updated.", "success");
    }
  } catch (err) {
    showLoadError(
      err?.message || "Cannot reach DermShelf backend on port 5000."
    );
    if (notify) {
      showToast(err?.message || "Could not refresh routine.", "error");
    }
  } finally {
    isLoading = false;
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

async function loadClimateNote() {
  if (!climateNoteEl) return;
  const city = getSavedCity();
  try {
    const { weather, airQuality } = await getSkinClimate(
      city.latitude,
      city.longitude
    );
    const current = weather?.current || {};
    const uv = Number(current.uv_index ?? 0);
    const uvMeta = getUvMeta(uv);
    const advice = buildClimateAdvice(weather, airQuality);
    const spfTip = advice[0]?.advice || "";

    climateNoteEl.classList.remove("hidden");
    climateNoteEl.innerHTML = `
      <div class="notice-strip" style="justify-content:space-between;align-items:center;flex-wrap:wrap;">
        <div>
          <strong>Live AM Tip (${escapeHtml(city.name)} · UV ${uv.toFixed(1)} ${escapeHtml(uvMeta.label)}):</strong>
          ${escapeHtml(spfTip)}
        </div>
        <a href="climate.html" class="btn btn-secondary btn-sm">Skin Forecast</a>
      </div>
    `;
  } catch {
    climateNoteEl.classList.add("hidden");
  }
}

async function handleSlotChange(event) {
  const select = event.target.closest('[data-role="slot-select"]');
  if (!select) return;

  const id = select.dataset.id;
  const prevSlot = select.dataset.prevSlot || "BOTH";
  const nextSlot = String(select.value || "").toUpperCase();

  if (!id || !ALLOWED_SLOTS.has(nextSlot) || nextSlot === prevSlot) {
    return;
  }

  const product = allProducts.find((item) => getProductId(item) === id);
  const productName = product?.name || "Product";
  const prevSameSlotCount = allConflicts.filter((c) => c?.sameRoutineSlot).length;

  select.disabled = true;

  try {
    const res = await productsApi.update(id, { routineSlot: nextSlot });
    const updatedProduct = res?.product;
    const updatedConflicts = Array.isArray(res?.conflicts) ? res.conflicts : [];

    allProducts = allProducts.map((item) =>
      getProductId(item) === id
        ? updatedProduct || { ...item, routineSlot: nextSlot }
        : item
    );
    allConflicts = updatedConflicts;
    renderRoutineView();

    const newSameSlotCount = allConflicts.filter((c) => c?.sameRoutineSlot).length;
    if (newSameSlotCount < prevSameSlotCount) {
      showToast(
        `Moved "${productName}" to ${nextSlot} — resolved same-slot conflict!`,
        "success"
      );
    } else if (newSameSlotCount > prevSameSlotCount) {
      showToast(
        `Moved "${productName}" to ${nextSlot} — warning: same-slot conflict created.`,
        "error"
      );
    } else {
      showToast(`Moved "${productName}" to ${nextSlot}.`, "success");
    }
  } catch (err) {
    select.value = prevSlot;
    select.disabled = false;
    showToast(err?.message || "Could not update routine slot.", "error");
  }
}

async function init() {
  const user = await initAppLayout({
    activePage: "routine",
    title: "AM / PM Routine",
    subtitle: "Layer products in order and keep clashing actives in separate slots",
    autoBadges: false,
    topbarActions: `
      <button type="button" id="btn-refresh-routine" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="shelf.html?action=add" class="btn btn-primary btn-sm">+ Add Product</a>
    `,
  });

  if (!user) return;

  statAmEl = document.getElementById("routine-am-count");
  statPmEl = document.getElementById("routine-pm-count");
  statBothEl = document.getElementById("routine-both-count");
  statSlotConflictsEl = document.getElementById("routine-same-slot-conflicts");
  climateNoteEl = document.getElementById("routine-climate-note");
  conflictsBannerEl = document.getElementById("routine-conflicts-banner");
  amCountBadgeEl = document.getElementById("am-routine-count");
  pmCountBadgeEl = document.getElementById("pm-routine-count");
  amConflictStripEl = document.getElementById("am-conflict-strip");
  pmConflictStripEl = document.getElementById("pm-conflict-strip");
  amListEl = document.getElementById("am-routine-list");
  pmListEl = document.getElementById("pm-routine-list");

  document
    .getElementById("btn-refresh-routine")
    ?.addEventListener("click", () => {
      loadRoutineData({ notify: true });
      loadClimateNote();
    });

  amListEl?.addEventListener("change", handleSlotChange);
  pmListEl?.addEventListener("change", handleSlotChange);

  await Promise.all([loadRoutineData(), loadClimateNote()]);
}

init();