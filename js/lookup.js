import {
  escapeHtml,
  getProductByBarcode,
  parseIngredients,
  productsApi,
  safeUrl,
  searchBeautyProducts,
} from "./api.js";
import { initAppLayout, refreshNavBadges, showToast } from "./layout.js";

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

const QUICK_SEARCHES = [
  "CeraVe cleanser",
  "Niacinamide serum",
  "Salicylic acid",
  "Sunscreen SPF 50",
  "Retinol",
  "La Roche-Posay",
];

let currentMode = "name";
let currentResults = [];
let selectedProduct = null;
let requestSeq = 0;
let isSaving = false;

let modeTabsEl = null;
let formEl = null;
let inputEl = null;
let submitBtnEl = null;
let quickPillsEl = null;
let metaEl = null;
let resultsEl = null;
let emptyEl = null;

let modalEl = null;
let modalTitleEl = null;
let modalPreviewEl = null;
let addFormEl = null;
let addNameEl = null;
let addBrandEl = null;
let addCategoryEl = null;
let addSlotEl = null;
let addExpiryEl = null;
let addIngredientsEl = null;
let addErrorEl = null;
let saveBtnEl = null;
let cancelBtnEl = null;
let openFullFormLinkEl = null;

function getProductDisplayName(product) {
  return String(
    product?.product_name_en ||
      product?.product_name ||
      product?.generic_name ||
      "Unnamed Product"
  ).trim();
}

function getProductBrand(product) {
  const raw = String(product?.brands || "").trim();
  if (!raw) return "";
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");
}

function getProductImageUrl(product) {
  return safeUrl(
    product?.image_front_small_url ||
      product?.image_front_url ||
      product?.image_url ||
      ""
  );
}

function getBrandInitials(name, brand) {
  const source = String(brand || name || "DS").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || "DS";
}

function extractIngredientsText(product) {
  const direct = String(
    product?.ingredients_text_en || product?.ingredients_text || ""
  ).trim();
  if (direct) return direct;

  if (Array.isArray(product?.ingredients)) {
    return product.ingredients
      .map((item) => String(item?.text || "").trim())
      .filter(Boolean)
      .join(", ");
  }

  return "";
}

