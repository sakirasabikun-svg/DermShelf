import {
  buildClimateAdvice,
  contentApi,
  escapeHtml,
  getSavedCity,
  getSkinClimate,
  getUvMeta,
} from "./api.js";
import { initAppLayout, showToast } from "./layout.js";

const SAVED_TIPS_KEY = "dermshelf_saved_tips";
const HABITS_KEY_PREFIX = "dermshelf_habits_";

const SKIN_TYPES = [
  { id: "ALL", label: "All Skin Types" },
  { id: "oily", label: "Oily" },
  { id: "dry", label: "Dry" },
  { id: "combination", label: "Combination" },
  { id: "sensitive", label: "Sensitive" },
  { id: "acne-prone", label: "Acne-Prone" },
];

const TIME_SLOTS = [
  { id: "ALL", label: "Any Time" },
  { id: "AM", label: "AM" },
  { id: "PM", label: "PM" },
  { id: "BOTH", label: "AM & PM" },
];

const DAILY_HABITS = [
  {
    id: "am-cleanse",
    title: "Gentle morning cleanse or water rinse",
    subtitle: "Start fresh without stripping natural lipids",
    slot: "AM",
  },
  {
    id: "am-spf",
    title: "Apply broad-spectrum SPF 30–50+",
    subtitle: "About two finger-lengths for face and neck",
    slot: "AM",
  },
  {
    id: "reapply-spf",
    title: "Reapply sunscreen during outdoor sun",
    subtitle: "Top up roughly every 2 hours when exposed to UV",
    slot: "AM",
  },
  {
    id: "hydrate-water",
    title: "Drink water consistently today",
    subtitle: "Supports overall comfort alongside topical moisturizers",
    slot: "BOTH",
  },
  {
    id: "hands-off",
    title: "Avoid picking or resting hands on your face",
    subtitle: "Helps lower irritation and post-blemish marks",
    slot: "BOTH",
  },
  {
    id: "pm-cleanse",
    title: "Wash off sunscreen & dust gently at night",
    subtitle: "Use lukewarm water and a mild cleanser",
    slot: "PM",
  },
  {
    id: "pm-moisturize",
    title: "Seal in hydration with moisturizer before bed",
    subtitle: "Supports overnight skin barrier recovery",
    slot: "PM",
  },
];

