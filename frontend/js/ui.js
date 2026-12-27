// Display a message safely and apply the matching visual state.
export function showMessage(element, message, type = "info") {
    element.classList.remove("message-success", "message-error");

    if (type === "success" || type === "error") {
        element.classList.add(`message-${type}`);
    }

    element.textContent = message;
    element.hidden = !message;
}

export function setButtonLoading(button, isLoading, label) {
    button.disabled = isLoading;
    button.textContent = label;
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "UTC",
});

export function formatDateTime(value) {
    if (!value) {
        return "-";
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown" : dateTimeFormatter.format(date);
}
