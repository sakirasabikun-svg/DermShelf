import {
  buildClimateAdvice,
  contentApi,
  escapeHtml,
  formatDate,
  formatDaysText,
  getAqiMeta,
  getSavedCity,
  getSkinClimate,
  getUvMeta,
  productsApi,
} from "./api.js";
import { initAppLayout, showToast, updateNavBadges } from "./layout.js";

const FALLBACK_TIPS = [
  {
    title: "Keep active exfoliants on separate nights",
    body: "Alternating retinoids with AHA or BHA treatments on different evenings helps maintain results while lowering the chance of dryness and irritation.",
    skinType: "all",
    timeOfDay: "PM",
  },
  {
    title: "Apply humectants to slightly damp skin",
    body: "Ingredients like hyaluronic acid and glycerin work best when sealed in promptly with a moisturizer right after cleansing.",
    skinType: "all",
    timeOfDay: "BOTH",
  },
  {
    title: "Reapply sunscreen during peak daylight",
    body: "Sweat, oil, and rubbing gradually thin your sunscreen layer. A midday top-up helps keep UV protection steady if you stay outdoors.",
    skinType: "all",
    timeOfDay: "AM",
  },
];

let climateMiniEl = null;
let statTotalEl = null;
let statConflictsEl = null;
let statExpiringEl = null;
let statRoutineEl = null;
let statRoutineHintEl = null;
let conflictsListEl = null;
let expiryListEl = null;
let recentProductsEl = null;
let dailyTipEl = null;
let isRefreshing = false;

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

function getExpiryBadge(daysRemaining) {
  const days = Number(daysRemaining);
  if (days < 0) return { cls: "badge-danger", label: formatDaysText(days) };
  if (days <= 7) return { cls: "badge-danger", label: formatDaysText(days) };
  if (days <= 30) return { cls: "badge-warning", label: formatDaysText(days) };
  return { cls: "badge-safe", label: formatDaysText(days) };
}

function renderStats({ products = [], conflicts = [], expired = [], expiringSoon = [] }) {
  const total = products.length;
  const amCount = products.filter(
    (p) => p.routineSlot === "AM" || p.routineSlot === "BOTH"
  ).length;
  const pmCount = products.filter(
    (p) => p.routineSlot === "PM" || p.routineSlot === "BOTH"
  ).length;
  const expiringTotal = expired.length + expiringSoon.length;

  if (statTotalEl) statTotalEl.textContent = String(total);
  if (statConflictsEl) statConflictsEl.textContent = String(conflicts.length);
  if (statExpiringEl) statExpiringEl.textContent = String(expiringTotal);
  if (statRoutineEl) statRoutineEl.textContent = `${amCount} / ${pmCount}`;
  if (statRoutineHintEl) {
    statRoutineHintEl.textContent = `${amCount} AM · ${pmCount} PM active items`;
  }

  updateNavBadges({
    conflicts: conflicts.length,
    expiring: expiringTotal,
  });
}

function renderConflicts(conflicts = []) {
  if (!conflictsListEl) return;

  if (conflicts.length === 0) {
    conflictsListEl.innerHTML = `
      <div class="alert-item safe">
        <div class="alert-top">
          <span class="alert-title">No ingredient conflicts detected</span>
          <span class="badge badge-safe">All clear</span>
        </div>
        <p class="alert-desc">Your current shelf ingredients work smoothly together with no flagged clashes.</p>
      </div>
    `;
    return;
  }

  const visible = conflicts.slice(0, 4);
  const rows = visible
    .map((item) => {
      const severity = item.severity === "high" ? "high" : "medium";
      const pairLabel = Array.isArray(item.pair)
        ? item.pair.map((p) => String(p).toUpperCase()).join(" + ")
        : "Ingredient Pair";
      const slotBadge = item.sameRoutineSlot
        ? `<span class="badge badge-danger">Same slot</span>`
        : `<span class="badge badge-neutral">Different slots</span>`;
      const productNames = Array.isArray(item.products)
        ? item.products.map((p) => escapeHtml(p.name)).join(", ")
        : "";
      const matched = Array.isArray(item.matchedIngredients)
        ? item.matchedIngredients
            .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
            .join("")
        : "";

      return `
        <article class="alert-item ${severity}">
          <div class="alert-top">
            <span class="alert-title">${escapeHtml(pairLabel)}</span>
            <div class="product-meta">
              ${slotBadge}
              <span class="badge ${severity === "high" ? "badge-danger" : "badge-warning"}">
                ${severity === "high" ? "High risk" : "Medium risk"}
              </span>
            </div>
          </div>
          <p class="alert-desc">${escapeHtml(item.reason || "Potential irritation risk when combined.")}</p>
          ${productNames ? `<p class="alert-desc"><strong>Products:</strong> ${productNames}</p>` : ""}
          ${matched ? `<div class="chip-list">${matched}</div>` : ""}
        </article>
      `;
    })
    .join("");

  const extraNote =
    conflicts.length > visible.length
      ? `<p class="form-hint">Showing ${visible.length} of ${conflicts.length} conflicts. Open Ingredient Lab to review all.</p>`
      : "";

  conflictsListEl.innerHTML = `${rows}${extraNote}`;
}

