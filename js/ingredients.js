import { escapeHtml, parseIngredients, productsApi } from "./api.js";
import { initAppLayout, showToast, updateNavBadges } from "./layout.js";

const INGREDIENT_ALIASES = {
  retinol: [
    "retinol",
    "retinoid",
    "retinal",
    "retinaldehyde",
    "tretinoin",
    "adapalene",
    "tazarotene",
    "granactive retinoid",
  ],
  aha: [
    "aha",
    "alpha hydroxy acid",
    "glycolic acid",
    "lactic acid",
    "mandelic acid",
  ],
  bha: [
    "bha",
    "beta hydroxy acid",
    "salicylic acid",
    "betaine salicylate",
  ],
  "benzoyl peroxide": ["benzoyl peroxide", "bpo"],
  "vitamin c": [
    "vitamin c",
    "ascorbic acid",
    "l-ascorbic acid",
    "ethyl ascorbic acid",
    "sodium ascorbyl phosphate",
    "magnesium ascorbyl phosphate",
    "ascorbyl glucoside",
    "ascorbyl tetraisopalmitate",
  ],
};

const ALIAS_METADATA = {
  retinol: {
    label: "Retinoids (Retinol)",
    role: "Cell turnover & fine-line support (usually PM)",
    watchWith: "AHA, BHA, Benzoyl Peroxide",
  },
  aha: {
    label: "AHA",
    role: "Water-soluble surface exfoliant for texture & dullness",
    watchWith: "Retinol, BHA, Vitamin C",
  },
  bha: {
    label: "BHA",
    role: "Oil-soluble pore exfoliant for congestion & blemishes",
    watchWith: "Retinol, AHA, Vitamin C",
  },
  "benzoyl peroxide": {
    label: "Benzoyl Peroxide",
    role: "Targeted blemish-control active",
    watchWith: "Retinol",
  },
  "vitamin c": {
    label: "Vitamin C",
    role: "Antioxidant brightening support (commonly AM under SPF)",
    watchWith: "AHA, BHA",
  },
};

const CONFLICT_RULES = [
  {
    pair: ["retinol", "aha"],
    severity: "high",
    reason: "Severe irritation and barrier damage risk",
    tip: "Alternate on different nights and buffer with a gentle moisturizer.",
  },
  {
    pair: ["retinol", "bha"],
    severity: "high",
    reason: "Over-exfoliation and dryness risk",
    tip: "Use BHA in the morning or on non-retinoid evenings.",
  },
  {
    pair: ["retinol", "benzoyl peroxide"],
    severity: "high",
    reason: "Deactivates retinol and causes irritation",
    tip: "Use benzoyl peroxide in AM and retinoids in PM.",
  },
  {
    pair: ["vitamin c", "aha"],
    severity: "medium",
    reason: "pH mismatch can reduce effectiveness and irritate",
    tip: "Keep vitamin C in AM and AHA exfoliants in PM.",
  },
  {
    pair: ["vitamin c", "bha"],
    severity: "medium",
    reason: "Increased sensitivity and redness risk",
    tip: "Separate into different slots if your skin feels sensitive.",
  },
  {
    pair: ["aha", "bha"],
    severity: "medium",
    reason: "Over-exfoliation if layered together",
    tip: "Rotate acids across separate days unless using a formulated blend.",
  },
];

const QUICK_TEST_CHIPS = [
  "retinol",
  "tretinoin",
  "adapalene",
  "glycolic acid",
  "lactic acid",
  "salicylic acid",
  "benzoyl peroxide",
  "ascorbic acid",
  "niacinamide",
  "ceramides",
  "hyaluronic acid",
];

let allConflicts = [];
let expiringTotal = 0;
let activeFilter = "ALL";
let isLoading = false;

let statTotalEl = null;
let statHighEl = null;
let statSameSlotEl = null;
let statGroupsEl = null;
let filtersEl = null;
let conflictsListEl = null;
let chipPickerEl = null;
let testerInputEl = null;
let testerResultsEl = null;
let dictSearchEl = null;
let aliasTableBodyEl = null;
let rulesTableBodyEl = null;

function getProductId(product) {
  return String(product?._id || product?.id || "");
}

function getSlotBadgeClass(slot) {
  const normalized = String(slot || "BOTH").toUpperCase();
  if (normalized === "AM") return "badge-am";
  if (normalized === "PM") return "badge-pm";
  return "badge-both";
}

