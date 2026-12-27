import { apiRequest, ApiError } from "./api.js";
import { showMessage, setButtonLoading, formatDateTime } from "./ui.js";

const tableBody = document.getElementById("urls-table-body");
const refreshButton = document.getElementById("refresh-urls-button");
const message = document.getElementById("urls-message");
const urlSelector = document.getElementById("monitoring-url");

// null means the list has not been loaded; an empty array is a valid result.
let monitoredUrls = null;
let activeRequest = null;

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

export async function loadUrls() {
    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;

    setButtonLoading(refreshButton, true, "Refreshing...");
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
        }
    }
}

export function resetUrls() {
    activeRequest?.abort();
    activeRequest = null;
    monitoredUrls = null;

    renderOverview(null);
    renderUrlSelector([]);
    renderEmptyTable("No URLs loaded.");
    showMessage(message, "");
    refreshButton.disabled = true;
    refreshButton.textContent = "Refresh";
}

export function initUrls() {
    refreshButton.addEventListener("click", loadUrls);
}
