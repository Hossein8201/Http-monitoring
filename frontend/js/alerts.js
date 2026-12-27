import { apiRequest, ApiError } from "./api.js";
import { showMessage, setButtonLoading, formatDateTime } from "./ui.js";

const urlSelector = document.getElementById("monitoring-url");
const tableBody = document.getElementById("alerts-table-body");
const refreshButton = document.getElementById("refresh-alerts-button");
const message = document.getElementById("alerts-message");

let activeRequest = null;

function getSelectedUrlId() {
    const id = Number(urlSelector.value);
    return !urlSelector.disabled && Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidAlert(alert) {
    return alert !== null && typeof alert === "object"
        && Number.isSafeInteger(alert.id) && alert.id > 0
        && Number.isSafeInteger(alert.url_id) && alert.url_id > 0
        && Number.isSafeInteger(alert.failure_count) && alert.failure_count >= 1
        && Number.isInteger(alert.failure_threshold) && alert.failure_threshold >= 0
        && alert.failure_threshold <= 100
        && typeof alert.created_at === "string" && !Number.isNaN(Date.parse(alert.created_at));
}

function renderEmptyTable(text) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "empty-cell";
    cell.textContent = text;
    row.append(cell);
    tableBody.replaceChildren(row);
}

function createAlertRow(alert, showSourceId) {
    const row = document.createElement("tr");
    const timeCell = document.createElement("td");
    const failureCell = document.createElement("td");
    const thresholdCell = document.createElement("td");

    timeCell.textContent = formatDateTime(alert.created_at);
    failureCell.textContent = alert.failure_count;
    thresholdCell.textContent = alert.failure_threshold;

    // Keep mock responses distinguishable if they refer to a different URL.
    if (showSourceId) {
        const source = document.createElement("small");
        source.className = "alert-source";
        source.textContent = `URL ID ${alert.url_id}`;
        timeCell.append(source);
    }

    row.append(timeCell, failureCell, thresholdCell);
    return row;
}

function renderAlerts(alerts, urlId) {
    if (alerts.length === 0) {
        renderEmptyTable("No alerts recorded for this URL.");
        showMessage(message, "");
        return;
    }

    // The API already returns alerts in newest-first order.
    const hasDifferentUrl = alerts.some((alert) => alert.url_id !== urlId);
    tableBody.replaceChildren(...alerts.map((alert) => createAlertRow(alert, hasDifferentUrl)));

    if (hasDifferentUrl) {
        showMessage(message, "The server returned alerts for a different URL. Showing the returned records with their URL IDs.");
    } else {
        showMessage(message, "");
    }
}

export async function loadAlerts() {
    const urlId = getSelectedUrlId();

    if (urlId === null) {
        resetAlerts();
        return;
    }

    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;

    // Never leave alerts from a previous URL visible during another request.
    tableBody.replaceChildren();
    showMessage(message, "Loading alerts...");
    setButtonLoading(refreshButton, true, "Loading...");

    try {
        const alerts = await apiRequest(`/urls/${urlId}/alerts`, { signal: controller.signal });

        if (activeRequest !== controller) {
            return;
        }

        if (!Array.isArray(alerts) || !alerts.every(isValidAlert)) {
            throw new ApiError("The server returned an invalid alert list.", 200, "invalid_response");
        }

        renderAlerts(alerts, urlId);
    } catch (error) {
        if (activeRequest !== controller) {
            return;
        }

        showMessage(message, error instanceof ApiError ? error.message : "Unable to load alerts.", "error");
        renderEmptyTable("Use Refresh to try again.");
    } finally {
        if (activeRequest === controller) {
            activeRequest = null;
            setButtonLoading(refreshButton, false, "Refresh");
            refreshButton.disabled = getSelectedUrlId() === null;
        }
    }
}

export function resetAlerts() {
    activeRequest?.abort();
    activeRequest = null;
    renderEmptyTable("Select a URL to view its alerts.");
    showMessage(message, "");
    refreshButton.textContent = "Refresh";
    refreshButton.disabled = true;
}

export function initAlerts() {
    resetAlerts();
    urlSelector.addEventListener("change", loadAlerts);
    refreshButton.addEventListener("click", loadAlerts);
}
