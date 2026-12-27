import { initAuthentication } from "./auth.js";
import { initUrls, loadUrls, resetUrls } from "./urls.js";

const authView = document.getElementById("auth-view");
const dashboardView = document.getElementById("dashboard-view");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authTabs = document.querySelectorAll("[data-auth-mode]");

// Update the visible form and its selected tab together.
function setAuthMode(mode) {
    const registering = mode === "register";
    loginForm.hidden = registering;
    registerForm.hidden = !registering;

    authTabs.forEach((tab) => {
        tab.setAttribute("aria-pressed", String(tab.dataset.authMode === mode));
    });
}

// Keep view changes separate from authentication and session management.
function showAuth(mode = "login") {
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    resetUrls();
    dashboardView.hidden = true;
    authView.hidden = false;
    setAuthMode(mode);
}

function showDashboard() {
    authView.hidden = true;
    dashboardView.hidden = false;
    loadUrls();
}

authTabs.forEach((tab) => {
    tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
});

document.getElementById("add-url-button").addEventListener("click", () => {
    document.getElementById("add-url-dialog").showModal();
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
});

// Forms use JavaScript requests instead of navigating to another page.
document.addEventListener("submit", (event) => event.preventDefault());

initUrls();

initAuthentication({
    onAuthenticated: showDashboard,
    onSignedOut: showAuth,
});