const FALLBACK_TIPS = [
  {
    id: "tip-damp-humectant",
    title: "Apply humectants onto slightly damp skin",
    body: "Serums with hyaluronic acid or glycerin work best when skin is still lightly damp after cleansing. Follow quickly with a moisturizer to lock water in.",
    skinType: "dry",
    timeOfDay: "BOTH",
    category: "Hydration",
  },
  {
    id: "tip-alternate-acids",
    title: "Space retinoids and exfoliating acids on separate nights",
    body: "Using retinol, AHA, and BHA on different evenings helps steady results while reducing dryness, peeling, and stinging.",
    skinType: "all",
    timeOfDay: "PM",
    category: "Actives",
  },
  {
    id: "tip-spf-two-finger",
    title: "Measure sunscreen generously instead of stretching a drop",
    body: "Applying too thin a layer sharply lowers real-world UV protection. Aim for roughly two finger-lengths across your face and neck each morning.",
    skinType: "all",
    timeOfDay: "AM",
    category: "Sun Care",
  },
  {
    id: "tip-gel-moisturizer",
    title: "Keep hydration lightweight on oily or humid days",
    body: "Skipping moisturizer altogether can leave oily skin feeling unbalanced. Reach for a light gel-cream with niacinamide or glycerin instead of heavy balms.",
    skinType: "oily",
    timeOfDay: "AM",
    category: "Hydration",
  },
  {
    id: "tip-blotting-paper",
    title: "Blot midday shine gently rather than overwashing",
    body: "Washing your face repeatedly during the day can irritate the barrier. Press blotting paper or a clean tissue softly over oily areas.",
    skinType: "oily",
    timeOfDay: "AM",
    category: "Oil Control",
  },
  {
    id: "tip-zone-moisturizing",
    title: "Treat oily and dry zones differently",
    body: "Combination skin often does better with targeted care—a lighter fluid over the T-zone and a richer cream along drier cheeks.",
    skinType: "combination",
    timeOfDay: "BOTH",
    category: "Routine",
  },
  {
    id: "tip-patch-test",
    title: "Patch-test new actives before applying everywhere",
    body: "Test a small amount behind the ear or along the jawline for a couple of evenings to spot tingling or redness before full-face use.",
    skinType: "sensitive",
    timeOfDay: "PM",
    category: "Barrier",
  },
  {
    id: "tip-lukewarm-water",
    title: "Stick to lukewarm water when cleansing",
    body: "Hot water strips surface lipids quickly and worsens redness or tightness. Lukewarm water clears sunscreen and sweat comfortably.",
    skinType: "sensitive",
    timeOfDay: "BOTH",
    category: "Cleansing",
  },
  {
    id: "tip-bha-patience",
    title: "Give salicylic acid a few weeks before increasing strength",
    body: "Start with BHA 2–3 times weekly on congested areas. Jumping straight to daily exfoliation often irritates acne-prone skin.",
    skinType: "acne-prone",
    timeOfDay: "PM",
    category: "Blemish Care",
  },
  {
    id: "tip-non-stripping-pm",
    title: "Never skip evening cleansing on acne-prone skin",
    body: "Leftover sunscreen, sweat, and airborne dust mix with sebum overnight. A gentle 45–60 second massage wash keeps pores calmer.",
    skinType: "acne-prone",
    timeOfDay: "PM",
    category: "Cleansing",
  },
  {
    id: "tip-ceramide-seal",
    title: "Layer ceramides as the final evening step",
    body: "In dry weather or air-conditioned bedrooms, finishing with a ceramide-rich moisturizer helps soften tightness by morning.",
    skinType: "dry",
    timeOfDay: "PM",
    category: "Barrier",
  },
  {
    id: "tip-tzone-acids",
    title: "Target exfoliants only where you need them",
    body: "On combination skin, you can sweep mild BHA across a congested nose and chin while keeping sensitive cheeks strictly hydrated.",
    skinType: "combination",
    timeOfDay: "PM",
    category: "Actives",
  },
];

let activeSkinType = "ALL";
let activeTimeOfDay = "ALL";
let currentTips = [];
let spotlightPool = [...FALLBACK_TIPS];
let spotlightIndex = 0;
let usingFallback = false;
let requestSeq = 0;
let savedTipIds = new Set();