function renderExpiry(expired = [], expiringSoon = []) {
  if (!expiryListEl) return;

  const combined = [...expired, ...expiringSoon];
  if (combined.length === 0) {
    expiryListEl.innerHTML = `
      <div class="alert-item safe">
        <div class="alert-top">
          <span class="alert-title">Nothing expiring in the next 30 days</span>
          <span class="badge badge-safe">Fresh shelf</span>
        </div>
        <p class="alert-desc">Add expiry dates on your products to get timely reminders before formulas turn.</p>
      </div>
    `;
    return;
  }

  const visible = combined.slice(0, 4);
  const rows = visible
    .map((product) => {
      const days = Number(product.daysRemaining);
      const isExpired = days < 0;
      const itemLevel = isExpired || days <= 7 ? "high" : "medium";
      const badge = getExpiryBadge(days);
      const slot = String(product.routineSlot || "BOTH").toUpperCase();

      return `
        <article class="alert-item ${itemLevel}">
          <div class="alert-top">
            <span class="alert-title">${escapeHtml(product.name)}</span>
            <span class="badge ${badge.cls} tabular">${escapeHtml(badge.label)}</span>
          </div>
          <p class="alert-desc">
            ${escapeHtml(product.brand || "Unbranded")} · ${escapeHtml(formatCategory(product.category))} ·
            Expires ${escapeHtml(formatDate(product.expiryDate))}
          </p>
          <div class="product-meta">
            <span class="badge ${getSlotBadgeClass(slot)}">${escapeHtml(slot)}</span>
          </div>
        </article>
      `;
    })
    .join("");

  const extraNote =
    combined.length > visible.length
      ? `<p class="form-hint">Showing ${visible.length} of ${combined.length} flagged products. View Expiry Tracker for 60 / 90 day forecasts.</p>`
      : "";

  expiryListEl.innerHTML = `${rows}${extraNote}`;
}

function renderRecentProducts(products = []) {
  if (!recentProductsEl) return;

  if (products.length === 0) {
    recentProductsEl.innerHTML = `
      <div class="empty-state">
        <h3>No products on your shelf yet</h3>
        <p>Start by adding a cleanser, serum, or sunscreen to unlock routine planning and conflict checks.</p>
        <div class="hero-cta" style="justify-content:center;margin-bottom:0;">
          <a href="shelf.html?action=add" class="btn btn-primary btn-sm">+ Add Product</a>
          <a href="lookup.html" class="btn btn-secondary btn-sm">Live Lookup</a>
        </div>
      </div>
    `;
    return;
  }

  const visible = products.slice(0, 4);
  const rows = visible
    .map((product, index) => {
      const slot = String(product.routineSlot || "BOTH").toUpperCase();
      const brand = product.brand ? `${product.brand} · ` : "";
      const ingredientsCount = Array.isArray(product.ingredients)
        ? product.ingredients.length
        : 0;

      return `
        <div class="routine-item">
          <div class="routine-order tabular">${index + 1}</div>
          <div class="routine-info">
            <strong>${escapeHtml(product.name)}</strong>
            <span>${escapeHtml(brand)}${escapeHtml(formatCategory(product.category))} · ${ingredientsCount} ingredient${ingredientsCount === 1 ? "" : "s"}</span>
          </div>
          <span class="badge ${getSlotBadgeClass(slot)}">${escapeHtml(slot)}</span>
        </div>
      `;
    })
    .join("");

  recentProductsEl.innerHTML = `<div class="routine-list">${rows}</div>`;
}

function renderPanelError(target, message) {
  if (!target) return;
  target.innerHTML = `
    <div class="alert-item high">
      <div class="alert-top">
        <span class="alert-title">Could not load data</span>
        <span class="badge badge-danger">Offline</span>
      </div>
      <p class="alert-desc">${escapeHtml(message)}</p>
    </div>
  `;
}

