// Área de transferência.
export async function copyText(value) {
    const text = String(value ?? "");

    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Alternativa para ambientes sem permissão de clipboard.
        }
    }

    const previousFocus = document.activeElement;
    const isTextField =
        previousFocus instanceof HTMLInputElement ||
        previousFocus instanceof HTMLTextAreaElement;
    const selection = isTextField && typeof previousFocus.selectionStart === "number"
        ? {
            start: previousFocus.selectionStart,
            end: previousFocus.selectionEnd,
            direction: previousFocus.selectionDirection
        }
        : null;

    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.readOnly = true;
    temporary.tabIndex = -1;
    temporary.style.cssText = "position:fixed;left:-9999px;top:0;font-size:16px;";
    document.body.appendChild(temporary);

    let copied = false;
    try {
        temporary.focus({ preventScroll: true });
        temporary.select();
        temporary.setSelectionRange(0, temporary.value.length);
        copied = typeof document.execCommand === "function" && document.execCommand("copy");
    } finally {
        temporary.remove();
        if (previousFocus?.isConnected) {
            previousFocus.focus({ preventScroll: true });
            if (selection) {
                previousFocus.setSelectionRange(selection.start, selection.end, selection.direction);
            }
        }
    }
    if (!copied) {
        throw new Error("Não foi possível copiar. Selecione o resultado e copie manualmente.");
    }
}

// Downloads: aceita texto ou um Blob já preparado.
export function downloadFile(content, filename = "devkit-arquivo.txt", mimeType = "text/plain;charset=utf-8") {
    const blob = content instanceof Blob
        ? content
        : new Blob([String(content ?? "")], { type: mimeType });
    const url = URL.createObjectURL(blob);
    let link;
    try {
        link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
    } finally {
        link?.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function downloadText(text, filename = "devkit-resultado.txt") {
    downloadFile(text, filename, "text/plain;charset=utf-8");
}

// Recebe o JSON como texto, mantendo a formatação existente.
export function downloadJson(text, filename = "devkit-resultado.json") {
    downloadFile(text, filename, "application/json;charset=utf-8");
}

// Mensagens: aceita o ID do elemento ou o próprio elemento.
export function showMessage(target, text = "", status = "success") {
    const element = typeof target === "string" ? document.getElementById(target) : target;
    if (!element) return false;
    const content = String(text ?? "");
    const normalizedStatus = typeof status === "boolean" ? (status ? "error" : "success") : status;
    element.textContent = content;
    if (!content) {
        delete element.dataset.status;
        delete element.dataset.state;
        return true;
    }
    element.dataset.status = normalizedStatus;
    element.dataset.state = normalizedStatus;
    return true;
}

export function clearMessage(target) {
    return showMessage(target);
}