function formatPair(pair) {
  if (!Array.isArray(pair)) return "Ingredient Pair";
  return pair.map((item) => String(item).toUpperCase()).join(" + ");
}

function matchesAlias(ingredient, alias) {
  if (alias.length <= 3) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(ingredient);
  }
  return ingredient.includes(alias);
}

function findMatchedIngredients(ingredients, groupKey) {
  const aliases = INGREDIENT_ALIASES[groupKey] || [groupKey];
  return ingredients.filter((ing) =>
    aliases.some((alias) => matchesAlias(ing, alias))
  );
}

function analyzeIngredients(rawInput) {
  const ingredients = parseIngredients(rawInput);
  const detectedGroups = [];

  for (const groupKey of Object.keys(INGREDIENT_ALIASES)) {
    const matches = findMatchedIngredients(ingredients, groupKey);
    if (matches.length > 0) {
      detectedGroups.push({
        group: groupKey,
        matches,
      });
    }
  }

  const warnings = [];
  for (const rule of CONFLICT_RULES) {
    const [a, b] = rule.pair;
    const matchedA = findMatchedIngredients(ingredients, a);
    const matchedB = findMatchedIngredients(ingredients, b);

    if (matchedA.length > 0 && matchedB.length > 0) {
      warnings.push({
        ...rule,
        matchedIngredients: [...new Set([...matchedA, ...matchedB])],
      });
    }
  }

  return { ingredients, detectedGroups, warnings };
}

function renderStats() {
  const highCount = allConflicts.filter((c) => c?.severity === "high").length;
  const sameSlotCount = allConflicts.filter((c) => c?.sameRoutineSlot).length;

  if (statTotalEl) statTotalEl.textContent = String(allConflicts.length);
  if (statHighEl) statHighEl.textContent = String(highCount);
  if (statSameSlotEl) statSameSlotEl.textContent = String(sameSlotCount);
  if (statGroupsEl) {
    statGroupsEl.textContent = String(Object.keys(INGREDIENT_ALIASES).length);
  }

  updateNavBadges({
    conflicts: allConflicts.length,
    expiring: expiringTotal,
  });
}

function getFilteredConflicts() {
  if (activeFilter === "HIGH") {
    return allConflicts.filter((c) => c?.severity === "high");
  }
  if (activeFilter === "SAME_SLOT") {
    return allConflicts.filter((c) => Boolean(c?.sameRoutineSlot));
  }
  if (activeFilter === "SEPARATED") {
    return allConflicts.filter((c) => !c?.sameRoutineSlot);
  }
  return allConflicts;
}

