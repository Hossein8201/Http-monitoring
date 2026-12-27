import { apiRequest, ApiError } from "./api.js";
import { showMessage, setButtonLoading } from "./ui.js";

const urlSelector = document.getElementById("monitoring-url");
const form = document.getElementById("statistics-form");
const dateInput = document.getElementById("statistics-date");
const loadButton = document.getElementById("load-statistics-button");
const message = document.getElementById("statistics-message");
const resultContext = document.getElementById("statistics-result-context");
const totalChecks = document.getElementById("total-checks");
const successfulChecks = document.getElementById("successful-checks");
const failedChecks = document.getElementById("failed-checks");
const chart = document.getElementById("statistics-chart");
const successfulBar = document.getElementById("successful-bar");
const failedBar = document.getElementById("failed-bar");
const emptyNote = document.getElementById("statistics-empty");

let activeRequest = null;

// The API expects a real calendar date without a local time zone conversion.
function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasValidSelection() {
    const id = Number(urlSelector.value);
    return !urlSelector.disabled && Number.isInteger(id) && id > 0 && isValidDate(dateInput.value);
}

function updateLoadButton() {
    loadButton.disabled = Boolean(activeRequest) || !hasValidSelection();
}

function clearStatistics(note = "Select a URL and date to view its checks.") {
    totalChecks.textContent = "-";
    successfulChecks.textContent = "-";
    failedChecks.textContent = "-";
    successfulBar.style.width = "0%";
    failedBar.style.width = "0%";
    chart.setAttribute("aria-label", "No statistics loaded");
    emptyNote.textContent = note;
    emptyNote.hidden = !note;
    resultContext.textContent = "";
    resultContext.hidden = true;
}

function isValidStatistics(data) {
    const counts = [data.total_checks, data.successful_checks, data.failed_checks];

    return Number.isInteger(data.url_id) && data.url_id > 0
        && isValidDate(data.date)
        && counts.every((count) => Number.isSafeInteger(count) && count >= 0)
        && data.successful_checks + data.failed_checks === data.total_checks;
}

// Convert the server counts into percentages for the CSS bar chart.
function renderStatistics(data) {
    const { total_checks: total, successful_checks: successful, failed_checks: failed } = data;

    totalChecks.textContent = total;
    successfulChecks.textContent = successful;
    failedChecks.textContent = failed;
    successfulBar.style.width = `${total > 0 ? successful / total * 100 : 0}%`;
    failedBar.style.width = `${total > 0 ? failed / total * 100 : 0}%`;

    chart.setAttribute("aria-label", `${successful} successful and ${failed} failed checks out of ${total} total checks`);
    resultContext.textContent = `Results for URL ID ${data.url_id} on ${data.date} (UTC)`;
    resultContext.hidden = false;
    emptyNote.textContent = "No checks were recorded for this date.";
    emptyNote.hidden = total !== 0;
}

// A changed selection invalidates the previous result and any pending request.
function clearSelectionResult() {
    activeRequest?.abort();
    activeRequest = null;
    clearStatistics();
    showMessage(message, "");
    setButtonLoading(loadButton, false, "View statistics");
    updateLoadButton();
}

async function loadStatistics(event) {
    event.preventDefault();

    if (activeRequest || !hasValidSelection()) {
        return;
    }

    const urlId = Number(urlSelector.value);
    const date = dateInput.value;
    const controller = new AbortController();
    activeRequest = controller;

    clearStatistics("");
    showMessage(message, "Loading daily statistics...");
    setButtonLoading(loadButton, true, "Loading...");

    try {
        const query = new URLSearchParams({ date });
        const statistics = await apiRequest(`/urls/${urlId}/statistics?${query}`, {
            signal: controller.signal,
        });

        if (activeRequest !== controller) {
            return;
        }

        if (!isValidStatistics(statistics)) {
            throw new ApiError("The server returned invalid statistics.", 200, "invalid_response");
        }

        renderStatistics(statistics);

        // Prism can return a fixed example instead of the selected URL or date.
        if (statistics.url_id !== urlId || statistics.date !== date) {
            showMessage(message, "The server returned a different URL ID or date. Showing the returned result below.");
        } else {
            showMessage(message, "");
        }
    } catch (error) {
        if (activeRequest !== controller) {
            return;
        }

        showMessage(message, error instanceof ApiError ? error.message : "Unable to load statistics.", "error");
        clearStatistics("");
    } finally {
        if (activeRequest === controller) {
            activeRequest = null;
            setButtonLoading(loadButton, false, "View statistics");
            updateLoadButton();
        }
    }
}

export function resetStatistics() {
    dateInput.value = new Date().toISOString().slice(0, 10);
    clearSelectionResult();
}

export function initStatistics() {
    resetStatistics();
    urlSelector.addEventListener("change", clearSelectionResult);
    dateInput.addEventListener("input", clearSelectionResult);
    form.addEventListener("submit", loadStatistics);
}
