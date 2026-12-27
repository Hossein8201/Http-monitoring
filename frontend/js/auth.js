import { apiRequest, ApiError, SESSION_EXPIRED_EVENT } from "./api.js";
import { TOKEN_STORAGE_KEY } from "./config.js";
import { showMessage, setButtonLoading } from "./ui.js";

// Match the credential constraints defined in the OpenAPI contract.
export function validateCredentials(username, password) {
    if (username.length < 3 || username.length > 32 || /[^A-Za-z0-9_]/.test(username)) {
        return "Username must contain 3–32 letters, numbers, or underscores.";
    }

    if (password.length < 8 || password.length > 64) {
        return "Password must contain 8–64 characters.";
    }

    return "";
}

export function initRegistration() {
    const form = document.getElementById("register-form");
    const usernameInput = document.getElementById("register-username");
    const passwordInput = document.getElementById("register-password");
    const message = document.getElementById("register-message");
    const submitButton = form.querySelector('button[type="submit"]');

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (submitButton.disabled) {
            return;
        }

        const username = usernameInput.value;
        const password = passwordInput.value;
        const validationError = validateCredentials(username, password);

        if (validationError) {
            showMessage(message, validationError, "error");
            return;
        }

        // Prevent repeated submissions while the request is in progress.
        usernameInput.disabled = true;
        passwordInput.disabled = true;
        setButtonLoading(submitButton, true, "Creating account...");
        showMessage(message, "Sending registration request...");

        try {
            const user = await apiRequest("/users", {
                method: "POST",
                body: { username, password },
                authenticated: false,
            });

            showMessage(
                message,
                `Registration successful. Username: ${user.username} (ID: ${user.id}). You can now sign in.`,
                "success",
            );

            form.reset();
        } catch (error) {
            const errorMessage = error instanceof ApiError
                ? error.message
                : "Registration failed. Please try again.";

            showMessage(message, errorMessage, "error");
        } finally {
            usernameInput.disabled = false;
            passwordInput.disabled = false;
            setButtonLoading(submitButton, false, "Create account");
        }
    });

    // Hide an old result when the user starts editing the form again.
    form.addEventListener("input", () => {
        if (!submitButton.disabled) {
            showMessage(message, "");
        }
    });
}

function initLogin(onAuthenticated) {
    const form = document.getElementById("login-form");
    const usernameInput = document.getElementById("login-username");
    const passwordInput = document.getElementById("login-password");
    const message = document.getElementById("login-message");
    const sessionMessage = document.getElementById("auth-message");
    const submitButton = form.querySelector('button[type="submit"]');

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (submitButton.disabled) {
            return;
        }

        showMessage(sessionMessage, "");

        const username = usernameInput.value;
        const password = passwordInput.value;
        const validationError = validateCredentials(username, password);

        if (validationError) {
            showMessage(message, validationError, "error");
            return;
        }

        usernameInput.disabled = true;
        passwordInput.disabled = true;
        setButtonLoading(submitButton, true, "Signing in...");
        showMessage(message, "Sending login request...");

        try {
            const result = await apiRequest("/login", {
                method: "POST",
                body: { username, password },
                authenticated: false,
            });

            // Treat the access token as an opaque value, not as a decoded JWT.
            if (typeof result.access_token !== "string" || !result.access_token.trim()) {
                throw new ApiError("The server did not return a valid access token.", 200, "invalid_response");
            }

            sessionStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
            form.reset();
            showMessage(message, "");
            onAuthenticated();
        } catch (error) {
            const errorMessage = error instanceof ApiError
                ? error.message
                : "Login failed. Please try again.";

            showMessage(message, errorMessage, "error");
        } finally {
            usernameInput.disabled = false;
            passwordInput.disabled = false;
            setButtonLoading(submitButton, false, "Sign in");
        }
    });

    form.addEventListener("input", () => {
        if (!submitButton.disabled) {
            showMessage(message, "");
            showMessage(sessionMessage, "");
        }
    });
}

// Set up authentication once and restore an existing browser-tab session.
export function initAuthentication({ onAuthenticated, onSignedOut }) {
    const sessionMessage = document.getElementById("auth-message");
    const loginMessage = document.getElementById("login-message");
    const logoutButton = document.getElementById("logout-button");

    initRegistration();
    initLogin(onAuthenticated);

    function endSession(message, type = "info") {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        showMessage(loginMessage, "");
        onSignedOut();
        showMessage(sessionMessage, message, type);
    }

    logoutButton.addEventListener("click", () => {
        endSession("You have been signed out.");
    });

    window.addEventListener(SESSION_EXPIRED_EVENT, () => {
        endSession("Your session has expired. Please sign in again.", "error");
    });

    // The backend verifies the token on the next protected request.
    if (sessionStorage.getItem(TOKEN_STORAGE_KEY)) {
        onAuthenticated();
    } else {
        onSignedOut();
    }
}