async function loadShelfOverview() {
  const [productsRes, conflictsRes, expiryRes] = await Promise.allSettled([
    productsApi.list(),
    productsApi.conflicts(),
    productsApi.expiring(30),
  ]);

  const products =
    productsRes.status === "fulfilled" && Array.isArray(productsRes.value?.products)
      ? productsRes.value.products
      : [];
  const conflicts =
    conflictsRes.status === "fulfilled" && Array.isArray(conflictsRes.value?.conflicts)
      ? conflictsRes.value.conflicts
      : [];
  const expired =
    expiryRes.status === "fulfilled" && Array.isArray(expiryRes.value?.expired)
      ? expiryRes.value.expired
      : [];
  const expiringSoon =
    expiryRes.status === "fulfilled" && Array.isArray(expiryRes.value?.expiringSoon)
      ? expiryRes.value.expiringSoon
      : [];

  if (
    productsRes.status === "rejected" &&
    conflictsRes.status === "rejected" &&
    expiryRes.status === "rejected"
  ) {
    const errMsg =
      productsRes.reason?.message ||
      "Cannot reach DermShelf backend. Make sure port 5000 is running.";
    renderPanelError(conflictsListEl, errMsg);
    renderPanelError(expiryListEl, errMsg);
    renderPanelError(recentProductsEl, errMsg);
    return { ok: false, message: errMsg };
  }

  renderStats({ products, conflicts, expired, expiringSoon });

  if (conflictsRes.status === "fulfilled") {
    renderConflicts(conflicts);
  } else {
    renderPanelError(
      conflictsListEl,
      conflictsRes.reason?.message || "Failed to load conflicts."
    );
  }

  if (expiryRes.status === "fulfilled") {
    renderExpiry(expired, expiringSoon);
  } else {
    renderPanelError(
      expiryListEl,
      expiryRes.reason?.message || "Failed to load expiry alerts."
    );
  }

  if (productsRes.status === "fulfilled") {
    renderRecentProducts(products);
  } else {
    renderPanelError(
      recentProductsEl,
      productsRes.reason?.message || "Failed to load your products."
    );
  }

  return { ok: true };
}

function renderClimateLoading() {
  if (!climateMiniEl) return;
  climateMiniEl.innerHTML = `
    <div class="climate-mini">
      <div class="climate-mini-main">
        <div class="climate-mini-temp">--°C</div>
        <div class="climate-mini-meta">
          <strong>Loading live skin climate...</strong>
          <span>Checking UV index, humidity, and air quality</span>
        </div>
      </div>
      <a href="climate.html" class="btn btn-white btn-sm">Open Forecast</a>
    </div>
  `;
}

async function loadClimateWidget() {
  if (!climateMiniEl) return;
  const city = getSavedCity();
  renderClimateLoading();

  try {
    const { weather, airQuality } = await getSkinClimate(
      city.latitude,
      city.longitude
    );
    const current = weather?.current || {};
    const temp = Number(current.temperature_2m ?? 0);
    const humidity = Number(current.relative_humidity_2m ?? 0);
    const uv = Number(current.uv_index ?? 0);
    const aqiRaw = airQuality?.current?.us_aqi;
    const hasAqi = aqiRaw !== undefined && aqiRaw !== null && Number.isFinite(Number(aqiRaw));

    const uvMeta = getUvMeta(uv);
    const aqiMeta = hasAqi ? getAqiMeta(Number(aqiRaw)) : null;
    const adviceList = buildClimateAdvice(weather, airQuality);
    const headline = adviceList[0]?.title || "Daily climate check ready";
    const placeLabel = [city.name, city.country].filter(Boolean).join(", ");

    climateMiniEl.innerHTML = `
      <div class="climate-mini">
        <div class="climate-mini-main">
          <div class="climate-mini-temp">${temp.toFixed(0)}°C</div>
          <div class="climate-mini-meta">
            <strong>${escapeHtml(placeLabel)} · ${escapeHtml(headline)}</strong>
            <span>${escapeHtml(adviceList[0]?.advice || "Tap Open Forecast for your 3-day UV and skin care guide.")}</span>
          </div>
        </div>
        <div class="climate-mini-metrics">
          <span class="climate-mini-pill">UV ${uv.toFixed(1)} (${escapeHtml(uvMeta.label)})</span>
          <span class="climate-mini-pill">Humidity ${Math.round(humidity)}%</span>
          ${
            hasAqi
              ? `<span class="climate-mini-pill">AQI ${Math.round(Number(aqiRaw))} (${escapeHtml(aqiMeta.label)})</span>`
              : ""
          }
          <a href="climate.html" class="btn btn-white btn-sm">Full Forecast</a>
        </div>
      </div>
    `;
  } catch {
    climateMiniEl.innerHTML = `
      <div class="climate-mini">
        <div class="climate-mini-main">
          <div class="climate-mini-meta">
            <strong>Live weather is temporarily unavailable</strong>
            <span>Open Skin Forecast to search another city or retry.</span>
          </div>
        </div>
        <a href="climate.html" class="btn btn-white btn-sm">Open Forecast</a>
      </div>
    `;
  }
}