let spotlightSlotEl = null;
let climateStripEl = null;
let skinPillsEl = null;
let timePillsEl = null;
let sourceNoticeEl = null;
let countEl = null;
let gridEl = null;
let emptyEl = null;
let habitProgressTextEl = null;
let habitProgressBarEl = null;
let habitListEl = null;
let resetHabitsBtnEl = null;

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${HABITS_KEY_PREFIX}${y}-${m}-${d}`;
}

function getTipId(tip) {
  return String(tip?._id || tip?.id || tip?.title || "").trim();
}

function getSlotBadgeClass(slot) {
  const normalized = String(slot || "BOTH").toUpperCase();
  if (normalized === "AM") return "badge-am";
  if (normalized === "PM") return "badge-pm";
  return "badge-both";
}

function formatSlotLabel(slot) {
  const normalized = String(slot || "BOTH").toUpperCase();
  if (normalized === "BOTH") return "AM & PM";
  return normalized;
}

function normalizeSkinTypes(skinType) {
  if (Array.isArray(skinType)) {
    return skinType.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
  }
  const single = String(skinType || "all").trim().toLowerCase();
  return single ? [single] : ["all"];
}

function formatSkinTypeLabel(skinType) {
  const list = normalizeSkinTypes(skinType);
  const first = list[0] || "all";
  if (first === "all") return "All skin types";
  return list
    .map((item) =>
      item
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("-")
    )
    .join(", ");
}

function loadSavedTipIds() {
  try {
    const raw = localStorage.getItem(SAVED_TIPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function persistSavedTipIds() {
  try {
    localStorage.setItem(SAVED_TIPS_KEY, JSON.stringify([...savedTipIds]));
  } catch {
    // Ignore storage quota issues
  }
}

function loadHabitState() {
  try {
    const raw = localStorage.getItem(getTodayKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function persistHabitState(state) {
  try {
    localStorage.setItem(getTodayKey(), JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

function renderFilterPills() {
  if (skinPillsEl) {
    skinPillsEl.innerHTML = SKIN_TYPES.map((item) => {
      const active = item.id === activeSkinType;
      return `
        <button
          type="button"
          class="filter-pill ${active ? "active" : ""}"
          data-skin-type="${escapeHtml(item.id)}"
          aria-pressed="${String(active)}"
        >${escapeHtml(item.label)}</button>
      `;
    }).join("");
  }

  if (timePillsEl) {
    timePillsEl.innerHTML = TIME_SLOTS.map((item) => {
      const active = item.id === activeTimeOfDay;
      return `
        <button
          type="button"
          class="filter-pill ${active ? "active" : ""}"
          data-time="${escapeHtml(item.id)}"
          aria-pressed="${String(active)}"
        >${escapeHtml(item.label)}</button>
      `;
    }).join("");
  }
}

function renderSpotlight(tip, { isDaily = true } = {}) {
  if (!spotlightSlotEl || !tip) return;
  const slot = formatSlotLabel(tip.timeOfDay);
  const slotClass = getSlotBadgeClass(tip.timeOfDay);
  const skinLabel = formatSkinTypeLabel(tip.skinType);

  spotlightSlotEl.innerHTML = `
    <article class="tip-spotlight">
      <div class="tip-spotlight-top">
        <div class="product-meta">
          <span class="badge badge-teal">${isDaily ? "Tip of the Day" : "Featured Tip"}</span>
          <span class="badge ${slotClass}">${escapeHtml(slot)}</span>
          <span class="badge badge-neutral">${escapeHtml(skinLabel)}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="next-tip">
          Another Tip
        </button>
      </div>
      <h2>${escapeHtml(tip.title)}</h2>
      <p>${escapeHtml(tip.body)}</p>
    </article>
  `;
}

function getDayOfYearIndex(length) {
  if (length <= 0) return 0;
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const day = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return day % length;
}

async function loadDailyTip() {
  try {
    const res = await contentApi.dailyTip();
    const tip = res?.tip || (res?.title ? res : null);
    if (tip && tip.title && tip.body) {
      const existingIdx = spotlightPool.findIndex(
        (item) => getTipId(item) === getTipId(tip)
      );
      if (existingIdx >= 0) {
        spotlightIndex = existingIdx;
      } else {
        spotlightPool = [tip, ...spotlightPool];
        spotlightIndex = 0;
      }
      renderSpotlight(tip, { isDaily: true });
      return;
    }
  } catch {
    // Fall back cleanly to built-in daily rotation
  }

  spotlightIndex = getDayOfYearIndex(spotlightPool.length);
  renderSpotlight(spotlightPool[spotlightIndex], { isDaily: true });
}

async function loadClimateTip() {
  if (!climateStripEl) return;
  const city = getSavedCity();

  try {
    const { weather, airQuality } = await getSkinClimate(
      city.latitude,
      city.longitude
    );
    const current = weather?.current || {};
    const uv = Number(current.uv_index ?? 0);
    const humidity = Number(current.relative_humidity_2m ?? 0);
    const uvMeta = getUvMeta(uv);
    const adviceList = buildClimateAdvice(weather, airQuality);

    const priorityTip =
      adviceList.find((item) => item.level === "high") ||
      adviceList.find((item) => item.level === "medium") ||
      adviceList[0];

    if (!priorityTip) {
      climateStripEl.classList.add("hidden");
      return;
    }

    const badgeClass =
      priorityTip.level === "high"
        ? "badge-danger"
        : priorityTip.level === "medium"
          ? "badge-warning"
          : "badge-safe";

    climateStripEl.classList.remove("hidden");
    climateStripEl.innerHTML = `
      <div class="alert-item ${escapeHtml(priorityTip.level || "safe")}">
        <div class="alert-top">
          <div class="product-meta">
            <span class="alert-title">Live Weather Tip · ${escapeHtml(city.name)}</span>
            <span class="badge ${badgeClass}">${escapeHtml(priorityTip.category)}</span>
          </div>
          <div class="product-meta">
            <span class="badge ${uvMeta.badgeClass} tabular">UV ${uv.toFixed(1)}</span>
            <span class="badge badge-neutral tabular">Humidity ${Math.round(humidity)}%</span>
            <a href="climate.html" class="btn btn-secondary btn-sm">Full Forecast</a>
          </div>
        </div>
        <p class="alert-desc"><strong>${escapeHtml(priorityTip.title)}:</strong> ${escapeHtml(priorityTip.advice)}</p>
      </div>
    `;
  } catch {
    climateStripEl.classList.add("hidden");
  }
}

function renderLoadingGrid() {
  if (!gridEl || !emptyEl) return;
  emptyEl.classList.add("hidden");
  gridEl.classList.remove("hidden");
  gridEl.innerHTML = Array.from({ length: 6 })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
        <div class="skeleton-block skeleton-line"></div>
      </div>
    `
    )
    .join("");
}