function cleanIngredientList(rawText) {
  const normalized = String(rawText || "")
    .replaceAll("_", " ")
    .replace(/\r?\n/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return [];

  return parseIngredients(normalized)
    .map((item) => item.replace(/^[*\-•\s]+|[.\s]+$/g, "").trim())
    .filter((item) => item.length > 0 && item.length <= 80);
}

function inferCategory(product) {
  const tags = Array.isArray(product?.categories_tags)
    ? product.categories_tags.join(" ")
    : "";
  const haystack = [
    getProductDisplayName(product),
    product?.categories || "",
    tags,
  ]
    .join(" ")
    .toLowerCase();

  if (/\b(sunscreen|sunblock|spf|sun care|uv)\b/.test(haystack)) {
    return "sunscreen";
  }
  if (/\b(cleanser|face wash|washing|foaming|micellar|makeup remover)\b/.test(haystack)) {
    return "cleanser";
  }
  if (/\b(toner|essence|mist|lotion tonique)\b/.test(haystack)) {
    return "toner";
  }
  if (/\b(serum|ampoule|concentrate|booster|elixir)\b/.test(haystack)) {
    return "serum";
  }
  if (/\b(retinol|retinoid|adapalene|tretinoin|peel|exfoliant|treatment|spot|mask)\b/.test(haystack)) {
    return "treatment";
  }
  if (/\b(moisturizer|moisturiser|cream|lotion|balm|emulsion|hydrat)\b/.test(haystack)) {
    return "moisturizer";
  }
  return "other";
}

function inferRoutineSlot(category, ingredients) {
  if (category === "sunscreen") return "AM";
  const joined = ingredients.join(" ");
  if (/\b(retinol|retinoid|retinal|tretinoin|adapalene|glycolic|lactic)\b/.test(joined)) {
    return "PM";
  }
  return "BOTH";
}

function buildShelfPrefillUrl(product) {
  const name = getProductDisplayName(product);
  const brand = getProductBrand(product);
  const category = inferCategory(product);
  const ingredients = cleanIngredientList(extractIngredientsText(product));
  const routineSlot = inferRoutineSlot(category, ingredients);

  const params = new URLSearchParams({
    action: "add",
    name,
    brand,
    category,
    routineSlot,
  });

  if (ingredients.length > 0) {
    params.set("ingredients", ingredients.slice(0, 20).join(", ").slice(0, 700));
  }

  return `shelf.html?${params.toString()}`;
}

function setMode(mode) {
  currentMode = mode === "barcode" ? "barcode" : "name";
  const isBarcode = currentMode === "barcode";

  modeTabsEl?.querySelectorAll(".lookup-tab").forEach((btn) => {
    const active = btn.dataset.mode === currentMode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  if (inputEl) {
    inputEl.placeholder = isBarcode
      ? "Enter product barcode (e.g. 3337875597395)..."
      : "Search product name, brand, or active (e.g. CeraVe, niacinamide)...";
    inputEl.inputMode = isBarcode ? "numeric" : "search";
  }

  if (submitBtnEl) {
    submitBtnEl.textContent = isBarcode ? "Lookup Barcode" : "Search Products";
  }

  quickPillsEl?.classList.toggle("hidden", isBarcode);
}

function renderQuickPills() {
  if (!quickPillsEl) return;
  quickPillsEl.innerHTML = QUICK_SEARCHES.map(
    (term) => `
      <button type="button" class="filter-pill" data-query="${escapeHtml(term)}">
        ${escapeHtml(term)}
      </button>
    `
  ).join("");
}

function setSearchingState(searching) {
  if (!submitBtnEl) return;
  submitBtnEl.disabled = searching;
  if (searching) {
    submitBtnEl.textContent = "Searching...";
  } else {
    submitBtnEl.textContent =
      currentMode === "barcode" ? "Lookup Barcode" : "Search Products";
  }
}

function renderSkeletons() {
  if (!resultsEl || !emptyEl) return;
  emptyEl.classList.add("hidden");
  resultsEl.classList.remove("hidden");
  resultsEl.innerHTML = Array.from({ length: 6 })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-block skeleton-media"></div>
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
        <div class="skeleton-block skeleton-line"></div>
      </div>
    `
    )
    .join("");
}

function showEmptyState({ title, description, showRetry = false, query = "" }) {
  if (!resultsEl || !emptyEl) return;
  resultsEl.innerHTML = "";
  resultsEl.classList.add("hidden");
  emptyEl.classList.remove("hidden");
  emptyEl.innerHTML = `
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(description)}</p>
    ${
      showRetry
        ? `<button type="button" id="btn-retry-lookup" class="btn btn-primary btn-sm">Retry Search</button>`
        : ""
    }
  `;

  if (showRetry) {
    document
      .getElementById("btn-retry-lookup")
      ?.addEventListener("click", () => runLookup(query));
  }
}

function renderResults(products, queryLabel) {
  currentResults = products;

  if (metaEl) {
    metaEl.textContent =
      products.length > 0
        ? `Showing ${products.length} result${products.length === 1 ? "" : "s"} for "${queryLabel}"`
        : "";
    metaEl.classList.toggle("hidden", products.length === 0);
  }

  if (!resultsEl || !emptyEl) return;

  if (products.length === 0) {
    showEmptyState({
      title: "No products found",
      description:
        "Open Beauty Facts is community-maintained and may not list every local SKU. Try a shorter brand/product name or add it manually to your shelf.",
    });
    return;
  }

  emptyEl.classList.add("hidden");
  resultsEl.classList.remove("hidden");

  resultsEl.innerHTML = products
    .map((product, index) => {
      const name = getProductDisplayName(product);
      const brand = getProductBrand(product) || "Brand unlisted";
      const imgUrl = getProductImageUrl(product);
      const initials = getBrandInitials(name, brand === "Brand unlisted" ? "" : brand);
      const ingredientsText = extractIngredientsText(product).replaceAll("_", " ");
      const ingredientPreview = ingredientsText
        ? ingredientsText
        : "Ingredient list not available on this community entry.";
      const code = String(product?.code || "").trim();

      return `
        <article class="lookup-card" data-index="${index}">
          <div class="lookup-media" data-initials="${escapeHtml(initials)}">
            ${
              imgUrl
                ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(name)}" loading="lazy" />`
                : `<div class="lookup-placeholder">${escapeHtml(initials)}</div>`
            }
          </div>
          <div class="lookup-body">
            <div class="lookup-brand">${escapeHtml(brand)}</div>
            <h3 class="lookup-name">${escapeHtml(name)}</h3>
            ${code ? `<span class="form-hint tabular">Barcode: ${escapeHtml(code)}</span>` : ""}
            <p class="lookup-ingredients">${escapeHtml(ingredientPreview)}</p>
            <div class="lookup-footer">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-action="inspect"
                data-index="${index}"
              >Details</button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                data-action="add"
                data-index="${index}"
              >+ Add to Shelf</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

async function runLookup(rawQuery) {
  const query = String(rawQuery ?? inputEl?.value ?? "").trim();
  if (!query) {
    showToast(
      currentMode === "barcode"
        ? "Please enter a barcode number first."
        : "Please enter a product name or brand to search.",
      "error"
    );
    inputEl?.focus();
    return;
  }

  if (inputEl && inputEl.value !== query) {
    inputEl.value = query;
  }

  const seq = ++requestSeq;
  setSearchingState(true);
  renderSkeletons();
  if (metaEl) {
    metaEl.textContent = "Querying Open Beauty Facts...";
    metaEl.classList.remove("hidden");
  }

  try {
    if (currentMode === "barcode") {
      const product = await getProductByBarcode(query);
      if (seq !== requestSeq) return;
      renderResults([product], query);
    } else {
      const rawProducts = await searchBeautyProducts(query);
      if (seq !== requestSeq) return;
      const cleaned = rawProducts.filter(
        (item) =>
          item &&
          (item.product_name_en || item.product_name || item.generic_name)
      );
      renderResults(cleaned, query);
    }
  } catch (err) {
    if (seq !== requestSeq) return;
    if (metaEl) {
      metaEl.textContent = "";
      metaEl.classList.add("hidden");
    }
    showEmptyState({
      title: currentMode === "barcode" ? "Barcode lookup failed" : "Search unavailable",
      description:
        err?.message ||
        "Open Beauty Facts can occasionally be slow or unreachable. Please try again in a moment.",
      showRetry: true,
      query,
    });
  } finally {
    if (seq === requestSeq) {
      setSearchingState(false);
    }
  }
}

function clearModalError() {
  if (!addErrorEl) return;
  addErrorEl.textContent = "";
  addErrorEl.classList.add("hidden");
}

function showModalError(message) {
  if (!addErrorEl) return;
  addErrorEl.textContent = String(message || "Could not add product.");
  addErrorEl.classList.remove("hidden");
}

function setSavingState(saving) {
  isSaving = saving;
  if (saveBtnEl) {
    saveBtnEl.disabled = saving;
    saveBtnEl.textContent = saving ? "Adding..." : "Save to My Shelf";
  }
  if (cancelBtnEl) cancelBtnEl.disabled = saving;
}

function openProductModal(product) {
  if (!modalEl || !product) return;
  selectedProduct = product;
  clearModalError();

  const name = getProductDisplayName(product);
  const brand = getProductBrand(product);
  const imgUrl = getProductImageUrl(product);
  const initials = getBrandInitials(name, brand);
  const rawIngredients = extractIngredientsText(product);
  const parsedIngredients = cleanIngredientList(rawIngredients);
  const inferredCategory = inferCategory(product);
  const inferredSlot = inferRoutineSlot(inferredCategory, parsedIngredients);
  const code = String(product?.code || "").trim();
  const externalUrl = safeUrl(product?.url || "");

  if (modalTitleEl) {
    modalTitleEl.textContent = name;
  }

  if (modalPreviewEl) {
    const chipsHtml =
      parsedIngredients.length > 0
        ? `
          <div class="chip-list" style="margin-top:0.5rem;">
            ${parsedIngredients
              .slice(0, 12)
              .map((ing) => `<span class="chip">${escapeHtml(ing)}</span>`)
              .join("")}
            ${
              parsedIngredients.length > 12
                ? `<span class="chip">+${parsedIngredients.length - 12} more</span>`
                : ""
            }
          </div>
        `
        : `<p class="form-hint">No structured ingredient tags found—you can enter them manually below.</p>`;

    modalPreviewEl.innerHTML = `
      <div class="wiki-card" style="margin-top:0;margin-bottom:1.1rem;">
        ${
          imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(name)}" class="wiki-thumb" style="object-fit:contain;padding:0.35rem;" />`
            : `<div class="lookup-placeholder" style="width:82px;height:82px;flex-shrink:0;">${escapeHtml(initials)}</div>`
        }
        <div class="wiki-content">
          <div class="product-meta">
            ${brand ? `<span class="badge badge-teal">${escapeHtml(brand)}</span>` : ""}
            ${code ? `<span class="badge badge-neutral tabular">${escapeHtml(code)}</span>` : ""}
          </div>
          ${
            externalUrl
              ? `<a href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer" class="wiki-link">View source on Open Beauty Facts &rarr;</a>`
              : ""
          }
          ${chipsHtml}
        </div>
      </div>
    `;
  }

  if (addNameEl) addNameEl.value = name;
  if (addBrandEl) addBrandEl.value = brand;
  if (addCategoryEl) {
    addCategoryEl.value = ALLOWED_CATEGORIES.has(inferredCategory)
      ? inferredCategory
      : "other";
  }
  if (addSlotEl) {
    addSlotEl.value = ALLOWED_SLOTS.has(inferredSlot) ? inferredSlot : "BOTH";
  }
  if (addExpiryEl) addExpiryEl.value = "";
  if (addIngredientsEl) {
    addIngredientsEl.value = parsedIngredients.join(", ");
  }
  if (openFullFormLinkEl) {
    openFullFormLinkEl.href = buildShelfPrefillUrl(product);
  }

  modalEl.classList.remove("hidden");
  setTimeout(() => addNameEl?.focus(), 20);
}

function closeProductModal() {
  if (!modalEl || isSaving) return;
  modalEl.classList.add("hidden");
  selectedProduct = null;
  clearModalError();
}

async function handleSaveToShelf(event) {
  event.preventDefault();
  if (isSaving) return;
  clearModalError();

  const name = addNameEl?.value.trim() || "";
  const brand = addBrandEl?.value.trim() || "";
  const category = String(addCategoryEl?.value || "other").toLowerCase();
  const routineSlot = String(addSlotEl?.value || "BOTH").toUpperCase();
  const expiryDate = addExpiryEl?.value || "";
  const ingredients = parseIngredients(addIngredientsEl?.value || "");

  if (!name) {
    showModalError("Product name is required.");
    addNameEl?.focus();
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
    const res = await productsApi.create(payload);
    const conflicts = Array.isArray(res?.conflicts) ? res.conflicts : [];
    const sameSlotConflicts = conflicts.filter((c) => c?.sameRoutineSlot);

    setSavingState(false);
    closeProductModal();
    refreshNavBadges();

    if (sameSlotConflicts.length > 0) {
      showToast(
        `Added "${name}" — warning: ${sameSlotConflicts.length} same-slot conflict(s) detected.`,
        "error"
      );
    } else if (conflicts.length > 0) {
      showToast(
        `Added "${name}" — note: cross-slot conflict exists on your shelf.`,
        ""
      );
    } else {
      showToast(`Added "${name}" to your shelf.`, "success");
    }
  } catch (err) {
    setSavingState(false);
    showModalError(
      err?.message ||
        "Could not save product. Make sure the backend server is running."
    );
  }
}

function handleBrokenImage(event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) return;
  const media = img.closest(".lookup-media");
  if (!media) return;
  const initials = media.dataset.initials || "DS";
  media.innerHTML = `<div class="lookup-placeholder">${escapeHtml(initials)}</div>`;
}

async function init() {
  const user = await initAppLayout({
    activePage: "lookup",
    title: "Live Lookup",
    subtitle: "Search real skincare products and barcodes via Open Beauty Facts",
    topbarActions: `
      <a href="shelf.html" class="btn btn-secondary btn-sm">My Shelf</a>
      <a href="shelf.html?action=add" class="btn btn-primary btn-sm">+ Manual Add</a>
    `,
  });

  if (!user) return;

  modeTabsEl = document.getElementById("lookup-mode-tabs");
  formEl = document.getElementById("lookup-form");
  inputEl = document.getElementById("lookup-input");
  submitBtnEl = document.getElementById("lookup-submit");
  quickPillsEl = document.getElementById("lookup-quick-pills");
  metaEl = document.getElementById("lookup-meta");
  resultsEl = document.getElementById("lookup-results");
  emptyEl = document.getElementById("lookup-empty");

  modalEl = document.getElementById("lookup-modal");
  modalTitleEl = document.getElementById("lookup-modal-title");
  modalPreviewEl = document.getElementById("lookup-modal-preview");
  addFormEl = document.getElementById("lookup-add-form");
  addNameEl = document.getElementById("lookup-add-name");
  addBrandEl = document.getElementById("lookup-add-brand");
  addCategoryEl = document.getElementById("lookup-add-category");
  addSlotEl = document.getElementById("lookup-add-slot");
  addExpiryEl = document.getElementById("lookup-add-expiry");
  addIngredientsEl = document.getElementById("lookup-add-ingredients");
  addErrorEl = document.getElementById("lookup-add-error");
  saveBtnEl = document.getElementById("btn-save-lookup-product");
  cancelBtnEl = document.getElementById("btn-cancel-lookup-modal");
  openFullFormLinkEl = document.getElementById("lookup-open-full-form");

  renderQuickPills();
  setMode("name");

  modeTabsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest(".lookup-tab");
    if (!btn?.dataset.mode) return;
    setMode(btn.dataset.mode);
    inputEl?.focus();
  });

  formEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    runLookup(inputEl?.value || "");
  });

  quickPillsEl?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-query]");
    if (!pill?.dataset.query) return;
    setMode("name");
    runLookup(pill.dataset.query);
  });

  resultsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const index = Number(btn.dataset.index);
    const product = currentResults[index];
    if (!product) return;
    openProductModal(product);
  });

  resultsEl?.addEventListener("error", handleBrokenImage, true);

  document
    .getElementById("btn-close-lookup-modal")
    ?.addEventListener("click", closeProductModal);
  cancelBtnEl?.addEventListener("click", closeProductModal);
  modalEl?.addEventListener("click", (event) => {
    if (event.target === modalEl) closeProductModal();
  });
  modalPreviewEl?.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      const initials = selectedProduct
        ? getBrandInitials(
            getProductDisplayName(selectedProduct),
            getProductBrand(selectedProduct)
          )
        : "DS";
      const fallback = document.createElement("div");
      fallback.className = "lookup-placeholder";
      fallback.style.width = "82px";
      fallback.style.height = "82px";
      fallback.style.flexShrink = "0";
      fallback.textContent = initials;
      img.replaceWith(fallback);
    },
    true
  );

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      modalEl &&
      !modalEl.classList.contains("hidden")
    ) {
      closeProductModal();
    }
  });

  addFormEl?.addEventListener("submit", handleSaveToShelf);

  const params = new URLSearchParams(window.location.search);
  const barcodeParam = params.get("barcode");
  const queryParam = params.get("q");
  if (barcodeParam) {
    setMode("barcode");
    runLookup(barcodeParam);
  } else if (queryParam) {
    setMode("name");
    runLookup(queryParam);
  }
}

init();