function getFallbackTipOfDay() {
  const start = new Date(new Date().getFullYear(), 0, 0);
  const diff = Date.now() - start.getTime();
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return FALLBACK_TIPS[dayOfYear % FALLBACK_TIPS.length];
}

function renderTipCard(tip, { isFallback = false } = {}) {
  if (!dailyTipEl) return;
  const skinLabel = tip.skinType && tip.skinType !== "all"
    ? `${String(tip.skinType).replace("-", " ")} skin`
    : "All skin types";
  const timeLabel = String(tip.timeOfDay || "BOTH").toUpperCase();

  dailyTipEl.innerHTML = `
    <div class="alert-item safe">
      <div class="alert-top">
        <span class="alert-title">${escapeHtml(tip.title)}</span>
        <div class="product-meta">
          <span class="badge ${getSlotBadgeClass(timeLabel)}">${escapeHtml(timeLabel)}</span>
          <span class="badge badge-neutral">${escapeHtml(skinLabel)}</span>
        </div>
      </div>
      <p class="alert-desc">${escapeHtml(tip.body)}</p>
      ${
        isFallback
          ? `<p class="form-hint">Curated daily starter tip · Connect /api/v1/tips/daily to serve from MongoDB.</p>`
          : ""
      }
    </div>
  `;
}

async function loadDailyTip() {
  if (!dailyTipEl) return;
  try {
    const res = await contentApi.dailyTip();
    const tip = res?.tip || (res?.title ? res : null);
    if (tip && tip.title && tip.body) {
      renderTipCard(tip);
      return;
    }
  } catch {
    // Fall back cleanly until backend tips route is enabled
  }
  renderTipCard(getFallbackTipOfDay(), { isFallback: true });
}

async function refreshAll({ notify = false } = {}) {
  if (isRefreshing) return;
  isRefreshing = true;
  const refreshBtn = document.getElementById("btn-refresh-dashboard");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  try {
    const [overview] = await Promise.all([
      loadShelfOverview(),
      loadClimateWidget(),
      loadDailyTip(),
    ]);

    if (notify) {
      if (overview?.ok) {
        showToast("Dashboard refreshed.", "success");
      } else {
        showToast(overview?.message || "Could not refresh shelf data.", "error");
      }
    }
  } finally {
    isRefreshing = false;
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

async function init() {
  const user = await initAppLayout({
    activePage: "dashboard",
    title: "Dashboard",
    subtitle: "Overview of your skincare shelf, alerts, and daily skin climate",
    autoBadges: false,
    topbarActions: `
      <button type="button" id="btn-refresh-dashboard" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="shelf.html?action=add" class="btn btn-primary btn-sm">+ Add Product</a>
    `,
  });

  if (!user) return;

  climateMiniEl = document.getElementById("climate-mini-slot");
  statTotalEl = document.getElementById("stat-total");
  statConflictsEl = document.getElementById("stat-conflicts");
  statExpiringEl = document.getElementById("stat-expiring");
  statRoutineEl = document.getElementById("stat-routine");
  statRoutineHintEl = document.getElementById("stat-routine-hint");
  conflictsListEl = document.getElementById("dashboard-conflicts");
  expiryListEl = document.getElementById("dashboard-expiry");
  recentProductsEl = document.getElementById("dashboard-recent-products");
  dailyTipEl = document.getElementById("dashboard-daily-tip");

  const welcomeEl = document.getElementById("dashboard-welcome-name");
  if (welcomeEl && user.name) {
    welcomeEl.textContent = user.name.split(/\s+/)[0];
  }

  document
    .getElementById("btn-refresh-dashboard")
    ?.addEventListener("click", () => refreshAll({ notify: true }));

  await refreshAll();
}

init();