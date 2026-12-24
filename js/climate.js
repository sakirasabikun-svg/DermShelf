import {
  DEFAULT_CITY,
  buildClimateAdvice,
  escapeHtml,
  getAqiMeta,
  getSavedCity,
  getSkinClimate,
  getUvMeta,
  searchCity,
  setSavedCity,
} from "./api.js";
import { initAppLayout, showToast } from "./layout.js";

const QUICK_CITIES = [
  {
    name: "Dhaka",
    admin1: "Dhaka Division",
    country: "Bangladesh",
    latitude: 23.8103,
    longitude: 90.4125,
  },
  {
    name: "Chattogram",
    admin1: "Chittagong Division",
    country: "Bangladesh",
    latitude: 22.3569,
    longitude: 91.7832,
  },
  {
    name: "Sylhet",
    admin1: "Sylhet Division",
    country: "Bangladesh",
    latitude: 24.8949,
    longitude: 91.8687,
  },
  {
    name: "London",
    admin1: "England",
    country: "United Kingdom",
    latitude: 51.5074,
    longitude: -0.1278,
  },
  {
    name: "Tokyo",
    admin1: "Tokyo",
    country: "Japan",
    latitude: 35.6762,
    longitude: 139.6503,
  },
  {
    name: "New York",
    admin1: "New York",
    country: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
];

let activeCity = DEFAULT_CITY;
let foundCities = [];
let loadSeq = 0;
let searchSeq = 0;

let formEl = null;
let cityInputEl = null;
let searchBtnEl = null;
let locateBtnEl = null;
let quickCitiesEl = null;
let cityResultsEl = null;
let heroSlotEl = null;
let forecastGridEl = null;
let adviceGridEl = null;
let airDetailsEl = null;
let updatedAtEl = null;

function formatNumber(value, decimals = 0, fallback = "—") {
  const num = Number(value);
  if (value === null || value === undefined || !Number.isFinite(num)) {
    return fallback;
  }
  return num.toFixed(decimals);
}

function buildLocationSubtitle(city) {
  return [city?.admin1, city?.country].filter(Boolean).join(", ");
}

function isSameCity(a, b) {
  if (!a || !b) return false;
  return (
    Math.abs(Number(a.latitude) - Number(b.latitude)) < 0.05 &&
    Math.abs(Number(a.longitude) - Number(b.longitude)) < 0.05
  );
}

function formatForecastDayLabel(dateStr, index) {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(dateStr || "Day");
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  });
}

function formatForecastSubDate(dateStr) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function getDailyUvNote(uvMax) {
  const val = Number(uvMax ?? 0);
  if (val >= 8) {
    return "Very strong peak UV — SPF 50+, shade, and midday reapplication.";
  }
  if (val >= 6) {
    return "High peak UV — reapply broad-spectrum SPF 50+ outdoors.";
  }
  if (val >= 3) {
    return "Moderate peak UV — daily SPF 30–50 recommended.";
  }
  return "Low peak UV — light daily SPF keeps your habit steady.";
}

function renderQuickCities() {
  if (!quickCitiesEl) return;
  quickCitiesEl.innerHTML = QUICK_CITIES.map((city, index) => {
    const active = isSameCity(city, activeCity);
    return `
      <button
        type="button"
        class="filter-pill ${active ? "active" : ""}"
        data-quick-index="${index}"
        aria-pressed="${String(active)}"
      >${escapeHtml(city.name)}</button>
    `;
  }).join("");
}

function hideCityResults() {
  foundCities = [];
  if (!cityResultsEl) return;
  cityResultsEl.innerHTML = "";
  cityResultsEl.classList.add("hidden");
}

function renderCityResults(results, query) {
  if (!cityResultsEl) return;
  foundCities = results;
  cityResultsEl.classList.remove("hidden");

  if (results.length === 0) {
    cityResultsEl.innerHTML = `
      <div class="alert-item">
        <p class="alert-desc">No cities matched "${escapeHtml(query)}". Try another spelling or use GPS location.</p>
      </div>
    `;
    return;
  }

  cityResultsEl.innerHTML = results
    .map((city, index) => {
      const subtitle = [city.admin1, city.country].filter(Boolean).join(", ");
      return `
        <button
          type="button"
          class="city-result-btn"
          data-city-index="${index}"
        >
          <strong>${escapeHtml(city.name)}</strong>
          <span>${escapeHtml(subtitle || `${Number(city.latitude).toFixed(2)}, ${Number(city.longitude).toFixed(2)}`)}</span>
        </button>
      `;
    })
    .join("");
}

