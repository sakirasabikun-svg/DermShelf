import {
  escapeHtml,
  formatDate,
  formatDaysText,
  parseIngredients,
  productsApi,
} from "./api.js";
import { initAppLayout, showToast, updateNavBadges } from "./layout.js";

const ALLOWED_CATEGORIES = new Set([
  "cleanser",
  "toner",
  "serum",
  "moisturizer",
  "sunscreen",
  "treatment",
  "other",
]);
const ALLOWED_SLOTS = new Set(["AM", "PM", "BOTH"]);
const ALLOWED_STATUS_FILTERS = new Set([
  "ALL",
  "CONFLICT",
  "EXPIRING",
  "EXPIRED",
  "SAFE",
]);
const MAX_VISIBLE_INGREDIENTS = 6;

let allProducts = [];
let allConflicts = [];
let expiredCount = 0;
let expiringSoonCount = 0;
let conflictSeverityByProductId = new Map();
let isLoading = false;
let isSaving = false;

let countEl = null;
let conflictBannerEl = null;
let searchInputEl = null;
let filterSlotEl = null;
let filterCategoryEl = null;
let filterStatusEl = null;
let sortSelectEl = null;
let clearFiltersBtn = null;
let productsGridEl = null;
let emptyStateEl = null;

let modalEl = null;
let modalTitleEl = null;
let formEl = null;
let idInputEl = null;
let nameInputEl = null;
let brandInputEl = null;
let categoryInputEl = null;
let slotInputEl = null;
let expiryInputEl = null;
let ingredientsInputEl = null;
let errorEl = null;
let saveBtnEl = null;
let cancelBtnEl = null;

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

function toDateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function buildConflictMap(conflicts = []) {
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

function getExpiryStatus(product) {
  const days = getDaysRemaining(product?.expiryDate);
  if (days === null) {
    return { kind: "NONE", days: null, badgeClass: "badge-neutral", label: "No expiry" };
  }
  if (days < 0) {
    return { kind: "EXPIRED", days, badgeClass: "badge-danger", label: formatDaysText(days) };
  }
  if (days <= 7) {
    return { kind: "EXPIRING", days, badgeClass: "badge-danger", label: formatDaysText(days) };
  }
  if (days <= 30) {
    return { kind: "EXPIRING", days, badgeClass: "badge-warning", label: formatDaysText(days) };
  }
  return { kind: "SAFE", days, badgeClass: "badge-safe", label: formatDaysText(days) };
}

function hasActiveFilters() {
  return Boolean(
    searchInputEl?.value.trim() ||
      (filterSlotEl && filterSlotEl.value !== "ALL") ||
      (filterCategoryEl && filterCategoryEl.value !== "ALL") ||
      (filterStatusEl && filterStatusEl.value !== "ALL")
  );
}

function getFilteredProducts() {
  const query = String(searchInputEl?.value || "").trim().toLowerCase();
  const slotFilter = String(filterSlotEl?.value || "ALL").toUpperCase();
  const categoryFilter = String(filterCategoryEl?.value || "ALL").toLowerCase();
  const statusFilter = String(filterStatusEl?.value || "ALL").toUpperCase();
  const sortBy = String(sortSelectEl?.value || "newest");

  const filtered = allProducts.filter((product) => {
    const id = getProductId(product);
    const slot = String(product.routineSlot || "BOTH").toUpperCase();
    const category = String(product.category || "other").toLowerCase();
    const ingredients = Array.isArray(product.ingredients) ? product.ingredients : [];

    if (slotFilter !== "ALL" && slot !== slotFilter) {
      return false;
    }

    if (categoryFilter !== "all" && category !== categoryFilter) {
      return false;
    }

    if (statusFilter === "CONFLICT" && !conflictSeverityByProductId.has(id)) {
      return false;
    }
    if (statusFilter === "EXPIRED" && getExpiryStatus(product).kind !== "EXPIRED") {
      return false;
    }
    if (statusFilter === "EXPIRING" && getExpiryStatus(product).kind !== "EXPIRING") {
      return false;
    }
    if (statusFilter === "SAFE") {
      const expiryKind = getExpiryStatus(product).kind;
      if (
        conflictSeverityByProductId.has(id) ||
        expiryKind === "EXPIRED" ||
        expiryKind === "EXPIRING"
      ) {
        return false;
      }
    }

    if (query) {
      const haystack = [
        product.name,
        product.brand,
        product.category,
        slot,
        ...ingredients,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });

  if (sortBy === "name") {
    filtered.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  } else if (sortBy === "expiry") {
    filtered.sort((a, b) => {
      const daysA = getDaysRemaining(a.expiryDate);
      const daysB = getDaysRemaining(b.expiryDate);
      if (daysA === null && daysB === null) return 0;
      if (daysA === null) return 1;
      if (daysB === null) return -1;
      return daysA - daysB;
    });
  } else {
    filtered.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }

  return filtered;
}

function renderConflictBanner() {
  if (!conflictBannerEl) return;

  if (allConflicts.length === 0) {
    conflictBannerEl.classList.add("hidden");
    conflictBannerEl.innerHTML = "";
    return;
  }

  const sameSlotCount = allConflicts.filter((c) => c.sameRoutineSlot).length;
  const hasHigh = allConflicts.some((c) => c.severity === "high");
  const levelClass = hasHigh || sameSlotCount > 0 ? "high" : "medium";
  const badgeClass = levelClass === "high" ? "badge-danger" : "badge-warning";

  conflictBannerEl.classList.remove("hidden");
  conflictBannerEl.innerHTML = `
    <div class="alert-item ${levelClass}">
      <div class="alert-top">
        <span class="alert-title">
          ${allConflicts.length} active ingredient conflict${allConflicts.length === 1 ? "" : "s"} on your shelf
        </span>
        <div class="product-meta">
          ${
            sameSlotCount > 0
              ? `<span class="badge badge-danger">${sameSlotCount} in same slot</span>`
              : `<span class="badge badge-neutral">Different slots</span>`
          }
          <a href="ingredients.html" class="btn btn-secondary btn-sm">Inspect in Lab</a>
        </div>
      </div>
      <p class="alert-desc">
        Flagged cards are marked below. Edit a product's routine slot or review Ingredient Lab to separate clashing actives.
      </p>
      <div class="chip-list">
        ${allConflicts
          .slice(0, 4)
          .map((conflict) => {
            const pair = Array.isArray(conflict.pair)
              ? conflict.pair.map((p) => String(p).toUpperCase()).join(" + ")
              : "Pair";
            return `<span class="badge ${badgeClass}">${escapeHtml(pair)}</span>`;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderProducts() {
  if (!productsGridEl || !emptyStateEl) return;

  const filtered = getFilteredProducts();
  const filtersOn = hasActiveFilters();

  clearFiltersBtn?.classList.toggle("hidden", !filtersOn);

  if (countEl) {
    if (allProducts.length === 0) {
      countEl.textContent = "0 products";
    } else if (filtersOn) {
      countEl.textContent = `${filtered.length} of ${allProducts.length} products`;
    } else {
      countEl.textContent = `${allProducts.length} product${allProducts.length === 1 ? "" : "s"}`;
    }
  }

  if (filtered.length === 0) {
    productsGridEl.innerHTML = "";
    productsGridEl.classList.add("hidden");
    emptyStateEl.classList.remove("hidden");

    if (allProducts.length === 0) {
      emptyStateEl.innerHTML = `
        <h3>Your shelf is empty</h3>
        <p>Add your first skincare product to track routine slots, smart ingredient conflicts, and expiry dates.</p>
        <div class="hero-cta" style="justify-content:center;margin-bottom:0;">
          <button type="button" id="empty-add-btn" class="btn btn-primary btn-sm">+ Add Product</button>
          <a href="lookup.html" class="btn btn-secondary btn-sm">Search Live Lookup</a>
        </div>
      `;
      document
        .getElementById("empty-add-btn")
        ?.addEventListener("click", () => openAddModal());
    } else {
      emptyStateEl.innerHTML = `
        <h3>No matching products</h3>
        <p>Try adjusting your search term or resetting the active slot, category, or status filters.</p>
        <button type="button" id="empty-clear-btn" class="btn btn-secondary btn-sm">Clear Filters</button>
      `;
      document
        .getElementById("empty-clear-btn")
        ?.addEventListener("click", resetFilters);
    }
    return;
  }

  emptyStateEl.classList.add("hidden");
  productsGridEl.classList.remove("hidden");

  productsGridEl.innerHTML = filtered
    .map((product) => {
      const id = getProductId(product);
      const slot = String(product.routineSlot || "BOTH").toUpperCase();
      const brand = String(product.brand || "Unbranded");
      const categoryLabel = formatCategory(product.category);
      const expiryStatus = getExpiryStatus(product);
      const conflictSeverity = conflictSeverityByProductId.get(id);
      const ingredients = Array.isArray(product.ingredients)
        ? product.ingredients
        : [];

      const visibleIngredients = ingredients.slice(0, MAX_VISIBLE_INGREDIENTS);
      const remainingCount = ingredients.length - visibleIngredients.length;

      const ingredientsHtml =
        ingredients.length > 0
          ? `
            <div class="chip-list">
              ${visibleIngredients
                .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
                .join("")}
              ${
                remainingCount > 0
                  ? `<span class="chip">+${remainingCount} more</span>`
                  : ""
              }
            </div>
          `
          : `<p class="form-hint">No ingredients added yet.</p>`;

      const conflictBadge = conflictSeverity
        ? `<span class="badge ${conflictSeverity === "high" ? "badge-danger" : "badge-warning"}">${conflictSeverity === "high" ? "High conflict" : "Conflict"}</span>`
        : "";

      return `
        <article class="product-card" data-product-id="${escapeHtml(id)}">
          <div class="product-top">
            <div>
              <div class="product-brand">${escapeHtml(brand)}</div>
              <h3 class="product-name">${escapeHtml(product.name)}</h3>
            </div>
            <span class="badge ${getSlotBadgeClass(slot)}">${escapeHtml(slot)}</span>
          </div>

          <div class="product-meta">
            <span class="badge badge-neutral">${escapeHtml(categoryLabel)}</span>
            ${conflictBadge}
          </div>

          ${ingredientsHtml}

          <div class="product-expiry">
            <span>Exp: ${escapeHtml(formatDate(product.expiryDate))}</span>
            <span class="badge ${expiryStatus.badgeClass} tabular">${escapeHtml(expiryStatus.label)}</span>
          </div>

          <div class="product-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(id)}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(id)}">Delete</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function resetFilters() {
  if (searchInputEl) searchInputEl.value = "";
  if (filterSlotEl) filterSlotEl.value = "ALL";
  if (filterCategoryEl) filterCategoryEl.value = "ALL";
  if (filterStatusEl) filterStatusEl.value = "ALL";
  renderProducts();
}

function showLoadingState() {
  if (!productsGridEl || !emptyStateEl) return;
  emptyStateEl.classList.add("hidden");
  productsGridEl.classList.remove("hidden");
  productsGridEl.innerHTML = Array.from({ length: 6 })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
        <div class="skeleton-block skeleton-line"></div>
        <div class="skeleton-block skeleton-line short"></div>
      </div>
    `
    )
    .join("");
}

function showLoadError(message) {
  if (!productsGridEl || !emptyStateEl) return;
  productsGridEl.innerHTML = "";
  productsGridEl.classList.add("hidden");
  emptyStateEl.classList.remove("hidden");
  emptyStateEl.innerHTML = `
    <h3>Could not load your shelf</h3>
    <p>${escapeHtml(message)}</p>
    <button type="button" id="empty-retry-btn" class="btn btn-primary btn-sm">Retry</button>
  `;
  document
    .getElementById("empty-retry-btn")
    ?.addEventListener("click", () => loadShelfData());
}

async function loadShelfData({ notify = false } = {}) {
  if (isLoading) return;
  isLoading = true;

  const refreshBtn = document.getElementById("btn-refresh-shelf");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (allProducts.length === 0) {
    showLoadingState();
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

    conflictSeverityByProductId = buildConflictMap(allConflicts);

    updateNavBadges({
      conflicts: allConflicts.length,
      expiring: expiredCount + expiringSoonCount,
    });

    renderConflictBanner();
    renderProducts();

    if (notify) {
      showToast("Shelf synced with server.", "success");
    }
  } catch (err) {
    showLoadError(
      err?.message || "Cannot reach DermShelf backend on port 5000."
    );
    if (notify) {
      showToast(err?.message || "Failed to refresh shelf.", "error");
    }
  } finally {
    isLoading = false;
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

function showModalError(message) {
  if (!errorEl) return;
  errorEl.textContent = String(message || "Please check your inputs.");
  errorEl.classList.remove("hidden");
}

function clearModalError() {
  if (!errorEl) return;
  errorEl.textContent = "";
  errorEl.classList.add("hidden");
}

function setSavingState(saving) {
  isSaving = saving;
  if (saveBtnEl) {
    saveBtnEl.disabled = saving;
    saveBtnEl.textContent = saving
      ? "Saving..."
      : idInputEl?.value
        ? "Save Changes"
        : "Add Product";
  }
  if (cancelBtnEl) cancelBtnEl.disabled = saving;
}

function openAddModal(prefill = {}) {
  if (!modalEl || !formEl) return;
  formEl.reset();
  clearModalError();

  if (idInputEl) idInputEl.value = "";
  if (modalTitleEl) modalTitleEl.textContent = "Add Product";
  if (saveBtnEl) saveBtnEl.textContent = "Add Product";

  if (nameInputEl && prefill.name) nameInputEl.value = String(prefill.name);
  if (brandInputEl && prefill.brand) brandInputEl.value = String(prefill.brand);
  if (categoryInputEl) {
    const cat = String(prefill.category || "serum").toLowerCase();
    categoryInputEl.value = ALLOWED_CATEGORIES.has(cat) ? cat : "serum";
  }
  if (slotInputEl) {
    const slot = String(prefill.routineSlot || "BOTH").toUpperCase();
    slotInputEl.value = ALLOWED_SLOTS.has(slot) ? slot : "BOTH";
  }
  if (expiryInputEl) {
    expiryInputEl.value = prefill.expiryDate
      ? toDateInputValue(prefill.expiryDate)
      : "";
  }
  if (ingredientsInputEl && prefill.ingredients) {
    ingredientsInputEl.value = String(prefill.ingredients);
  }

  modalEl.classList.remove("hidden");
  setTimeout(() => nameInputEl?.focus(), 20);
}

function openEditModal(product) {
  if (!modalEl || !formEl || !product) return;
  clearModalError();

  const id = getProductId(product);
  const category = String(product.category || "other").toLowerCase();
  const slot = String(product.routineSlot || "BOTH").toUpperCase();
  const ingredients = Array.isArray(product.ingredients)
    ? product.ingredients.join(", ")
    : "";

  if (idInputEl) idInputEl.value = id;
  if (modalTitleEl) modalTitleEl.textContent = "Edit Product";
  if (saveBtnEl) saveBtnEl.textContent = "Save Changes";
  if (nameInputEl) nameInputEl.value = product.name || "";
  if (brandInputEl) brandInputEl.value = product.brand || "";
  if (categoryInputEl) {
    categoryInputEl.value = ALLOWED_CATEGORIES.has(category) ? category : "other";
  }
  if (slotInputEl) {
    slotInputEl.value = ALLOWED_SLOTS.has(slot) ? slot : "BOTH";
  }
  if (expiryInputEl) {
    expiryInputEl.value = toDateInputValue(product.expiryDate);
  }
  if (ingredientsInputEl) {
    ingredientsInputEl.value = ingredients;
  }

  modalEl.classList.remove("hidden");
  setTimeout(() => nameInputEl?.focus(), 20);
}

function closeModal() {
  if (!modalEl || isSaving) return;
  modalEl.classList.add("hidden");
  clearModalError();
}

async function handleDeleteProduct(productId, buttonEl) {
  const product = allProducts.find((item) => getProductId(item) === productId);
  if (!product) return;

  const confirmed = window.confirm(
    `Delete "${product.name}" from your shelf? This action cannot be undone.`
  );
  if (!confirmed) return;

  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.textContent = "Deleting...";
  }

  try {
    await productsApi.remove(productId);
    showToast(`Deleted "${product.name}".`, "success");
    await loadShelfData();
  } catch (err) {
    showToast(err?.message || "Could not delete product.", "error");
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = "Delete";
    }
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();
  if (isSaving) return;

  clearModalError();

  const editingId = idInputEl?.value.trim() || "";
  const name = nameInputEl?.value.trim() || "";
  const brand = brandInputEl?.value.trim() || "";
  const category = String(categoryInputEl?.value || "other").toLowerCase();
  const routineSlot = String(slotInputEl?.value || "BOTH").toUpperCase();
  const expiryDate = expiryInputEl?.value || "";
  const ingredients = parseIngredients(ingredientsInputEl?.value || "");

  if (!name) {
    showModalError("Product name is required.");
    nameInputEl?.focus();
    return;
  }

  const payload = {
    name,
    brand,
    category: ALLOWED_CATEGORIES.has(category) ? category : "other",
    routineSlot: ALLOWED_SLOTS.has(routineSlot) ? routineSlot : "BOTH",
    ingredients,
    expiryDate,
  };

  setSavingState(true);

  try {
    const res = editingId
      ? await productsApi.update(editingId, payload)
      : await productsApi.create(payload);

    const updatedConflicts = Array.isArray(res?.conflicts) ? res.conflicts : [];
    const sameSlotConflicts = updatedConflicts.filter((c) => c.sameRoutineSlot);

    setSavingState(false);
    closeModal();

    if (sameSlotConflicts.length > 0) {
      showToast(
        `${editingId ? "Updated" : "Added"} "${name}" — ${sameSlotConflicts.length} same-slot conflict(s) detected.`,
        "error"
      );
    } else if (updatedConflicts.length > 0) {
      showToast(
        `${editingId ? "Updated" : "Added"} "${name}" — note: cross-slot conflict exists.`,
        ""
      );
    } else {
      showToast(
        editingId ? `Updated "${name}".` : `Added "${name}" to your shelf.`,
        "success"
      );
    }

    await loadShelfData();
  } catch (err) {
    setSavingState(false);
    showModalError(err?.message || "Could not save product.");
  }
}

function handleQueryParams() {
  const params = new URLSearchParams(window.location.search);

  const slotParam = params.get("slot")?.toUpperCase();
  if (slotParam && ALLOWED_SLOTS.has(slotParam) && filterSlotEl) {
    filterSlotEl.value = slotParam;
  }

  const statusParam = params.get("filter")?.toUpperCase();
  if (statusParam && ALLOWED_STATUS_FILTERS.has(statusParam) && filterStatusEl) {
    filterStatusEl.value = statusParam;
  }

  const categoryParam = params.get("category")?.toLowerCase();
  if (
    params.get("action") !== "add" &&
    categoryParam &&
    ALLOWED_CATEGORIES.has(categoryParam) &&
    filterCategoryEl
  ) {
    filterCategoryEl.value = categoryParam;
  }

  const editId = params.get("edit");
  if (editId) {
    const target = allProducts.find((item) => getProductId(item) === editId);
    if (target) {
      openEditModal(target);
      window.history.replaceState({}, "", "shelf.html");
    }
    return;
  }

  if (params.get("action") === "add") {
    openAddModal({
      name: params.get("name") || "",
      brand: params.get("brand") || "",
      category: params.get("category") || "serum",
      routineSlot: params.get("routineSlot") || "BOTH",
      ingredients: params.get("ingredients") || "",
    });
    window.history.replaceState({}, "", "shelf.html");
  }
}

async function init() {
  const user = await initAppLayout({
    activePage: "shelf",
    title: "My Shelf",
    subtitle: "Manage products, routine slots, ingredients, and expiry dates",
    autoBadges: false,
    topbarActions: `
      <button type="button" id="btn-refresh-shelf" class="btn btn-secondary btn-sm">Refresh</button>
      <button type="button" id="btn-add-product" class="btn btn-primary btn-sm">+ Add Product</button>
    `,
  });

  if (!user) return;

  countEl = document.getElementById("shelf-count");
  conflictBannerEl = document.getElementById("shelf-conflict-banner");
  searchInputEl = document.getElementById("search-input");
  filterSlotEl = document.getElementById("filter-slot");
  filterCategoryEl = document.getElementById("filter-category");
  filterStatusEl = document.getElementById("filter-status");
  sortSelectEl = document.getElementById("sort-select");
  clearFiltersBtn = document.getElementById("btn-clear-filters");
  productsGridEl = document.getElementById("products-grid");
  emptyStateEl = document.getElementById("empty-state");

  modalEl = document.getElementById("product-modal");
  modalTitleEl = document.getElementById("modal-title");
  formEl = document.getElementById("product-form");
  idInputEl = document.getElementById("product-id");
  nameInputEl = document.getElementById("product-name");
  brandInputEl = document.getElementById("product-brand");
  categoryInputEl = document.getElementById("product-category");
  slotInputEl = document.getElementById("product-slot");
  expiryInputEl = document.getElementById("product-expiry");
  ingredientsInputEl = document.getElementById("product-ingredients");
  errorEl = document.getElementById("product-error");
  saveBtnEl = document.getElementById("btn-save-product");
  cancelBtnEl = document.getElementById("btn-cancel-modal");

  document
    .getElementById("btn-add-product")
    ?.addEventListener("click", () => openAddModal());
  document
    .getElementById("btn-refresh-shelf")
    ?.addEventListener("click", () => loadShelfData({ notify: true }));

  searchInputEl?.addEventListener("input", renderProducts);
  filterSlotEl?.addEventListener("change", renderProducts);
  filterCategoryEl?.addEventListener("change", renderProducts);
  filterStatusEl?.addEventListener("change", renderProducts);
  sortSelectEl?.addEventListener("change", renderProducts);
  clearFiltersBtn?.addEventListener("click", resetFilters);

  productsGridEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (!id) return;

    if (action === "edit") {
      const target = allProducts.find((item) => getProductId(item) === id);
      if (target) openEditModal(target);
    } else if (action === "delete") {
      handleDeleteProduct(id, btn);
    }
  });

  document
    .getElementById("btn-close-modal")
    ?.addEventListener("click", closeModal);
  cancelBtnEl?.addEventListener("click", closeModal);
  modalEl?.addEventListener("click", (event) => {
    if (event.target === modalEl) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modalEl && !modalEl.classList.contains("hidden")) {
      closeModal();
    }
  });

  formEl?.addEventListener("submit", handleFormSubmit);

  await loadShelfData();
  handleQueryParams();
}

init();