function renderFilterPills() {
  if (!filtersEl) return;
  filtersEl.querySelectorAll(".filter-pill").forEach((btn) => {
    const isActive = btn.dataset.filter === activeFilter;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function renderShelfConflicts() {
  if (!conflictsListEl) return;

  if (allConflicts.length === 0) {
    conflictsListEl.innerHTML = `
      <div class="alert-item safe">
        <div class="alert-top">
          <span class="alert-title">No shelf conflicts detected</span>
          <span class="badge badge-safe">Balanced</span>
        </div>
        <p class="alert-desc">
          None of the tracked active groups on your current shelf are flagged as conflicting pairs. Add more products or test combinations below.
        </p>
      </div>
    `;
    return;
  }

  const filtered = getFilteredConflicts();
  if (filtered.length === 0) {
    conflictsListEl.innerHTML = `
      <div class="empty-state">
        <h3>No conflicts match this filter</h3>
        <p>Switch back to All to inspect every flagged ingredient pair on your shelf.</p>
        <button type="button" id="btn-reset-conflict-filter" class="btn btn-secondary btn-sm">Show All Conflicts</button>
      </div>
    `;
    document
      .getElementById("btn-reset-conflict-filter")
      ?.addEventListener("click", () => {
        activeFilter = "ALL";
        renderFilterPills();
        renderShelfConflicts();
      });
    return;
  }

  conflictsListEl.innerHTML = filtered
    .map((conflict) => {
      const severity = conflict?.severity === "high" ? "high" : "medium";
      const matched = Array.isArray(conflict?.matchedIngredients)
        ? conflict.matchedIngredients
            .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
            .join("")
        : "";
      const productsHtml = Array.isArray(conflict?.products)
        ? conflict.products
            .map((product) => {
              const id = getProductId(product);
              const slot = String(product?.routineSlot || "BOTH").toUpperCase();
              const href = id
                ? `shelf.html?edit=${encodeURIComponent(id)}`
                : "shelf.html";
              return `
                <a href="${href}" class="badge ${getSlotBadgeClass(slot)}">
                  ${escapeHtml(product?.name || "Product")} · ${escapeHtml(slot)}
                </a>
              `;
            })
            .join("")
        : "";

      const matchedRule = CONFLICT_RULES.find(
        (rule) =>
          Array.isArray(conflict?.pair) &&
          rule.pair[0] === conflict.pair[0] &&
          rule.pair[1] === conflict.pair[1]
      );

      return `
        <article class="alert-item ${severity}">
          <div class="alert-top">
            <span class="alert-title">${escapeHtml(formatPair(conflict.pair))}</span>
            <div class="product-meta">
              <span class="badge ${conflict.sameRoutineSlot ? "badge-danger" : "badge-neutral"}">
                ${conflict.sameRoutineSlot ? "Same slot" : "Different slots"}
              </span>
              <span class="badge ${severity === "high" ? "badge-danger" : "badge-warning"}">
                ${severity === "high" ? "High risk" : "Medium risk"}
              </span>
            </div>
          </div>
          <p class="alert-desc">${escapeHtml(conflict.reason || "Potential irritation risk when combined.")}</p>
          ${matchedRule ? `<p class="alert-desc"><strong>Suggestion:</strong> ${escapeHtml(matchedRule.tip)}</p>` : ""}
          ${productsHtml ? `<div class="product-meta">${productsHtml}</div>` : ""}
          ${matched ? `<div class="chip-list">${matched}</div>` : ""}
        </article>
      `;
    })
    .join("");
}

function renderLoadingConflicts() {
  if (!conflictsListEl) return;
  conflictsListEl.innerHTML = Array.from({ length: 2 })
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

async function loadShelfConflicts({ notify = false } = {}) {
  if (isLoading) return;
  isLoading = true;

  const refreshBtn = document.getElementById("btn-refresh-lab");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (allConflicts.length === 0) {
    renderLoadingConflicts();
  }

  try {
    const [conflictsRes, expiryRes] = await Promise.all([
      productsApi.conflicts(),
      productsApi.expiring(30).catch(() => ({ expired: [], expiringSoon: [] })),
    ]);

    allConflicts = Array.isArray(conflictsRes?.conflicts)
      ? conflictsRes.conflicts
      : [];
    const expiredLen = Array.isArray(expiryRes?.expired)
      ? expiryRes.expired.length
      : 0;
    const soonLen = Array.isArray(expiryRes?.expiringSoon)
      ? expiryRes.expiringSoon.length
      : 0;
    expiringTotal = expiredLen + soonLen;

    renderStats();
    renderShelfConflicts();

    if (notify) {
      showToast("Conflict analysis refreshed.", "success");
    }
  } catch (err) {
    if (conflictsListEl) {
      conflictsListEl.innerHTML = `
        <div class="alert-item high">
          <div class="alert-top">
            <span class="alert-title">Could not load shelf conflicts</span>
            <span class="badge badge-danger">Offline</span>
          </div>
          <p class="alert-desc">${escapeHtml(err?.message || "Cannot reach DermShelf backend on port 5000.")}</p>
          <div>
            <button type="button" id="btn-retry-lab" class="btn btn-primary btn-sm">Retry</button>
          </div>
        </div>
      `;
      document
        .getElementById("btn-retry-lab")
        ?.addEventListener("click", () => loadShelfConflicts());
    }
    if (notify) {
      showToast(err?.message || "Could not refresh conflicts.", "error");
    }
  } finally {
    isLoading = false;
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

function renderQuickChips() {
  if (!chipPickerEl) return;
  chipPickerEl.innerHTML = QUICK_TEST_CHIPS.map(
    (name) => `
      <button
        type="button"
        class="picker-chip"
        data-ingredient="${escapeHtml(name)}"
        aria-pressed="false"
      >${escapeHtml(name)}</button>
    `
  ).join("");
}

function syncPickerChips() {
  if (!chipPickerEl) return;
  const currentSet = new Set(parseIngredients(testerInputEl?.value || ""));
  chipPickerEl.querySelectorAll(".picker-chip").forEach((chip) => {
    const ing = String(chip.dataset.ingredient || "").toLowerCase();
    const selected = currentSet.has(ing);
    chip.classList.toggle("selected", selected);
    chip.setAttribute("aria-pressed", String(selected));
  });
}

function renderTesterResults() {
  if (!testerResultsEl) return;
  const raw = testerInputEl?.value || "";
  const { ingredients, detectedGroups, warnings } = analyzeIngredients(raw);

  if (ingredients.length === 0) {
    testerResultsEl.innerHTML = `
      <div class="alert-item">
        <div class="alert-top">
          <span class="alert-title">Enter or select ingredients to test</span>
          <span class="badge badge-neutral">Instant check</span>
        </div>
        <p class="alert-desc">
          Try combining aliases like <strong>tretinoin, glycolic acid</strong> or <strong>ascorbic acid, salicylic acid</strong> to see how DermShelf maps them to active groups.
        </p>
      </div>
    `;
    return;
  }

  const groupChipsHtml =
    detectedGroups.length > 0
      ? `
        <div class="alert-item">
          <div class="alert-top">
            <span class="alert-title">Detected Active Groups (${detectedGroups.length})</span>
            <span class="badge badge-teal">Smart Alias Match</span>
          </div>
          <div class="chip-list">
            ${detectedGroups
              .map(
                (item) =>
                  `<span class="badge badge-teal">${escapeHtml(item.group.toUpperCase())}: ${escapeHtml(item.matches.join(", "))}</span>`
              )
              .join("")}
          </div>
        </div>
      `
      : `
        <p class="form-hint">
          No restricted active groups matched from your current input (${escapeHtml(ingredients.join(", "))}).
        </p>
      `;

  if (warnings.length === 0) {
    testerResultsEl.innerHTML = `
      <div class="alert-stack">
        ${groupChipsHtml}
        <div class="alert-item safe">
          <div class="alert-top">
            <span class="alert-title">No flagged conflicts found</span>
            <span class="badge badge-safe">Generally compatible</span>
          </div>
          <p class="alert-desc">
            These ingredients do not trigger DermShelf's core conflict rules. Individual sensitivity varies, so patch-testing new formulas is usually a good idea.
          </p>
        </div>
      </div>
    `;
    return;
  }

  const warningCards = warnings
    .map((warning) => {
      const severity = warning.severity === "high" ? "high" : "medium";
      return `
        <article class="alert-item ${severity}">
          <div class="alert-top">
            <span class="alert-title">${escapeHtml(formatPair(warning.pair))}</span>
            <span class="badge ${severity === "high" ? "badge-danger" : "badge-warning"}">
              ${severity === "high" ? "High risk" : "Medium risk"}
            </span>
          </div>
          <p class="alert-desc">${escapeHtml(warning.reason)}</p>
          <p class="alert-desc"><strong>Tip:</strong> ${escapeHtml(warning.tip)}</p>
          <div class="chip-list">
            ${warning.matchedIngredients
              .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
              .join("")}
          </div>
        </article>
      `;
    })
    .join("");

  testerResultsEl.innerHTML = `
    <div class="alert-stack">
      ${groupChipsHtml}
      ${warningCards}
    </div>
  `;
}

function renderReferenceTables() {
  const query = String(dictSearchEl?.value || "").trim().toLowerCase();

  if (aliasTableBodyEl) {
    const entries = Object.entries(INGREDIENT_ALIASES).filter(
      ([groupKey, aliases]) => {
        if (!query) return true;
        const meta = ALIAS_METADATA[groupKey] || {};
        const haystack = [
          groupKey,
          meta.label,
          meta.role,
          meta.watchWith,
          ...aliases,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      }
    );

    if (entries.length === 0) {
      aliasTableBodyEl.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.25rem;">
            No alias groups match "${escapeHtml(query)}".
          </td>
        </tr>
      `;
    } else {
      aliasTableBodyEl.innerHTML = entries
        .map(([groupKey, aliases]) => {
          const meta = ALIAS_METADATA[groupKey] || {
            label: groupKey.toUpperCase(),
            role: "Active skincare ingredient",
            watchWith: "Check compatibility rules",
          };
          return `
            <tr>
              <td><span class="badge badge-teal">${escapeHtml(meta.label)}</span></td>
              <td>
                <div class="chip-list">
                  ${aliases
                    .map((alias) => `<span class="chip">${escapeHtml(alias)}</span>`)
                    .join("")}
                </div>
              </td>
              <td>${escapeHtml(meta.role)}</td>
              <td>${escapeHtml(meta.watchWith)}</td>
            </tr>
          `;
        })
        .join("");
    }
  }

  if (rulesTableBodyEl) {
    const filteredRules = CONFLICT_RULES.filter((rule) => {
      if (!query) return true;
      const haystack = [
        ...rule.pair,
        rule.severity,
        rule.reason,
        rule.tip,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    if (filteredRules.length === 0) {
      rulesTableBodyEl.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.25rem;">
            No conflict rules match "${escapeHtml(query)}".
          </td>
        </tr>
      `;
    } else {
      rulesTableBodyEl.innerHTML = filteredRules
        .map((rule) => {
          const isHigh = rule.severity === "high";
          return `
            <tr>
              <td><strong>${escapeHtml(formatPair(rule.pair))}</strong></td>
              <td>
                <span class="badge ${isHigh ? "badge-danger" : "badge-warning"}">
                  ${isHigh ? "High" : "Medium"}
                </span>
              </td>
              <td>${escapeHtml(rule.reason)}</td>
              <td>${escapeHtml(rule.tip)}</td>
            </tr>
          `;
        })
        .join("");
    }
  }
}

function handleChipClick(event) {
  const chip = event.target.closest(".picker-chip");
  if (!chip || !testerInputEl) return;

  const target = String(chip.dataset.ingredient || "").trim().toLowerCase();
  if (!target) return;

  const current = parseIngredients(testerInputEl.value);
  const exists = current.includes(target);
  const updated = exists
    ? current.filter((item) => item !== target)
    : [...current, target];

  testerInputEl.value = updated.join(", ");
  syncPickerChips();
  renderTesterResults();
}

async function init() {
  const user = await initAppLayout({
    activePage: "ingredients",
    title: "Ingredient Lab",
    subtitle: "Inspect shelf conflicts, test ingredient pairings, and browse active aliases",
    autoBadges: false,
    topbarActions: `
      <button type="button" id="btn-refresh-lab" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="routine.html" class="btn btn-primary btn-sm">Open Routine</a>
    `,
  });

  if (!user) return;

  statTotalEl = document.getElementById("lab-stat-total");
  statHighEl = document.getElementById("lab-stat-high");
  statSameSlotEl = document.getElementById("lab-stat-same-slot");
  statGroupsEl = document.getElementById("lab-stat-groups");
  filtersEl = document.getElementById("lab-conflict-filters");
  conflictsListEl = document.getElementById("lab-shelf-conflicts");
  chipPickerEl = document.getElementById("tester-chip-picker");
  testerInputEl = document.getElementById("tester-input");
  testerResultsEl = document.getElementById("tester-results");
  dictSearchEl = document.getElementById("dict-search");
  aliasTableBodyEl = document.getElementById("alias-table-body");
  rulesTableBodyEl = document.getElementById("rules-table-body");

  renderQuickChips();
  renderTesterResults();
  renderReferenceTables();

  document
    .getElementById("btn-refresh-lab")
    ?.addEventListener("click", () => loadShelfConflicts({ notify: true }));

  filtersEl?.addEventListener("click", (event) => {
    const btn = event.target.closest(".filter-pill");
    if (!btn?.dataset.filter) return;
    activeFilter = btn.dataset.filter;
    renderFilterPills();
    renderShelfConflicts();
  });

  chipPickerEl?.addEventListener("click", handleChipClick);

  testerInputEl?.addEventListener("input", () => {
    syncPickerChips();
    renderTesterResults();
  });

  document
    .getElementById("btn-test-conflicts")
    ?.addEventListener("click", () => {
      syncPickerChips();
      renderTesterResults();
    });

  document
    .getElementById("btn-clear-tester")
    ?.addEventListener("click", () => {
      if (testerInputEl) testerInputEl.value = "";
      syncPickerChips();
      renderTesterResults();
    });

  dictSearchEl?.addEventListener("input", renderReferenceTables);

  await loadShelfConflicts();
}

init();
