import {
  contentApi,
  escapeHtml,
  formatDate,
  getWikiSummary,
  safeUrl,
} from "./api.js";
import { initAppLayout, showToast } from "./layout.js";

const CATEGORIES = [
  { id: "ALL", label: "All Topics" },
  { id: "barrier", label: "Skin Barrier" },
  { id: "actives", label: "Actives & Layering" },
  { id: "sun", label: "Sun Care" },
  { id: "hydration", label: "Hydration" },
  { id: "acne", label: "Blemish Care" },
  { id: "routine", label: "Routines" },
];

const CATEGORY_META = {
  barrier: { label: "Skin Barrier", code: "SB", coverClass: "barrier" },
  actives: { label: "Actives", code: "AC", coverClass: "actives" },
  sun: { label: "Sun Care", code: "UV", coverClass: "sun" },
  hydration: { label: "Hydration", code: "HY", coverClass: "hydration" },
  acne: { label: "Blemish Care", code: "BC", coverClass: "acne" },
  routine: { label: "Routines", code: "RT", coverClass: "routine" },
};

const WIKI_QUICK_TERMS = [
  "Niacinamide",
  "Retinol",
  "Salicylic acid",
  "Hyaluronic acid",
  "Ceramide",
  "Sunscreen",
  "Azelaic acid",
  "Alpha hydroxy acid",
];

