import { initRegistration } from "./auth.js";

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

// Authentication will call these functions after login and logout.
export function showAuth(mode = "login") {
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    dashboardView.hidden = true;
    authView.hidden = false;
    setAuthMode(mode);
}

export function showDashboard() {
    authView.hidden = true;
    dashboardView.hidden = false;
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

initRegistration();
