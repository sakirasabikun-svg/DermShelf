import { authApi, clearAuth, getToken, setAuth } from "./api.js";

const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authForm = document.getElementById("auth-form");
const nameGroup = document.getElementById("name-group");
const nameInput = document.getElementById("auth-name");
const emailInput = document.getElementById("auth-email");
const passwordInput = document.getElementById("auth-password");
const errorEl = document.getElementById("auth-error");
const noticeEl = document.getElementById("auth-notice");
const submitBtn = document.getElementById("auth-submit");

let currentMode = "login";
let isSubmitting = false;

function showError(message) {
  if (!errorEl) return;
  errorEl.textContent = String(message || "Something went wrong. Please try again.");
  errorEl.classList.remove("hidden");
  noticeEl?.classList.add("hidden");
}

function showNotice(message) {
  if (!noticeEl) return;
  noticeEl.textContent = String(message || "");
  noticeEl.classList.remove("hidden");
  errorEl?.classList.add("hidden");
}

function clearMessages() {
  if (errorEl) {
    errorEl.textContent = "";
    errorEl.classList.add("hidden");
  }
  if (noticeEl) {
    noticeEl.textContent = "";
    noticeEl.classList.add("hidden");
  }
}

function setMode(mode, { keepNotice = false } = {}) {
  currentMode = mode === "register" ? "register" : "login";
  const isRegister = currentMode === "register";

  if (!keepNotice) {
    clearMessages();
  } else {
    errorEl?.classList.add("hidden");
  }

  tabLogin?.classList.toggle("active", !isRegister);
  tabRegister?.classList.toggle("active", isRegister);
  tabLogin?.setAttribute("aria-selected", String(!isRegister));
  tabRegister?.setAttribute("aria-selected", String(isRegister));

  if (nameGroup) {
    nameGroup.classList.toggle("hidden", !isRegister);
  }
  if (nameInput) {
    nameInput.required = isRegister;
  }
  if (passwordInput) {
    passwordInput.autocomplete = isRegister ? "new-password" : "current-password";
    passwordInput.placeholder = isRegister
      ? "Create a password (min. 6 characters)"
      : "Enter your password";
  }
  if (authTitle) {
    authTitle.textContent = isRegister ? "Create your account" : "Welcome back";
  }
  if (authSubtitle) {
    authSubtitle.textContent = isRegister
      ? "Build your personal apothecary shelf and track ingredient safety."
      : "Sign in to manage your skincare shelf, routines, and alerts.";
  }
  if (submitBtn) {
    submitBtn.textContent = isRegister ? "Create Account" : "Login";
  }
}

function setLoading(loading) {
  isSubmitting = loading;
  if (submitBtn) {
    submitBtn.disabled = loading;
    if (loading) {
      submitBtn.textContent =
        currentMode === "register" ? "Creating account..." : "Signing in...";
    } else {
      submitBtn.textContent =
        currentMode === "register" ? "Create Account" : "Login";
    }
  }
  if (tabLogin) tabLogin.disabled = loading;
  if (tabRegister) tabRegister.disabled = loading;
}

async function checkExistingSession() {
  if (!getToken()) return;
  try {
    await authApi.me();
    window.location.replace("dashboard.html");
  } catch (err) {
    if (err?.status === 401) {
      clearAuth();
    }
  }
}

tabLogin?.addEventListener("click", () => {
  if (isSubmitting) return;
  setMode("login");
});

tabRegister?.addEventListener("click", () => {
  if (isSubmitting) return;
  setMode("register");
});

authForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSubmitting) return;

  clearMessages();

  const name = nameInput?.value.trim() || "";
  const email = emailInput?.value.trim() || "";
  const password = passwordInput?.value || "";

  if (currentMode === "register" && !name) {
    showError("Please enter your full name.");
    nameInput?.focus();
    return;
  }

  if (!email) {
    showError("Please enter your email address.");
    emailInput?.focus();
    return;
  }

  if (!password) {
    showError("Please enter your password.");
    passwordInput?.focus();
    return;
  }

  if (currentMode === "register" && password.length < 6) {
    showError("Password should be at least 6 characters long.");
    passwordInput?.focus();
    return;
  }

  setLoading(true);

  try {
    const data =
      currentMode === "register"
        ? await authApi.register(name, email, password)
        : await authApi.login(email, password);

    const token = data?.token || data?.accessToken || data?.data?.token || "";
    const user = data?.user || data?.data?.user || null;

    if (token) {
      setAuth(token, user);
      window.location.href = "dashboard.html";
      return;
    }

    if (currentMode === "register") {
      setMode("login", { keepNotice: true });
      if (passwordInput) passwordInput.value = "";
      showNotice("Account created. Please log in with your email and password.");
      return;
    }

    throw new Error("Login succeeded, but no session token was returned by the server.");
  } catch (err) {
    showError(err?.message || "Authentication failed. Please try again.");
  } finally {
    setLoading(false);
  }
});

const params = new URLSearchParams(window.location.search);
const requestedMode =
  params.get("mode")?.toLowerCase() === "register" ||
  window.location.hash === "#register"
    ? "register"
    : "login";

setMode(requestedMode);
checkExistingSession();