const FALLBACK_ARTICLES = [
  {
    slug: "skin-barrier-repair-basics",
    title: "Signs of a Compromised Skin Barrier & How to Reset It",
    category: "barrier",
    readTime: "4 min read",
    summary:
      "Stinging from gentle products, sudden flakiness, and redness often point toward an overworked barrier. Here is how to simplify for a calmer baseline.",
    tags: ["ceramides", "recovery", "sensitive"],
    publishedAt: "2026-12-01",
    sections: [
      {
        heading: "Common signals to watch for",
        body: "When the outer lipid layer gets disrupted by over-exfoliation, harsh cleansers, or dry weather, water escapes more easily and irritants sting faster.",
        bullets: [
          "Tightness right after cleansing, even with mild water",
          "Products that used to feel comfortable suddenly tingling",
          "Patchy redness, flaking, or unexpected breakouts",
        ],
      },
      {
        heading: "A simple reset approach",
        body: "Most mild irritation calms down when strong actives are paused temporarily and your routine returns to gentle basics.",
        bullets: [
          "Pause retinoids, AHAs, BHAs, and scrubs for roughly 1–2 weeks",
          "Use lukewarm water and a non-foaming, fragrance-free cleanser",
          "Apply a moisturizer with ceramides, glycerin, or panthenol twice daily",
          "Keep daily broad-spectrum sunscreen in the morning",
        ],
      },
    ],
    keyTakeaway:
      "Reintroduce actives one at a time, starting 1–2 nights per week once stinging and flaking have settled.",
  },
  {
    slug: "smart-layering-retinol-and-acids",
    title: "How to Alternate Retinoids, AHAs, and BHAs Without Overdoing It",
    category: "actives",
    readTime: "5 min read",
    summary:
      "Strong ingredients often deliver steadier results when spaced across separate evenings instead of stacked into a single routine.",
    tags: ["retinol", "aha", "bha"],
    publishedAt: "2026-12-04",
    sections: [
      {
        heading: "Why splitting slots matters",
        body: "Combining retinoids with exfoliating acids in the same routine raises the chance of dryness, peeling, and sensitivity—especially for beginners or anyone adjusting to a new strength.",
      },
      {
        heading: "Example weekly rhythm",
        body: "A balanced schedule leaves recovery nights between stronger steps so the barrier can keep pace.",
        bullets: [
          "Exfoliation night: gentle BHA or AHA serum + plain moisturizer",
          "Retinoid night: pea-sized retinoid buffered between moisturizer layers",
          "Recovery nights: hydrating serum + barrier cream with no exfoliants",
          "Mornings: gentle cleanse, optional antioxidant serum, and SPF 30–50",
        ],
      },
    ],
    keyTakeaway:
      "Consistency with mild spacing typically outperforms stacking multiple strong treatments in one sitting.",
  },
  {
    slug: "sunscreen-reapplication-real-life",
    title: "Sunscreen Myths & Practical Reapplication Tips for Busy Days",
    category: "sun",
    readTime: "4 min read",
    summary:
      "High SPF on the bottle only helps when applied generously and refreshed during long stretches of daylight, sweat, or commuting.",
    tags: ["spf", "uv index", "daily care"],
    publishedAt: "2026-12-07",
    sections: [
      {
        heading: "Amount matters more than small SPF jumps",
        body: "Using too thin a layer sharply drops real-world protection. A commonly used rule of thumb is about two finger-lengths for the face and neck.",
      },
      {
        heading: "Making reapplication realistic",
        body: "If you are mostly indoors away from direct windows, morning application often covers much of the day. Outdoors, reapplying roughly every 2 hours—or after heavy sweating—keeps coverage more reliable.",
        bullets: [
          "Stick sunscreens make midday top-ups easy around the cheekbones and forehead",
          "Check UV peak hours in Skin Forecast before extended outdoor errands",
          "Pair sunscreen with shade, hats, and sunglasses on high-UV afternoons",
        ],
      },
    ],
    keyTakeaway:
      "The best sunscreen is the one comfortable enough to apply generously every morning.",
  },
  {
    slug: "humidity-vs-hydration-guide",
    title: "Dry vs. Humid Weather: Adjusting Moisturizer & Humectants",
    category: "hydration",
    readTime: "3 min read",
    summary:
      "Dewy skin in summer can suddenly feel tight in winter or air-conditioned rooms. Match textures to the humidity around you.",
    tags: ["hyaluronic acid", "humidity", "climate"],
    publishedAt: "2026-12-09",
    sections: [
      {
        heading: "When air is humid (70%+)",
        body: "Heavy balms can feel greasy during hot, sticky weather. Lightweight gel-creams, niacinamide serums, and fluid sunscreens generally layer more comfortably while still keeping skin hydrated.",
      },
      {
        heading: "When air is dry or AC-cooled (under ~35%)",
        body: "Water evaporates faster from the surface. Layer humectants like hyaluronic acid or glycerin onto slightly damp skin, then seal them in right away with a richer cream containing ceramides or squalane.",
      },
    ],
    keyTakeaway:
      "You rarely need to replace your entire shelf—swapping moisturizer weight between seasons is often enough.",
  },
  {
    slug: "purging-vs-breakouts-explained",
    title: "Skin Purging vs. Regular Breakouts: How to Tell Them Apart",
    category: "acne",
    readTime: "4 min read",
    summary:
      "Not every bump after starting a new product is a purge. Timing, location, and ingredient type give helpful clues.",
    tags: ["acne", "salicylic acid", "retinol"],
    publishedAt: "2026-12-12",
    sections: [
      {
        heading: "Which ingredients can cause purging",
        body: "Purging typically happens only with ingredients that speed up cell turnover—such as retinoids, AHAs, BHAs, or azelaic acid. A plain moisturizer, oil, or sunscreen usually will not cause purging.",
      },
      {
        heading: "Quick comparison cues",
        bullets: [
          "Location: purging usually appears in spots where you normally break out; reactions can pop up in new areas",
          "Duration: mild purging generally settles within about 4–6 weeks",
          "Comfort: intense itching, burning, or swelling points toward irritation rather than purging",
        ],
      },
    ],
    keyTakeaway:
      "If bumps keep worsening past 6 weeks or feel itchy and inflamed, pause the product and consider checking in with a dermatologist.",
  },
  {
    slug: "minimalist-3-step-routine-framework",
    title: "Building a Minimalist 3-Step Routine That Actually Sticks",
    category: "routine",
    readTime: "3 min read",
    summary:
      "Before adding serums and masks, a dependable cleanser, moisturizer, and sunscreen cover most daily skincare fundamentals.",
    tags: ["beginner", "minimalist", "consistency"],
    publishedAt: "2026-12-15",
    sections: [
      {
        heading: "The three core pillars",
        bullets: [
          "Cleanse: remove sunscreen, sweat, and grime gently without leaving skin squeaky-tight",
          "Moisturize: support barrier comfort with humectants and soothing lipids",
          "Protect (AM): finish mornings with broad-spectrum SPF 30 or higher",
        ],
      },
      {
        heading: "When to add targeted treatments",
        body: "Once the core trio feels comfortable for 2–4 weeks, you can introduce one targeted serum—like vitamin C, niacinamide, salicylic acid, or retinol—based on your main goal.",
      },
    ],
    keyTakeaway:
      "A steady 3-step routine done daily usually beats an elaborate 10-step routine abandoned after a week.",
  },
];

