import { apiRequest, ApiError } from "./api.js";
import { showMessage, setButtonLoading, formatDateTime } from "./ui.js";

const tableBody = document.getElementById("urls-table-body");
const refreshButton = document.getElementById("refresh-urls-button");
const message = document.getElementById("urls-message");
const urlSelector = document.getElementById("monitoring-url");
const addUrlButton = document.getElementById("add-url-button");
const addDialog = document.getElementById("add-url-dialog");
const addForm = document.getElementById("add-url-form");
const urlInput = document.getElementById("new-url");
const intervalInput = document.getElementById("new-interval");
const thresholdInput = document.getElementById("new-threshold");
const addMessage = document.getElementById("add-url-message");
const addSubmitButton = addForm.querySelector('button[type="submit"]');

// null means the list has not been loaded; an empty array is a valid result.
let monitoredUrls = null;
let activeRequest = null;
let activeAddRequest = null;

export function validateUrl(url) {
    if (url.length > 2048 || !/^https?:\/\//.test(url) || /[\s\\]/.test(url)) {
        return "Enter a valid HTTP or HTTPS URL with at most 2048 characters.";
    }

    try {
        if (!new URL(url).hostname) {
            return "Enter a valid URL with a hostname.";
        }
    } catch {
        return "Enter a valid HTTP or HTTPS URL.";
    }

    return "";
}

// Reuse these numeric checks when editing monitoring settings.
export function validateMonitoringSettings(interval, threshold) {
    if (!Number.isInteger(interval) || interval < 30 || interval > 300) {
        return "Check interval must be a whole number between 30 and 300 seconds.";
    }

    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100) {
        return "Failure threshold must be a whole number between 0 and 100.";
    }

    return "";
}

function renderOverview(urls) {
    const counts = { up: 0, down: 0, pending: 0 };

    for (const url of urls ?? []) {
        if (Object.hasOwn(counts, url.status)) {
            counts[url.status]++;
        }
    }

    document.getElementById("total-urls").textContent = urls === null ? "-" : urls.length;

    for (const status of Object.keys(counts)) {
        document.getElementById(`${status}-urls`).textContent = urls === null ? "-" : counts[status];
    }
}

function renderEmptyTable(text) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8;
    cell.className = "empty-cell";
    cell.textContent = text;
    row.append(cell);
    tableBody.replaceChildren(row);
}

function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value;
    row.append(cell);
    return cell;
}

function createStatusBadge(status) {
    const badge = document.createElement("span");
    const knownStatus = ["up", "down", "pending"].includes(status);
    badge.className = knownStatus ? `status-badge status-${status}` : "status-badge";

    if (knownStatus) {
        const dot = document.createElement("span");
        dot.className = `status-dot dot-${status}`;
        dot.setAttribute("aria-hidden", "true");
        badge.append(dot);
    }

    badge.append(knownStatus ? status[0].toUpperCase() + status.slice(1) : "Unknown");
    return badge;
}

// Build each row with text nodes so API values cannot be interpreted as HTML.
function createUrlRow(url) {
    const row = document.createElement("tr");
    addCell(row, url.url);
    addCell(row, "").append(createStatusBadge(url.status));
    addCell(row, `${url.interval_seconds}s`);
    addCell(row, url.failure_threshold);

    const checked = url.last_checked_at !== null;
    addCell(row, checked ? formatDateTime(url.last_checked_at) : "Not checked yet");
    addCell(row, url.last_status_code ?? (checked ? "No response" : "-"));
    addCell(row, url.consecutive_failures);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "button button-secondary";
    editButton.textContent = "Edit";
    editButton.dataset.urlId = String(url.id);
    editButton.disabled = true;
    addCell(row, "").append(editButton);

    return row;
}

// Preserve the selected URL when refreshing and distinguish duplicate URL strings.
function renderUrlSelector(urls) {
    const selectedId = urlSelector.value;
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a URL";

    const options = urls.map((url) => {
        const option = document.createElement("option");
        const duplicates = urls.filter((item) => item.url === url.url).length > 1;
        option.value = String(url.id);
        option.textContent = duplicates ? `${url.url} (ID: ${url.id})` : url.url;
        return option;
    });

    urlSelector.replaceChildren(placeholder, ...options);
    urlSelector.disabled = urls.length === 0;
    urlSelector.value = urls.some((url) => String(url.id) === selectedId) ? selectedId : "";

    if (urlSelector.value !== selectedId) {
        urlSelector.dispatchEvent(new Event("change"));
    }
}

function renderUrls(urls) {
    renderOverview(urls);
    renderUrlSelector(urls);

    if (urls.length === 0) {
        renderEmptyTable("No monitored URLs. Add a URL to get started.");
        return;
    }

    tableBody.replaceChildren(...urls.map(createUrlRow));
}