function renderLoading() {
  if (heroSlotEl) {
    heroSlotEl.innerHTML = `
      <div class="climate-hero">
        <div class="climate-hero-top">
          <div class="climate-location">
            <span class="climate-eyebrow">Syncing live data...</span>
            <h2>${escapeHtml(activeCity.name)}</h2>
            <p>${escapeHtml(buildLocationSubtitle(activeCity) || "Checking weather & air quality")}</p>
          </div>
          <div class="climate-hero-temp">
            <strong>--°C</strong>
            <span>Fetching forecast</span>
          </div>
        </div>
        <div class="climate-hero-metrics">
          <div class="climate-metric-box"><span>UV Index</span><strong>—</strong></div>
          <div class="climate-metric-box"><span>Humidity</span><strong>—</strong></div>
          <div class="climate-metric-box"><span>US AQI</span><strong>—</strong></div>
          <div class="climate-metric-box"><span>Wind</span><strong>—</strong></div>
        </div>
      </div>
    `;
  }

  const cardSkeleton = Array.from({ length: 3 })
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

  if (forecastGridEl) forecastGridEl.innerHTML = cardSkeleton;

  if (adviceGridEl) {
    adviceGridEl.innerHTML = Array.from({ length: 2 })
      .map(
        () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton-block skeleton-line short"></div>
          <div class="skeleton-block skeleton-line"></div>
        </div>
      `
      )
      .join("");
  }

  if (airDetailsEl) {
    airDetailsEl.innerHTML = `
      <div class="skeleton-block skeleton-line medium"></div>
      <div class="skeleton-block skeleton-line" style="margin-top:0.65rem;"></div>
    `;
  }
}

function renderHero(city, weather, airQuality) {
  if (!heroSlotEl) return;

  const current = weather?.current || {};
  const tempText = formatNumber(current.temperature_2m, 1, "—");
  const feelsText = formatNumber(current.apparent_temperature, 1, "—");
  const humidityText = formatNumber(current.relative_humidity_2m, 0, "—");
  const uvVal = Number(current.uv_index ?? 0);
  const uvMeta = getUvMeta(uvVal);
  const windText = formatNumber(current.wind_speed_10m, 1, "—");

  const rawAqi = airQuality?.current?.us_aqi;
  const hasAqi = rawAqi !== null && rawAqi !== undefined && Number.isFinite(Number(rawAqi));
  const aqiMeta = hasAqi ? getAqiMeta(Number(rawAqi)) : null;

  const subtitle = buildLocationSubtitle(city);
  const timezone = weather?.timezone ? ` · ${weather.timezone}` : "";

  heroSlotEl.innerHTML = `
    <div class="climate-hero">
      <div class="climate-hero-top">
        <div class="climate-location">
          <span class="climate-eyebrow">Live Skin Climate · Open-Meteo</span>
          <h2>${escapeHtml(city.name)}</h2>
          <p>${escapeHtml(subtitle)}${escapeHtml(timezone)}</p>
        </div>
        <div class="climate-hero-temp">
          <strong>${escapeHtml(tempText)}°C</strong>
          <span>Feels like ${escapeHtml(feelsText)}°C</span>
        </div>
      </div>

      <div class="climate-hero-metrics">
        <div class="climate-metric-box">
          <span>UV Index</span>
          <strong>${escapeHtml(formatNumber(uvVal, 1, "0.0"))} · ${escapeHtml(uvMeta.label)}</strong>
        </div>
        <div class="climate-metric-box">
          <span>Humidity</span>
          <strong>${escapeHtml(humidityText)}%</strong>
        </div>
        <div class="climate-metric-box">
          <span>US AQI</span>
          <strong>${hasAqi ? `${Math.round(Number(rawAqi))} · ${escapeHtml(aqiMeta.label)}` : "Unavailable"}</strong>
        </div>
        <div class="climate-metric-box">
          <span>Wind Speed</span>
          <strong>${escapeHtml(windText)} km/h</strong>
        </div>
      </div>
    </div>
  `;
}

function renderForecast(weather) {
  if (!forecastGridEl) return;

  const daily = weather?.daily || {};
  const dates = Array.isArray(daily.time) ? daily.time.slice(0, 3) : [];
  const uvMaxList = Array.isArray(daily.uv_index_max) ? daily.uv_index_max : [];
  const tempMaxList = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const tempMinList = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];

  if (dates.length === 0) {
    forecastGridEl.innerHTML = `
      <div class="empty-state">
        <h3>Forecast unavailable</h3>
        <p>Daily UV outlook data was not returned for this location.</p>
      </div>
    `;
    return;
  }

  forecastGridEl.innerHTML = dates
    .map((dateStr, index) => {
      const uvMax = Number(uvMaxList[index] ?? 0);
      const uvMeta = getUvMeta(uvMax);
      const widthPercent = Math.min(100, Math.max(6, (uvMax / 11) * 100));
      const dayName = formatForecastDayLabel(dateStr, index);
      const subDate = formatForecastSubDate(dateStr);
      const minText = formatNumber(tempMinList[index], 0, "—");
      const maxText = formatNumber(tempMaxList[index], 0, "—");

      return `
        <article class="forecast-day-card">
          <div class="forecast-day-head">
            <div>
              <div class="forecast-day-name">${escapeHtml(dayName)}</div>
              <span class="form-hint">${escapeHtml(subDate)}</span>
            </div>
            <span class="badge ${uvMeta.badgeClass} tabular">UV ${escapeHtml(formatNumber(uvMax, 1, "0.0"))} · ${escapeHtml(uvMeta.label)}</span>
          </div>

          <div class="meter-track" aria-label="Peak UV meter">
            <div class="meter-fill ${uvMeta.meterClass}" style="width:${widthPercent.toFixed(0)}%;"></div>
          </div>

          <div class="forecast-day-head">
            <span class="forecast-day-range">Temp: <strong>${escapeHtml(minText)}° – ${escapeHtml(maxText)}°C</strong></span>
          </div>

          <p class="form-hint">${escapeHtml(getDailyUvNote(uvMax))}</p>
        </article>
      `;
    })
    .join("");
}

function renderAdvice(weather, airQuality) {
  if (!adviceGridEl) return;

  const tips = buildClimateAdvice(weather, airQuality);
  if (tips.length === 0) {
    adviceGridEl.innerHTML = `
      <div class="alert-item safe">
        <span class="alert-title">Balanced conditions</span>
        <p class="alert-desc">Follow your normal gentle cleansing, moisturizing, and sunscreen routine.</p>
      </div>
    `;
    return;
  }

  adviceGridEl.innerHTML = tips
    .map((tip) => {
      const level = ["high", "medium", "safe"].includes(tip.level)
        ? tip.level
        : "safe";
      const badgeClass =
        level === "high"
          ? "badge-danger"
          : level === "medium"
            ? "badge-warning"
            : "badge-safe";

      return `
        <article class="advice-card ${level}">
          <div class="advice-card-head">
            <h3>${escapeHtml(tip.title)}</h3>
            <span class="badge ${badgeClass}">${escapeHtml(tip.category)}</span>
          </div>
          <p>${escapeHtml(tip.advice)}</p>
        </article>
      `;
    })
    .join("");
}

function renderAirDetails(weather, airQuality) {
  if (!airDetailsEl) return;

  const currentAir = airQuality?.current;
  const currentWeather = weather?.current || {};

  if (!currentAir) {
    airDetailsEl.innerHTML = `
      <div class="alert-item">
        <div class="alert-top">
          <span class="alert-title">Air quality details unavailable</span>
          <span class="badge badge-neutral">Partial feed</span>
        </div>
        <p class="alert-desc">
          Weather and UV readings loaded successfully, though the air-quality sensor feed did not respond for this request.
        </p>
      </div>
    `;
    return;
  }

  const aqi = currentAir.us_aqi;
  const pm25 = currentAir.pm2_5;
  const pm10 = currentAir.pm10;
  const hasAqi = aqi !== null && aqi !== undefined && Number.isFinite(Number(aqi));
  const aqiMeta = hasAqi ? getAqiMeta(Number(aqi)) : { label: "Unavailable", badgeClass: "badge-neutral" };

  const skinExposureNote =
    Number(pm25) >= 35
      ? "Elevated fine dust may leave residue on sunscreen and skin oil; gentle PM double cleansing can help."
      : Number(pm25) >= 15
        ? "Moderate airborne particles — stick with a thorough yet non-stripping evening cleanse."
        : "Particulate levels are relatively low right now; your usual gentle wash is typically enough.";

  airDetailsEl.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">US AQI</span>
          <span class="badge ${aqiMeta.badgeClass}">${escapeHtml(aqiMeta.label)}</span>
        </div>
        <strong class="stat-value">${hasAqi ? Math.round(Number(aqi)) : "—"}</strong>
        <span class="stat-hint">Composite air score</span>
      </div>
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">PM2.5</span>
          <span class="badge badge-neutral">µg/m³</span>
        </div>
        <strong class="stat-value">${escapeHtml(formatNumber(pm25, 1, "—"))}</strong>
        <span class="stat-hint">Fine inhalable dust</span>
      </div>
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">PM10</span>
          <span class="badge badge-neutral">µg/m³</span>
        </div>
        <strong class="stat-value">${escapeHtml(formatNumber(pm10, 1, "—"))}</strong>
        <span class="stat-hint">Coarser dust &amp; pollen</span>
      </div>
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Wind</span>
          <span class="badge badge-teal">km/h</span>
        </div>
        <strong class="stat-value">${escapeHtml(formatNumber(currentWeather.wind_speed_10m, 1, "—"))}</strong>
        <span class="stat-hint">Feels like ${escapeHtml(formatNumber(currentWeather.apparent_temperature, 1, "—"))}°C</span>
      </div>
    </div>
    <div class="notice-strip" style="margin-top:1rem;">
      <div>
        <strong>Evening Cleanse Note:</strong> ${escapeHtml(skinExposureNote)}
      </div>
    </div>
  `;
}

function renderLoadError(message) {
  if (heroSlotEl) {
    heroSlotEl.innerHTML = `
      <div class="empty-state">
        <h3>Could not load live climate data</h3>
        <p>${escapeHtml(message)}</p>
        <button type="button" id="btn-retry-climate" class="btn btn-primary btn-sm">Retry</button>
      </div>
    `;
    document
      .getElementById("btn-retry-climate")
      ?.addEventListener("click", () => loadClimate(activeCity));
  }
  if (forecastGridEl) forecastGridEl.innerHTML = "";
  if (adviceGridEl) adviceGridEl.innerHTML = "";
  if (airDetailsEl) airDetailsEl.innerHTML = "";
}

async function loadClimate(city = activeCity, { notify = false } = {}) {
  const seq = ++loadSeq;
  activeCity = city;
  setSavedCity(city);
  renderQuickCities();
  renderLoading();

  const refreshBtn = document.getElementById("btn-refresh-climate");
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
  }

  try {
    const { weather, airQuality } = await getSkinClimate(
      city.latitude,
      city.longitude
    );
    if (seq !== loadSeq) return;

    renderHero(city, weather, airQuality);
    renderForecast(weather);
    renderAdvice(weather, airQuality);
    renderAirDetails(weather, airQuality);

    if (updatedAtEl) {
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      updatedAtEl.textContent = `Last updated at ${nowLabel} · Saved city: ${city.name}`;
    }

    if (notify) {
      showToast(`Climate updated for ${city.name}.`, "success");
    }
  } catch (err) {
    if (seq !== loadSeq) return;
    renderLoadError(
      err?.message || "Weather service is temporarily unavailable."
    );
    if (notify) {
      showToast(err?.message || "Could not refresh weather data.", "error");
    }
  } finally {
    if (seq === loadSeq && refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }
}

async function handleCitySearch(event) {
  event.preventDefault();
  const query = String(cityInputEl?.value || "").trim();
  if (!query) {
    showToast("Please type a city name to search.", "error");
    cityInputEl?.focus();
    return;
  }

  const seq = ++searchSeq;
  if (searchBtnEl) {
    searchBtnEl.disabled = true;
    searchBtnEl.textContent = "Searching...";
  }

  try {
    const results = await searchCity(query);
    if (seq !== searchSeq) return;
    renderCityResults(results, query);
  } catch (err) {
    if (seq !== searchSeq) return;
    hideCityResults();
    showToast(err?.message || "City search failed. Try again.", "error");
  } finally {
    if (seq === searchSeq && searchBtnEl) {
      searchBtnEl.disabled = false;
      searchBtnEl.textContent = "Search City";
    }
  }
}

function handleUseMyLocation() {
  if (!navigator.geolocation) {
    showToast("Geolocation is not supported in this browser.", "error");
    return;
  }

  if (locateBtnEl) {
    locateBtnEl.disabled = true;
    locateBtnEl.textContent = "Locating...";
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (locateBtnEl) {
        locateBtnEl.disabled = false;
        locateBtnEl.textContent = "Use GPS";
      }
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;
      hideCityResults();
      loadClimate(
        {
          name: "Current Location",
          admin1: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
          country: "GPS",
          latitude: lat,
          longitude: lon,
        },
        { notify: true }
      );
    },
    (error) => {
      if (locateBtnEl) {
        locateBtnEl.disabled = false;
        locateBtnEl.textContent = "Use GPS";
      }
      let message = "Could not detect your location.";
      if (error.code === 1) {
        message = "Location permission was denied. Search a city manually instead.";
      } else if (error.code === 2) {
        message = "Location information is unavailable right now.";
      } else if (error.code === 3) {
        message = "Location request timed out. Please try again.";
      }
      showToast(message, "error");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
}

async function init() {
  const user = await initAppLayout({
    activePage: "climate",
    title: "Skin Forecast",
    subtitle: "Live UV index, humidity, AQI, and weather-matched skincare advice",
    topbarActions: `
      <button type="button" id="btn-refresh-climate" class="btn btn-secondary btn-sm">Refresh</button>
      <a href="tips.html" class="btn btn-primary btn-sm">Daily Tips</a>
    `,
  });

  if (!user) return;

  activeCity = getSavedCity();

  formEl = document.getElementById("climate-form");
  cityInputEl = document.getElementById("climate-city-input");
  searchBtnEl = document.getElementById("climate-search-btn");
  locateBtnEl = document.getElementById("btn-use-location");
  quickCitiesEl = document.getElementById("climate-quick-cities");
  cityResultsEl = document.getElementById("climate-city-results");
  heroSlotEl = document.getElementById("climate-hero-slot");
  forecastGridEl = document.getElementById("climate-forecast-grid");
  adviceGridEl = document.getElementById("climate-advice-grid");
  airDetailsEl = document.getElementById("climate-air-details");
  updatedAtEl = document.getElementById("climate-updated-at");

  renderQuickCities();

  formEl?.addEventListener("submit", handleCitySearch);
  locateBtnEl?.addEventListener("click", handleUseMyLocation);

  document
    .getElementById("btn-refresh-climate")
    ?.addEventListener("click", () => loadClimate(activeCity, { notify: true }));

  quickCitiesEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-quick-index]");
    if (!btn) return;
    const city = QUICK_CITIES[Number(btn.dataset.quickIndex)];
    if (!city) return;
    hideCityResults();
    loadClimate(city, { notify: true });
  });

  cityResultsEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-city-index]");
    if (!btn) return;
    const picked = foundCities[Number(btn.dataset.cityIndex)];
    if (!picked) return;
    const city = {
      name: picked.name,
      admin1: picked.admin1 || "",
      country: picked.country || "",
      latitude: Number(picked.latitude),
      longitude: Number(picked.longitude),
    };
    if (cityInputEl) cityInputEl.value = "";
    hideCityResults();
    loadClimate(city, { notify: true });
  });

  await loadClimate(activeCity);
}

init();