let activeCategory = "ALL";
let currentArticles = [];
let usingFallback = false;
let articleSeq = 0;
let wikiSeq = 0;
let searchTimer = null;

let searchInputEl = null;
let categoryPillsEl = null;
let sourceNoticeEl = null;
let countEl = null;
let gridEl = null;
let emptyEl = null;

let modalEl = null;
let modalTitleEl = null;
let modalMetaEl = null;
let modalBodyEl = null;

let wikiFormEl = null;
let wikiInputEl = null;
let wikiSubmitBtnEl = null;
let wikiQuickPillsEl = null;
let wikiResultEl = null;

function getCategoryMeta(category) {
  const key = String(category || "routine").toLowerCase();
  return (
    CATEGORY_META[key] || {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      code: "SK",
      coverClass: "routine",
    }
  );
}

function getArticleSlug(article) {
  return String(article?.slug || article?._id || article?.id || "");
}

function getArticleSummary(article) {
  return String(
    article?.summary || article?.excerpt || article?.description || ""
  ).trim();
}

function renderCategoryPills() {
  if (!categoryPillsEl) return;
  categoryPillsEl.innerHTML = CATEGORIES.map((cat) => {
    const active = cat.id === activeCategory;
    return `
      <button
        type="button"
        class="filter-pill ${active ? "active" : ""}"
        data-category="${escapeHtml(cat.id)}"
        aria-pressed="${String(active)}"
      >${escapeHtml(cat.label)}</button>
    `;
  }).join("");
}

function renderWikiQuickTerms() {
  if (!wikiQuickPillsEl) return;
  wikiQuickPillsEl.innerHTML = WIKI_QUICK_TERMS.map(
    (term) => `
      <button
        type="button"
        class="filter-pill"
        data-term="${escapeHtml(term)}"
      >${escapeHtml(term)}</button>
    `
  ).join("");
}