// Use the returned URL object and keep the list ordered by its unique ID.
function saveUrl(url) {
    monitoredUrls = [...(monitoredUrls ?? []).filter((item) => item.id !== url.id), url];
    monitoredUrls.sort((first, second) => first.id - second.id);
    renderUrls(monitoredUrls);
}

function setAddFormLoading(isLoading) {
    urlInput.disabled = isLoading;
    intervalInput.disabled = isLoading;
    thresholdInput.disabled = isLoading;
    setButtonLoading(addSubmitButton, isLoading, isLoading ? "Adding URL..." : "Add URL");
}

function openAddDialog() {
    if (monitoredUrls === null || activeRequest || activeAddRequest) {
        return;
    }

    addForm.reset();
    showMessage(addMessage, "");
    addDialog.showModal();
}

async function submitNewUrl(event) {
    event.preventDefault();

    if (activeAddRequest || activeRequest || monitoredUrls === null) {
        return;
    }

    const url = urlInput.value.trim();
    const interval = intervalInput.valueAsNumber;
    const threshold = thresholdInput.valueAsNumber;
    const validationError = validateUrl(url) || validateMonitoringSettings(interval, threshold);

    if (validationError) {
        showMessage(addMessage, validationError, "error");
        return;
    }

    if (monitoredUrls.length >= 20) {
        showMessage(addMessage, "At most 20 URLs per user are allowed.", "error");
        return;
    }

    const controller = new AbortController();
    activeAddRequest = controller;

    // Keep a refresh from replacing the successful creation result mid-request.
    setAddFormLoading(true);
    addUrlButton.disabled = true;
    refreshButton.disabled = true;
    showMessage(addMessage, "Registering URL...");

    try {
        const created = await apiRequest("/urls", {
            method: "POST",
            body: {
                url,
                interval_seconds: interval,
                failure_threshold: threshold,
            },
            signal: controller.signal,
        });

        if (activeAddRequest !== controller) {
            return;
        }

        if (!Number.isInteger(created.id) || created.id < 1 || typeof created.url !== "string") {
            throw new ApiError("The server returned an invalid URL.", 201, "invalid_response");
        }

        saveUrl(created);
        addForm.reset();
        showMessage(addMessage, "");

        if (addDialog.open) {
            addDialog.close();
        }

        showMessage(message, `URL added successfully: ${created.url}`, "success");
    } catch (error) {
        if (activeAddRequest !== controller) {
            return;
        }

        const errorMessage = error instanceof ApiError ? error.message : "Unable to add the URL.";
        showMessage(addDialog.open ? addMessage : message, errorMessage, "error");
    } finally {
        if (activeAddRequest === controller) {
            activeAddRequest = null;
            setAddFormLoading(false);
            addUrlButton.disabled = false;
            refreshButton.disabled = false;
        }
    }
}

export async function loadUrls() {
    if (activeAddRequest) {
        return;
    }

    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;

    setButtonLoading(refreshButton, true, "Refreshing...");
    addUrlButton.disabled = true;
    showMessage(message, "Loading monitored URLs...");

    if (monitoredUrls === null) {
        renderEmptyTable("Loading monitored URLs...");
    }

    try {
        const urls = await apiRequest("/urls", { signal: controller.signal });

        if (activeRequest !== controller) {
            return;
        }

        if (!Array.isArray(urls)) {
            throw new ApiError("The server returned an invalid URL list.", 200, "invalid_response");
        }

        monitoredUrls = urls;
        renderUrls(monitoredUrls);
        showMessage(message, "");
    } catch (error) {
        // Do not update the dashboard after logout or a newer request.
        if (activeRequest !== controller) {
            return;
        }

        showMessage(message, error instanceof ApiError ? error.message : "Unable to load monitored URLs.", "error");

        if (monitoredUrls === null) {
            renderEmptyTable("Unable to load monitored URLs.");
        }
    } finally {
        if (activeRequest === controller) {
            activeRequest = null;
            setButtonLoading(refreshButton, false, "Refresh");
            addUrlButton.disabled = monitoredUrls === null;
        }
    }
}

export function resetUrls() {
    activeRequest?.abort();
    activeAddRequest?.abort();
    activeRequest = null;
    activeAddRequest = null;
    monitoredUrls = null;

    renderOverview(null);
    renderUrlSelector([]);
    renderEmptyTable("No URLs loaded.");
    showMessage(message, "");
    refreshButton.disabled = true;
    refreshButton.textContent = "Refresh";
    addUrlButton.disabled = true;
    addForm.reset();
    setAddFormLoading(false);
    showMessage(addMessage, "");
}

export function initUrls() {
    refreshButton.addEventListener("click", loadUrls);
    addUrlButton.addEventListener("click", openAddDialog);
    addForm.addEventListener("submit", submitNewUrl);

    addForm.addEventListener("input", () => {
        if (!activeAddRequest) {
            showMessage(addMessage, "");
        }
    });
}