function renderSourceNotice() {
  if (!sourceNoticeEl) return;
  if (usingFallback) {
    sourceNoticeEl.classList.remove("hidden");
    sourceNoticeEl.innerHTML = `
      <div>
        <strong>Curated Tips Mode:</strong> Showing built-in skincare tips because <code>/api/v1/tips</code> is not active yet. Once the backend content API is connected, tips will load live from MongoDB.
      </div>
    `;
  } else {
    sourceNoticeEl.classList.add("hidden");
    sourceNoticeEl.innerHTML = "";
  }
}

function filterFallbackTips(skinType, timeOfDay) {
  const filtered = FALLBACK_TIPS.filter((tip) => {
    const tipSkins = normalizeSkinTypes(tip.skinType);
    const tipTime = String(tip.timeOfDay || "BOTH").toUpperCase();

    const matchesSkin =
      skinType === "ALL" ||
      tipSkins.includes(skinType) ||
      tipSkins.includes("all");
    const matchesTime =
      timeOfDay === "ALL" ||
      tipTime === timeOfDay ||
      (timeOfDay !== "BOTH" && tipTime === "BOTH");

    return matchesSkin && matchesTime;
  });

  if (skinType !== "ALL" || timeOfDay !== "ALL") {
    filtered.sort((a, b) => {
      const aExactSkin = normalizeSkinTypes(a.skinType).includes(skinType) ? 0 : 1;
      const bExactSkin = normalizeSkinTypes(b.skinType).includes(skinType) ? 0 : 1;
      if (skinType !== "ALL" && aExactSkin !== bExactSkin) {
        return aExactSkin - bExactSkin;
      }
      const aExactTime =
        String(a.timeOfDay || "BOTH").toUpperCase() === timeOfDay ? 0 : 1;
      const bExactTime =
        String(b.timeOfDay || "BOTH").toUpperCase() === timeOfDay ? 0 : 1;
      return aExactTime - bExactTime;
    });
  }

  return filtered;
}