function renderLoadingGrid() {
  if (!gridEl || !emptyEl) return;
  emptyEl.classList.add("hidden");
  gridEl.classList.remove("hidden");
  gridEl.innerHTML = Array.from({ length: 6 })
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

function renderSourceNotice() {
  if (!sourceNoticeEl) return;
  if (usingFallback) {
    sourceNoticeEl.classList.remove("hidden");
    sourceNoticeEl.innerHTML = `
      <div>
        <strong>Curated Reading Mode:</strong> Showing built-in skincare guides because <code>/api/v1/articles</code> is not active yet. Once the backend content API is connected, articles will load live from MongoDB.
      </div>
    `;
  } else {
    sourceNoticeEl.classList.add("hidden");
    sourceNoticeEl.innerHTML = "";
  }
}

function filterFallbackArticles(category, search) {
  const query = String(search || "").trim().toLowerCase();
  return FALLBACK_ARTICLES.filter((article) => {
    if (category !== "ALL" && article.category !== category) {
      return false;
    }
    if (!query) return true;
    const tagsText = Array.isArray(article.tags) ? article.tags.join(" ") : "";
    const haystack = [article.title, article.summary, article.category, tagsText]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
}

function renderArticles(articles, query = "") {
  currentArticles = articles;
  renderSourceNotice();

  if (countEl) {
    countEl.textContent = `${articles.length} article${articles.length === 1 ? "" : "s"}`;
  }

  if (!gridEl || !emptyEl) return;

  if (articles.length === 0) {
    gridEl.innerHTML = "";
    gridEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    emptyEl.innerHTML = `
      <h3>No articles found</h3>
      <p>${
        query
          ? `Nothing matched "${escapeHtml(query)}". Try another keyword or switch back to All Topics.`
          : "No articles are available in this category yet."
      }</p>
      <button type="button" id="btn-reset-journal" class="btn btn-secondary btn-sm">Reset Filters</button>
    `;
    document
      .getElementById("btn-reset-journal")
      ?.addEventListener("click", () => {
        activeCategory = "ALL";
        if (searchInputEl) searchInputEl.value = "";
        renderCategoryPills();
        loadArticles();
      });
    return;
  }

  emptyEl.classList.add("hidden");
  gridEl.classList.remove("hidden");

  gridEl.innerHTML = articles
    .map((article, index) => {
      const meta = getCategoryMeta(article.category);
      const readTime = String(article.readTime || "4 min read");
      const summary = getArticleSummary(article);
      const tags = Array.isArray(article.tags) ? article.tags.slice(0, 2) : [];

      return `
        <article class="article-card">
          <div class="article-cover ${escapeHtml(meta.coverClass)}">
            <div class="article-cover-icon">${escapeHtml(meta.code)}</div>
            <span class="badge badge-teal">${escapeHtml(meta.label)}</span>
          </div>
          <div class="article-body">
            <div class="article-meta">
              <span>${escapeHtml(readTime)}</span>
              ${
                article.publishedAt
                  ? `<span>${escapeHtml(formatDate(article.publishedAt))}</span>`
                  : ""
              }
            </div>
            <h3 class="article-title">${escapeHtml(article.title)}</h3>
            <p class="article-excerpt">${escapeHtml(summary)}</p>
            <div class="article-footer">
              <div class="chip-list">
                ${tags.map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}
              </div>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                data-action="read"
                data-index="${index}"
              >Read &rarr;</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadArticles({ notify = false } = {}) {
  const seq = ++articleSeq;
  const query = String(searchInputEl?.value || "").trim();
  const refreshBtn = document.getElementById("btn-refresh-journal");

  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  if (currentArticles.length === 0) {
    renderLoadingGrid();
  }

  try {
    const res = await contentApi.articles({
      category: activeCategory,
      search: query,
    });
    if (seq !== articleSeq) return;

    const list = Array.isArray(res?.articles)
      ? res.articles
      : Array.isArray(res)
        ? res
        : null;

    if (list) {
      usingFallback = false;
      renderArticles(list, query);
      if (notify) {
        showToast("Journal articles synced from server.", "success");
      }
      return;
    }
    throw new Error("Unexpected articles response");
  } catch {
    if (seq !== articleSeq) return;
    usingFallback = true;
    const filtered = filterFallbackArticles(activeCategory, query);
    renderArticles(filtered, query);
    if (notify) {
      showToast("Showing curated built-in articles.", "");
    }
  } finally {
    if (seq === articleSeq && refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

function buildArticleProseHtml(article) {
  const parts = [];

  if (Array.isArray(article?.sections) && article.sections.length > 0) {
    for (const section of article.sections) {
      if (section?.heading) {
        parts.push(`<h4>${escapeHtml(section.heading)}</h4>`);
      }
      if (section?.body) {
        parts.push(`<p>${escapeHtml(section.body)}</p>`);
      }
      if (Array.isArray(section?.bullets) && section.bullets.length > 0) {
        const items = section.bullets
          .map((bullet) => `<li>${escapeHtml(bullet)}</li>`)
          .join("");
        parts.push(`<ul>${items}</ul>`);
      }
    }
  } else if (typeof article?.content === "string" && article.content.trim()) {
    const blocks = article.content.trim().split(/\n{2,}/);
    for (const block of blocks) {
      const safeBlock = escapeHtml(block.trim()).replaceAll("\n", "<br>");
      parts.push(`<p>${safeBlock}</p>`);
    }
  } else if (typeof article?.body === "string" && article.body.trim()) {
    const blocks = article.body.trim().split(/\n{2,}/);
    for (const block of blocks) {
      const safeBlock = escapeHtml(block.trim()).replaceAll("\n", "<br>");
      parts.push(`<p>${safeBlock}</p>`);
    }
  } else if (getArticleSummary(article)) {
    parts.push(`<p>${escapeHtml(getArticleSummary(article))}</p>`);
  }

  if (article?.keyTakeaway) {
    parts.push(
      `<div class="reader-takeaway"><strong>Key Takeaway:</strong> ${escapeHtml(article.keyTakeaway)}</div>`
    );
  }

  parts.push(
    `<p class="form-hint" style="margin-top:0.35rem;">Educational skincare guidance only—for persistent irritation, severe acne, or diagnosed skin conditions, consult a dermatologist.</p>`
  );

  return parts.join("");
}

function populateReaderModal(article) {
  if (!modalEl || !article) return;

  const meta = getCategoryMeta(article.category);
  const readTime = String(article.readTime || "4 min read");
  const tags = Array.isArray(article.tags) ? article.tags : [];

  if (modalTitleEl) {
    modalTitleEl.textContent = String(article.title || "Skin Journal Article");
  }

  if (modalMetaEl) {
    modalMetaEl.innerHTML = `
      <span class="badge badge-teal">${escapeHtml(meta.label)}</span>
      <span class="badge badge-neutral">${escapeHtml(readTime)}</span>
      ${
        article.publishedAt
          ? `<span class="badge badge-neutral">${escapeHtml(formatDate(article.publishedAt))}</span>`
          : ""
      }
      ${tags.map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}
    `;
  }

  if (modalBodyEl) {
    modalBodyEl.innerHTML = buildArticleProseHtml(article);
  }
}

async function openArticleModal(article) {
  if (!modalEl || !article) return;
  populateReaderModal(article);
  modalEl.classList.remove("hidden");

  const slug = getArticleSlug(article);
  if (!usingFallback && slug) {
    try {
      const res = await contentApi.article(slug);
      const fullArticle = res?.article || (res?.title ? res : null);
      if (fullArticle && !modalEl.classList.contains("hidden")) {
        populateReaderModal(fullArticle);
      }
    } catch {
      // Keep already rendered summary/body smoothly
    }
  }
}

function closeArticleModal() {
  if (!modalEl) return;
  modalEl.classList.add("hidden");
}

function renderWikiLoading(term) {
  if (!wikiResultEl) return;
  wikiResultEl.classList.remove("hidden");
  wikiResultEl.innerHTML = `
    <div class="wiki-card">
      <div class="wiki-content">
        <div class="skeleton-block skeleton-line short"></div>
        <div class="skeleton-block skeleton-line medium"></div>
        <div class="skeleton-block skeleton-line"></div>
        <span class="form-hint">Looking up "${escapeHtml(term)}" on Wikipedia...</span>
      </div>
    </div>
  `;
}

function renderWikiSummary(data) {
  if (!wikiResultEl) return;
  const title = String(data?.title || "Topic Summary");
  const description = String(data?.description || "");
  const extract = String(data?.extract || "No short summary available.");
  const thumbUrl = safeUrl(data?.thumbnail?.source || "");
  const pageUrl = safeUrl(
    data?.content_urls?.desktop?.page ||
      data?.content_urls?.mobile?.page ||
      ""
  );

  wikiResultEl.classList.remove("hidden");
  wikiResultEl.innerHTML = `
    <div class="wiki-card">
      ${
        thumbUrl
          ? `<img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(title)}" class="wiki-thumb" loading="lazy" />`
          : ""
      }
      <div class="wiki-content">
        <h3>${escapeHtml(title)}</h3>
        ${description ? `<span class="wiki-desc">${escapeHtml(description)}</span>` : ""}
        <p class="wiki-extract">${escapeHtml(extract)}</p>
        ${
          pageUrl
            ? `<a href="${escapeHtml(pageUrl)}" target="_blank" rel="noopener noreferrer" class="wiki-link">Read full Wikipedia article &rarr;</a>`
            : ""
        }
      </div>
    </div>
  `;
}

async function runWikiLookup(rawTerm) {
  const term = String(rawTerm ?? wikiInputEl?.value ?? "").trim();
  if (!term) {
    showToast("Enter a skincare ingredient or term to look up.", "error");
    wikiInputEl?.focus();
    return;
  }

  if (wikiInputEl && wikiInputEl.value !== term) {
    wikiInputEl.value = term;
  }

  const seq = ++wikiSeq;
  if (wikiSubmitBtnEl) {
    wikiSubmitBtnEl.disabled = true;
    wikiSubmitBtnEl.textContent = "Searching...";
  }
  renderWikiLoading(term);

  try {
    const data = await getWikiSummary(term);
    if (seq !== wikiSeq) return;
    renderWikiSummary(data);
  } catch (err) {
    if (seq !== wikiSeq) return;
    if (wikiResultEl) {
      wikiResultEl.classList.remove("hidden");
      wikiResultEl.innerHTML = `
        <div class="alert-item" style="margin-top:1rem;">
          <div class="alert-top">
            <span class="alert-title">Term not found</span>
            <span class="badge badge-warning">Wikipedia</span>
          </div>
          <p class="alert-desc">${escapeHtml(err?.message || "Could not load summary.")} Try a standard name like "Niacinamide", "Retinol", or "Salicylic acid".</p>
        </div>
      `;
    }
  } finally {
    if (seq === wikiSeq && wikiSubmitBtnEl) {
      wikiSubmitBtnEl.disabled = false;
      wikiSubmitBtnEl.textContent = "Look Up Term";
    }
  }
}

async function init() {
  const user = await initAppLayout({
    activePage: "journal",
    title: "Skin Journal",
    subtitle: "Evidence-informed skincare guides and live dermatology term summaries",
    topbarActions: `
      <button type="button" id="btn-refresh-journal" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="tips.html" class="btn btn-primary btn-sm">Daily Tips</a>
    `,
  });

  if (!user) return;

  searchInputEl = document.getElementById("journal-search-input");
  categoryPillsEl = document.getElementById("journal-category-pills");
  sourceNoticeEl = document.getElementById("journal-source-notice");
  countEl = document.getElementById("journal-count");
  gridEl = document.getElementById("journal-grid");
  emptyEl = document.getElementById("journal-empty");

  modalEl = document.getElementById("article-modal");
  modalTitleEl = document.getElementById("article-modal-title");
  modalMetaEl = document.getElementById("article-modal-meta");
  modalBodyEl = document.getElementById("article-modal-body");

  wikiFormEl = document.getElementById("wiki-form");
  wikiInputEl = document.getElementById("wiki-input");
  wikiSubmitBtnEl = document.getElementById("wiki-submit");
  wikiQuickPillsEl = document.getElementById("wiki-quick-pills");
  wikiResultEl = document.getElementById("wiki-result");

  renderCategoryPills();
  renderWikiQuickTerms();

  document
    .getElementById("btn-refresh-journal")
    ?.addEventListener("click", () => loadArticles({ notify: true }));

  categoryPillsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-category]");
    if (!btn?.dataset.category) return;
    activeCategory = btn.dataset.category;
    renderCategoryPills();
    loadArticles();
  });

  searchInputEl?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadArticles();
    }, 250);
  });

  gridEl?.addEventListener("click", (event) => {
    const btn = event.target.closest('[data-action="read"]');
    if (!btn) return;
    const article = currentArticles[Number(btn.dataset.index)];
    if (article) openArticleModal(article);
  });

  document
    .getElementById("btn-close-article-modal")
    ?.addEventListener("click", closeArticleModal);
  document
    .getElementById("btn-close-article-footer")
    ?.addEventListener("click", closeArticleModal);
  modalEl?.addEventListener("click", (event) => {
    if (event.target === modalEl) closeArticleModal();
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      modalEl &&
      !modalEl.classList.contains("hidden")
    ) {
      closeArticleModal();
    }
  });

  wikiFormEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    runWikiLookup(wikiInputEl?.value || "");
  });

  wikiQuickPillsEl?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-term]");
    if (!pill?.dataset.term) return;
    runWikiLookup(pill.dataset.term);
  });

  wikiResultEl?.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (img instanceof HTMLImageElement && img.classList.contains("wiki-thumb")) {
        img.remove();
      }
    },
    true
  );

  await loadArticles();

  const params = new URLSearchParams(window.location.search);
  const articleSlug = params.get("article");
  if (articleSlug) {
    const match = currentArticles.find((a) => getArticleSlug(a) === articleSlug);
    if (match) openArticleModal(match);
  }
  const termParam = params.get("term");
  if (termParam) {
    runWikiLookup(termParam);
  }
}

init();