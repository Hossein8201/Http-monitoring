import { API_BASE_URL, TOKEN_STORAGE_KEY } from "./config.js";

export const SESSION_EXPIRED_EVENT = "session:expired";

// Keep the HTTP status and API error code available to the caller.
export class ApiError extends Error {
    constructor(message, status = 0, code = "unknown_error") {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

function expireSession() {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

// Send an API request and return the parsed JSON response.
export async function apiRequest(path, options = {}) {
    const {
        method = "GET",
        body,
        authenticated = true,
        signal,
    } = options;

    const headers = { Accept: "application/json" };

    // Protected endpoints require the token received during login.
    if (authenticated) {
        const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);

        if (!token) {
            expireSession();
            throw new ApiError("Please log in to continue.", 401, "unauthorized");
        }

        headers.Authorization = `Bearer ${token}`;
    }

    const requestOptions = { method, headers };

    if (signal) {
        requestOptions.signal = signal;
    }

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        requestOptions.body = JSON.stringify(body);
    }

    let response;

    // Fetch rejects on network errors, but not on HTTP error responses.
    try {
        response = await fetch(`${API_BASE_URL}${path}`, requestOptions);
    } catch (error) {
        // A cancelled request is not a network failure.
        if (signal?.aborted) {
            throw error;
        }

        throw new ApiError("Unable to connect to the server.", 0, "network_error");
    }

    // A failed login must not trigger the protected-session handler.
    if (response.status === 401 && authenticated && !signal?.aborted) {
        expireSession();
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new ApiError(
            data?.message || `Request failed (HTTP ${response.status}).`,
            response.status,
            data?.code || "http_error",
        );
    }

    if (data === null) {
        throw new ApiError(
            "The server returned an invalid JSON response.",
            response.status,
            "invalid_response",
        );
    }

    return data;
}