function renderTips(tips) {
  currentTips = tips;
  renderSourceNotice();

  if (countEl) {
    countEl.textContent = `${tips.length} tip${tips.length === 1 ? "" : "s"}`;
  }

  if (!gridEl || !emptyEl) return;

  if (tips.length === 0) {
    gridEl.innerHTML = "";
    gridEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    emptyEl.innerHTML = `
      <h3>No tips match these filters</h3>
      <p>Try broadening your skin type or routine time filter to view more daily tips.</p>
      <button type="button" id="btn-reset-tip-filters" class="btn btn-secondary btn-sm">Reset Filters</button>
    `;
    document
      .getElementById("btn-reset-tip-filters")
      ?.addEventListener("click", () => {
        activeSkinType = "ALL";
        activeTimeOfDay = "ALL";
        renderFilterPills();
        loadTips();
      });
    return;
  }

  emptyEl.classList.add("hidden");
  gridEl.classList.remove("hidden");

  gridEl.innerHTML = tips
    .map((tip) => {
      const id = getTipId(tip);
      const isSaved = savedTipIds.has(id);
      const slot = formatSlotLabel(tip.timeOfDay);
      const slotClass = getSlotBadgeClass(tip.timeOfDay);
      const skinLabel = formatSkinTypeLabel(tip.skinType);
      const categoryLabel = String(tip.category || "Daily Care");

      return `
        <article class="tip-card">
          <div class="tip-card-top">
            <span class="badge ${slotClass}">${escapeHtml(slot)}</span>
            <span class="badge badge-neutral">${escapeHtml(skinLabel)}</span>
          </div>
          <h3>${escapeHtml(tip.title)}</h3>
          <p>${escapeHtml(tip.body)}</p>
          <div class="tip-card-footer">
            <span>${escapeHtml(categoryLabel)}</span>
            <button
              type="button"
              class="btn ${isSaved ? "btn-soft" : "btn-ghost"} btn-sm"
              data-action="bookmark"
              data-tip-id="${escapeHtml(id)}"
              aria-pressed="${String(isSaved)}"
              style="padding:0.28rem 0.65rem;font-size:0.78rem;"
            >${isSaved ? "Saved" : "Save"}</button>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadTips({ notify = false } = {}) {
  const seq = ++requestSeq;
  const refreshBtn = document.getElementById("btn-refresh-tips");

  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (currentTips.length === 0) {
    renderLoadingGrid();
  }

  try {
    const res = await contentApi.tips({
      skinType: activeSkinType,
      timeOfDay: activeTimeOfDay,
    });
    if (seq !== requestSeq) return;

    const list = Array.isArray(res?.tips)
      ? res.tips
      : Array.isArray(res)
        ? res
        : null;

    if (list) {
      usingFallback = false;
      if (activeSkinType === "ALL" && activeTimeOfDay === "ALL" && list.length > 0) {
        spotlightPool = [...list];
      }
      renderTips(list);
      if (notify) {
        showToast("Daily tips synced from server.", "success");
      }
      return;
    }

    throw new Error("Unexpected tips payload");
  } catch {
    if (seq !== requestSeq) return;
    usingFallback = true;
    const filtered = filterFallbackTips(activeSkinType, activeTimeOfDay);
    renderTips(filtered);
    if (notify) {
      showToast("Showing curated built-in tips.", "");
    }
  } finally {
    if (seq === requestSeq && refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

function renderChecklist() {
  if (!habitListEl) return;
  const state = loadHabitState();
  let completed = 0;

  habitListEl.innerHTML = DAILY_HABITS.map((habit) => {
    const checked = Boolean(state[habit.id]);
    if (checked) completed += 1;
    const slotClass = getSlotBadgeClass(habit.slot);
    const slotLabel = formatSlotLabel(habit.slot);

    return `
      <label class="checklist-item ${checked ? "done" : ""}">
        <input
          type="checkbox"
          data-habit-id="${escapeHtml(habit.id)}"
          ${checked ? "checked" : ""}
        />
        <span class="checklist-text">
          <strong>${escapeHtml(habit.title)}</strong>
          <span>${escapeHtml(habit.subtitle)}</span>
        </span>
        <span class="badge ${slotClass}">${escapeHtml(slotLabel)}</span>
      </label>
    `;
  }).join("");

  const total = DAILY_HABITS.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  if (habitProgressTextEl) {
    habitProgressTextEl.textContent = `${completed} of ${total} completed (${percent}%)`;
  }
  if (habitProgressBarEl) {
    habitProgressBarEl.className = "meter-fill safe";
    habitProgressBarEl.style.width = `${percent}%`;
  }
}

function handleChecklistChange(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "checkbox") return;
  const habitId = input.dataset.habitId;
  if (!habitId) return;

  const state = loadHabitState();
  state[habitId] = input.checked;
  persistHabitState(state);
  renderChecklist();

  const doneCount = DAILY_HABITS.filter((h) => state[h.id]).length;
  if (doneCount === DAILY_HABITS.length) {
    showToast("Every daily skincare habit checked off!", "success");
  }
}

function handleBookmarkClick(event) {
  const btn = event.target.closest('[data-action="bookmark"]');
  if (!btn?.dataset.tipId) return;

  const id = btn.dataset.tipId;
  if (savedTipIds.has(id)) {
    savedTipIds.delete(id);
    showToast("Removed from saved tips.", "");
  } else {
    savedTipIds.add(id);
    showToast("Saved tip for quick reference.", "success");
  }
  persistSavedTipIds();
  renderTips(currentTips);
}

async function init() {
  const user = await initAppLayout({
    activePage: "tips",
    title: "Daily Tips",
    subtitle: "Practical skin-type advice, live weather tips, and your daily habit checklist",
    topbarActions: `
      <button type="button" id="btn-refresh-tips" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="journal.html" class="btn btn-primary btn-sm">Skin Journal</a>
    `,
  });

  if (!user) return;

  savedTipIds = loadSavedTipIds();

  spotlightSlotEl = document.getElementById("tip-spotlight-slot");
  climateStripEl = document.getElementById("tips-climate-strip");
  skinPillsEl = document.getElementById("tips-skin-pills");
  timePillsEl = document.getElementById("tips-time-pills");
  sourceNoticeEl = document.getElementById("tips-source-notice");
  countEl = document.getElementById("tips-count");
  gridEl = document.getElementById("tips-grid");
  emptyEl = document.getElementById("tips-empty");
  habitProgressTextEl = document.getElementById("habit-progress-text");
  habitProgressBarEl = document.getElementById("habit-progress-bar");
  habitListEl = document.getElementById("habit-checklist");
  resetHabitsBtnEl = document.getElementById("btn-reset-habits");

  const params = new URLSearchParams(window.location.search);
  const skinParam = params.get("skinType")?.toLowerCase();
  if (skinParam && SKIN_TYPES.some((item) => item.id === skinParam)) {
    activeSkinType = skinParam;
  }
  const timeParam = params.get("timeOfDay")?.toUpperCase();
  if (timeParam && TIME_SLOTS.some((item) => item.id === timeParam)) {
    activeTimeOfDay = timeParam;
  }

  renderFilterPills();
  renderChecklist();

  spotlightSlotEl?.addEventListener("click", (event) => {
    const btn = event.target.closest('[data-action="next-tip"]');
    if (!btn || spotlightPool.length === 0) return;
    spotlightIndex = (spotlightIndex + 1) % spotlightPool.length;
    renderSpotlight(spotlightPool[spotlightIndex], { isDaily: false });
  });

  skinPillsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-skin-type]");
    if (!btn?.dataset.skinType) return;
    activeSkinType = btn.dataset.skinType;
    renderFilterPills();
    loadTips();
  });

  timePillsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-time]");
    if (!btn?.dataset.time) return;
    activeTimeOfDay = btn.dataset.time;
    renderFilterPills();
    loadTips();
  });

  gridEl?.addEventListener("click", handleBookmarkClick);
  habitListEl?.addEventListener("change", handleChecklistChange);

  resetHabitsBtnEl?.addEventListener("click", () => {
    persistHabitState({});
    renderChecklist();
    showToast("Daily checklist reset.", "");
  });

  document
    .getElementById("btn-refresh-tips")
    ?.addEventListener("click", () => {
      loadDailyTip();
      loadClimateTip();
      loadTips({ notify: true });
    });

  await Promise.all([loadDailyTip(), loadClimateTip(), loadTips()]);
}

init();