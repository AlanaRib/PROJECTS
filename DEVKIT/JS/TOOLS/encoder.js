// Conversões de texto em UTF-8

function encodeUtf8(text) {
    for (const character of text) {
        const point = character.codePointAt(0);
        if (point >= 0xD800 && point <= 0xDFFF) {
            throw new Error("O texto contém um caractere Unicode incompleto.");
        }
    }
    return new TextEncoder().encode(text);
}

function decodeUtf8(bytes) {
    try {
        return new TextDecoder("utf-8", {
            fatal: true,
            ignoreBOM: true
        }).decode(bytes);
    } catch {
        throw new Error("Os bytes informados não representam um texto UTF-8 válido.");
    }
}

function bytesToBase64(bytes) {
    const chunks = [];
    const size = 8192;
    for (let offset = 0; offset < bytes.length; offset += size) {
        chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + size)));
    }
    return btoa(chunks.join(""));
}

function base64ToBytes(text) {
    const compact = text.replace(/\s/g, "");
    const padding = compact.includes("=");

    if (!compact || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact) ||
        compact.length % 4 === 1 || (padding && compact.length % 4 !== 0)) {
        throw new Error("Base64 inválido. Confira os caracteres e o preenchimento com =.");
    }

    let binary;
    try {
        binary = atob(compact);
    } catch {
        throw new Error("Não foi possível decodificar esse Base64.");
    }

    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    if (bytesToBase64(bytes).replace(/=+$/, "") !== compact.replace(/=+$/, "")) {
        throw new Error("Base64 inválido. Confira os últimos caracteres.");
    }
    return bytes;
}

function binaryToBytes(text) {
    const compact = text.replace(/\s/g, "");
    if (!compact || !/^[01]+$/.test(compact) || compact.length % 8 !== 0) {
        throw new Error("Use apenas 0 e 1, em grupos de 8 bits. Os espaços são opcionais.");
    }

    const bytes = new Uint8Array(compact.length / 8);
    for (let index = 0; index < bytes.length; index++) {
        bytes[index] = parseInt(compact.slice(index * 8, index * 8 + 8), 2);
    }
    return bytes;
}

export function convertText(text, format, direction) {
    if (direction !== "encode" && direction !== "decode") {
        throw new Error("Selecione uma operação válida.");
    }
    if (!["base64", "binary", "url"].includes(format)) {
        throw new Error("Selecione um formato válido.");
    }
    if (text.length === 0) {
        throw new Error("Digite ou cole um conteúdo para converter.");
    }

    if (format === "url") {
        try {
            return direction === "encode"
                ? encodeURIComponent(text)
                : decodeURIComponent(text);
        } catch {
            throw new Error("Componente de URL inválido. Confira as sequências com % e os caracteres Unicode.");
        }
    }

    if (direction === "decode") {
        return decodeUtf8(format === "base64"
            ? base64ToBytes(text)
            : binaryToBytes(text));
    }

    const bytes = encodeUtf8(text);
    return format === "base64"
        ? bytesToBase64(bytes)
        : Array.from(bytes, (byte) => byte.toString(2).padStart(8, "0")).join(" ");
}

// Área de transferência

async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Alternativa para ambientes sem permissão de clipboard.
        }
    }

    const previousFocus = document.activeElement;
    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.readOnly = true;
    temporary.style.cssText = "position:fixed;left:-9999px;top:0;";
    document.body.appendChild(temporary);

    try {
        temporary.focus();
        temporary.select();
        if (!document.execCommand("copy")) throw new Error("Cópia indisponível.");
    } finally {
        temporary.remove();
        previousFocus?.focus({ preventScroll: true });
    }
}

// Controles do Text Encoder

export function initializeTextEncoder() {
    const panel = document.getElementById("tool-encoder");
    if (!panel || panel.dataset.encoderInitialized === "true") return;
    panel.dataset.encoderInitialized = "true";

    const get = (id) => document.getElementById(id);
    const form = get("encoder-form");
    const input = get("encoder-input");
    const output = get("encoder-output");
    const format = get("encoder-format");
    const direction = get("encoder-direction");
    const swap = get("encoder-swap");
    const copy = panel.querySelector('[data-copy-target="encoder-output"]');
    const feedback = get("encoder-message");
    let copying = false;

    function message(text = "", status = "success") {
        feedback.textContent = text;
        feedback.dataset.status = status;
    }

    function updateButtons() {
        swap.disabled = output.value.length === 0;
        copy.disabled = copying || output.value.length === 0;
    }

    function clearResult() {
        output.value = "";
        input.removeAttribute("aria-invalid");
        message();
        updateButtons();
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        try {
            output.value = convertText(input.value, format.value, direction.value);
            input.removeAttribute("aria-invalid");
            message(direction.value === "encode"
                ? "Texto codificado." : "Texto decodificado.");
        } catch (error) {
            output.value = "";
            input.setAttribute("aria-invalid", "true");
            message(error.message, "error");
        }
        updateButtons();
    });

    input.addEventListener("input", clearResult);
    format.addEventListener("change", clearResult);
    direction.addEventListener("change", clearResult);

    swap.addEventListener("click", () => {
        if (output.value.length === 0) return;
        input.value = output.value;
        direction.value = direction.value === "encode" ? "decode" : "encode";
        clearResult();
        input.focus();
        message("Resultado movido para a entrada. A operação foi invertida; clique em Converter.");
    });

    copy.addEventListener("click", async () => {
        if (copying || output.value.length === 0) return;
        copying = true;
        updateButtons();
        try {
            await copyText(output.value);
            message("Resultado copiado para a área de transferência.");
        } catch {
            message("Não foi possível copiar. Selecione o resultado e copie manualmente.", "error");
        } finally {
            copying = false;
            updateButtons();
        }
    });

    form.addEventListener("reset", (event) => {
        event.preventDefault();
        input.value = "";
        clearResult();
        input.focus();
    });

    updateButtons();
}
