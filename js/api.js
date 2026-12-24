export const API_BASE = "http://127.0.0.1:5000/api/v1";

const TOKEN_KEY = "dermshelf_token";
const USER_KEY = "dermshelf_user";
const CITY_KEY = "dermshelf_city";

export const DEFAULT_CITY = {
  name: "Dhaka",
  admin1: "Dhaka Division",
  country: "Bangladesh",
  latitude: 23.8103,
  longitude: 90.4125,
};

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setAuth(token, user) {
  if (typeof token === "string" && token.trim()) {
    localStorage.setItem(TOKEN_KEY, token.trim());
  }
  if (user && typeof user === "object") {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getSavedCity() {
  try {
    const raw = localStorage.getItem(CITY_KEY);
    if (!raw) return DEFAULT_CITY;
    const parsed = JSON.parse(raw);
    const lat = Number(parsed?.latitude);
    const lon = Number(parsed?.longitude);
    if (!parsed?.name || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return DEFAULT_CITY;
    }
    return {
      name: String(parsed.name),
      admin1: parsed.admin1 ? String(parsed.admin1) : "",
      country: parsed.country ? String(parsed.country) : "",
      latitude: lat,
      longitude: lon,
    };
  } catch {
    return DEFAULT_CITY;
  }
}

export function setSavedCity(city) {
  const lat = Number(city?.latitude);
  const lon = Number(city?.longitude);
  if (!city?.name || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
  const clean = {
    name: String(city.name).trim(),
    admin1: city.admin1 ? String(city.admin1).trim() : "",
    country: city.country ? String(city.country).trim() : "",
    latitude: lat,
    longitude: lon,
  };
  localStorage.setItem(CITY_KEY, JSON.stringify(clean));
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

export function formatDate(value) {
  if (!value) return "No expiry set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatDaysText(days) {
  const num = Number(days);
  if (!Number.isFinite(num)) return "";
  if (num < 0) return `Expired ${Math.abs(num)}d ago`;
  if (num === 0) return "Expires today";
  return `${num}d left`;
}

export function parseIngredients(input) {
  const list = Array.isArray(input)
    ? input
    : String(input ?? "").split(/[,;\n]+/);
  return [
    ...new Set(
      list.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
    ),
  ];
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch(path, options = {}) {
  const {
    skipAuth = false,
    noRedirect = false,
    timeoutMs = 12000,
    headers: customHeaders = {},
    ...rest
  } = options;

  const token = getToken();
  const headers = {
    ...(rest.body !== undefined && rest.body !== null
      ? { "Content-Type": "application/json" }
      : {}),
    ...customHeaders,
  };

  if (token && !skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetchWithTimeout(
      `${API_BASE}${path}`,
      { ...rest, headers },
      timeoutMs
    );
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Server request timed out. Please try again.");
    }
    throw new Error(
      "Cannot reach DermShelf server. Make sure the backend is running on port 5000."
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && !skipAuth && !noRedirect) {
      clearAuth();
      if (!window.location.pathname.endsWith("auth.html")) {
        window.location.href = "auth.html";
      }
    }
    const err = new Error(data.message || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  return data;
}

export const authApi = {
  login(email, password) {
    return apiFetch("/auth/login", {
      method: "POST",
      skipAuth: true,
      noRedirect: true,
      body: JSON.stringify({ email, password }),
    });
  },
  register(name, email, password) {
    return apiFetch("/auth/register", {
      method: "POST",
      skipAuth: true,
      noRedirect: true,
      body: JSON.stringify({ name, email, password }),
    });
  },
  me() {
    return apiFetch("/auth/me");
  },
};

export const productsApi = {
  list() {
    return apiFetch("/products");
  },
  create(payload) {
    return apiFetch("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(id, payload) {
    return apiFetch(`/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  remove(id) {
    return apiFetch(`/products/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
  conflicts() {
    return apiFetch("/products/conflicts");
  },
  expiring(days = 30) {
    return apiFetch(`/products/expiring?days=${encodeURIComponent(days)}`);
  },
};

export const contentApi = {
  articles(params = {}) {
    const query = new URLSearchParams();
    if (params.category && params.category !== "ALL") {
      query.set("category", params.category);
    }
    if (params.search && String(params.search).trim()) {
      query.set("search", String(params.search).trim());
    }
    const qs = query.toString();
    return apiFetch(`/articles${qs ? `?${qs}` : ""}`, {
      skipAuth: true,
      noRedirect: true,
    });
  },
  article(slug) {
    return apiFetch(`/articles/${encodeURIComponent(slug)}`, {
      skipAuth: true,
      noRedirect: true,
    });
  },
  tips(params = {}) {
    const query = new URLSearchParams();
    if (params.skinType && params.skinType !== "ALL") {
      query.set("skinType", params.skinType);
    }
    if (params.timeOfDay && params.timeOfDay !== "ALL") {
      query.set("timeOfDay", params.timeOfDay);
    }
    const qs = query.toString();
    return apiFetch(`/tips${qs ? `?${qs}` : ""}`, {
      skipAuth: true,
      noRedirect: true,
    });
  },
  dailyTip() {
    return apiFetch("/tips/daily", {
      skipAuth: true,
      noRedirect: true,
    });
  },
};

export async function searchCity(query) {
  const clean = String(query ?? "").trim();
  if (!clean) return [];
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}` +
    `&count=6&language=en&format=json`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error("City search service is currently unavailable.");
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

export async function getSkinClimate(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("Invalid coordinates provided.");
  }

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lon)}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,uv_index,wind_speed_10m` +
    `&daily=uv_index_max,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`;

  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lon)}` +
    `&current=us_aqi,pm2_5,pm10&timezone=auto`;

  const [weatherRes, airRes] = await Promise.all([
    fetchWithTimeout(weatherUrl),
    fetchWithTimeout(airUrl).catch(() => null),
  ]);

  if (!weatherRes.ok) {
    throw new Error("Could not load live weather data right now.");
  }

  const weather = await weatherRes.json();
  const airQuality = airRes && airRes.ok ? await airRes.json().catch(() => null) : null;

  return { weather, airQuality };
}

export function getUvMeta(uv) {
  const val = Number(uv ?? 0);
  if (val >= 11) {
    return { label: "Extreme", badgeClass: "badge-danger", meterClass: "high" };
  }
  if (val >= 8) {
    return { label: "Very High", badgeClass: "badge-danger", meterClass: "high" };
  }
  if (val >= 6) {
    return { label: "High", badgeClass: "badge-danger", meterClass: "high" };
  }
  if (val >= 3) {
    return { label: "Moderate", badgeClass: "badge-warning", meterClass: "medium" };
  }
  return { label: "Low", badgeClass: "badge-safe", meterClass: "low" };
}

export function getAqiMeta(aqi) {
  const val = Number(aqi);
  if (!Number.isFinite(val)) {
    return { label: "Unavailable", badgeClass: "badge-neutral" };
  }
  if (val >= 201) return { label: "Very Unhealthy", badgeClass: "badge-danger" };
  if (val >= 151) return { label: "Unhealthy", badgeClass: "badge-danger" };
  if (val >= 101) return { label: "Sensitive Risk", badgeClass: "badge-warning" };
  if (val >= 51) return { label: "Moderate", badgeClass: "badge-warning" };
  return { label: "Good", badgeClass: "badge-safe" };
}

export function buildClimateAdvice(weather, airQuality) {
  const current = weather?.current || {};
  const uv = Number(current.uv_index ?? 0);
  const humidity = Number(current.relative_humidity_2m ?? 0);
  const temp = Number(current.temperature_2m ?? 0);
  const hasAir =
    airQuality?.current &&
    (airQuality.current.us_aqi != null || airQuality.current.pm2_5 != null);
  const aqi = Number(airQuality?.current?.us_aqi ?? NaN);
  const pm25 = Number(airQuality?.current?.pm2_5 ?? NaN);

  const tips = [];

  if (uv >= 6) {
    tips.push({
      category: "Sun Protection",
      level: "high",
      title: `High UV Alert (${uv.toFixed(1)})`,
      advice:
        "Apply broad-spectrum SPF 50+ generously before stepping out and reapply roughly every 2 hours outdoors. Pair with shade and keep strong exfoliating acids or retinoids strictly to PM.",
    });
  } else if (uv >= 3) {
    tips.push({
      category: "Sun Protection",
      level: "medium",
      title: `Moderate UV (${uv.toFixed(1)})`,
      advice:
        "Daily SPF 30–50 is recommended if you spend time near windows or outdoors. A morning antioxidant serum like vitamin C pairs well under sunscreen.",
    });
  } else {
    tips.push({
      category: "Sun Protection",
      level: "safe",
      title: `Low UV Right Now (${uv.toFixed(1)})`,
      advice:
        "UV intensity is low right now, though keeping a consistent morning SPF habit helps if daylight UV rises later.",
    });
  }

  if (humidity >= 70) {
    tips.push({
      category: "Hydration",
      level: "medium",
      title: `Humid Air (${Math.round(humidity)}%)`,
      advice:
        "Reach for lightweight gel-cream moisturizers and breathable non-comedogenic sunscreen so skin feels balanced instead of heavy.",
    });
  } else if (humidity <= 35) {
    tips.push({
      category: "Hydration",
      level: "high",
      title: `Dry Air (${Math.round(humidity)}%)`,
      advice:
        "Layer a humectant serum (hyaluronic acid or glycerin) onto slightly damp skin, then seal it with a ceramide moisturizer to limit moisture loss.",
    });
  } else {
    tips.push({
      category: "Hydration",
      level: "safe",
      title: `Balanced Humidity (${Math.round(humidity)}%)`,
      advice:
        "Moisture levels usually stay comfortable in this range. Stick to your regular gentle cleanser, moisturizer, and SPF balance.",
    });
  }

  if (hasAir) {
    if ((Number.isFinite(aqi) && aqi >= 101) || (Number.isFinite(pm25) && pm25 >= 35)) {
      tips.push({
        category: "Pollution Defense",
        level: "high",
        title: `Poor Air Quality (${Number.isFinite(aqi) ? `AQI ${Math.round(aqi)}` : `PM2.5 ${pm25.toFixed(1)}`})`,
        advice:
          "Fine dust particles can cling to sebum and sunscreen. Consider gentle evening double cleansing and barrier-supporting ingredients like niacinamide or ceramides.",
      });
    } else if (Number.isFinite(aqi) && aqi >= 51) {
      tips.push({
        category: "Pollution Defense",
        level: "medium",
        title: `Moderate Air Quality (AQI ${Math.round(aqi)})`,
        advice:
          "Cleanse thoroughly at night without harsh scrubbing, and apply a soothing moisturizer if your skin feels tight after commuting.",
      });
    } else if (Number.isFinite(aqi)) {
      tips.push({
        category: "Pollution Defense",
        level: "safe",
        title: `Clean Air (AQI ${Math.round(aqi)})`,
        advice:
          "Ambient dust load is currently low—your usual gentle PM cleanse is typically sufficient.",
      });
    }
  }

  if (temp >= 31) {
    tips.push({
      category: "Heat Care",
      level: "medium",
      title: `Warm Weather (${temp.toFixed(1)}°C)`,
      advice:
        "Heat and sweat can raise sensitivity. Rinse gently after heavy sweating, blot excess oil instead of rubbing, and keep water intake steady.",
    });
  } else if (temp <= 15) {
    tips.push({
      category: "Weather Shift",
      level: "medium",
      title: `Cooler Air (${temp.toFixed(1)}°C)`,
      advice:
        "Cool air often pairs with a drier skin barrier. Wash with lukewarm water instead of hot water and moisturize soon after patting dry.",
    });
  }

  return tips;
}

export async function getWikiSummary(topic) {
  const normalized = String(topic ?? "").trim().replace(/\s+/g, "_");
  if (!normalized) throw new Error("Please enter a skincare term to search.");
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(normalized)}`;
  const res = await fetchWithTimeout(url, {
    headers: { Accept: "application/json" },
  });
  if (res.status === 404) {
    throw new Error("No encyclopedia summary found for that term.");
  }
  if (!res.ok) {
    throw new Error("Encyclopedia service is currently unavailable.");
  }
  return res.json();
}

export async function searchBeautyProducts(query) {
  const clean = String(query ?? "").trim();
  if (!clean) return [];
  const url =
    `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(clean)}` +
    `&search_simple=1&action=process&json=1&page_size=12`;
  const res = await fetchWithTimeout(url, {}, 15000);
  if (!res.ok) {
    throw new Error("Open Beauty Facts search is currently unavailable.");
  }
  const data = await res.json();
  return Array.isArray(data.products) ? data.products : [];
}

export async function getProductByBarcode(barcode) {
  const clean = String(barcode ?? "").replace(/\s+/g, "");
  if (!clean) throw new Error("Please enter a valid barcode number.");
  const url = `https://world.openbeautyfacts.org/api/v0/product/${encodeURIComponent(clean)}.json`;
  const res = await fetchWithTimeout(url, {}, 15000);
  if (!res.ok) {
    throw new Error("Barcode lookup service is currently unavailable.");
  }
  const data = await res.json();
  if (data.status !== 1 || !data.product) {
    throw new Error("No product found for this barcode.");
  }
  return data.product;
}