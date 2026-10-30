// Conversão de cores sem transparência

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

function readNumber(value, minimum, maximum) {
    if (!NUMBER.test(value)) throw new Error("Valor numérico inválido.");
    const number = Number(value);
    if (!Number.isFinite(number) || number < minimum || number > maximum) {
        throw new Error("Valor fora do intervalo permitido.");
    }
    return number;
}

function hslToRgb(hue, saturation, lightness) {
    const h = ((hue % 360) + 360) % 360 / 60;
    const s = saturation / 100;
    const l = lightness / 100;
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const x = chroma * (1 - Math.abs(h % 2 - 1));
    const offset = l - chroma / 2;
    const sectors = [
        [chroma, x, 0], [x, chroma, 0], [0, chroma, x],
        [0, x, chroma], [x, 0, chroma], [chroma, 0, x]
    ];
    return sectors[Math.floor(h)].map((value) =>
        Math.max(0, Math.min(255, Math.round((value + offset) * 255)))
    );
}

export function parseColor(value) {
    const text = value.trim();
    const hex = /^#?([\da-f]{6}|[\da-f]{3})$/i.exec(text);

    if (hex) {
        const digits = hex[1].length === 3
            ? [...hex[1]].map((digit) => digit + digit).join("")
            : hex[1];
        return [0, 2, 4].map((index) =>
            parseInt(digits.slice(index, index + 2), 16)
        );
    }

    const functional = /^(rgb|hsl)\(([^()]*)\)$/i.exec(text);
    if (!functional) throw new Error("Formato de cor inválido.");

    const body = functional[2].trim();
    const parts = body.includes(",")
        ? body.split(",").map((part) => part.trim())
        : body.split(/\s+/);

    if (parts.length !== 3) throw new Error("Informe três componentes.");

    if (functional[1].toLowerCase() === "rgb") {
        const percentages = parts.filter((part) => part.endsWith("%"));
        if (percentages.length !== 0 && percentages.length !== 3) {
            throw new Error("Use os três canais RGB na mesma escala.");
        }
        return parts.map((part) => part.endsWith("%")
            ? Math.round(readNumber(part.slice(0, -1), 0, 100) * 255 / 100)
            : Math.round(readNumber(part, 0, 255))
        );
    }

    if (!parts[1].endsWith("%") || !parts[2].endsWith("%")) {
        throw new Error("Saturação e luminosidade precisam de %.");
    }

    const hue = readNumber(parts[0].replace(/deg$/i, ""), -1e9, 1e9);
    const saturation = readNumber(parts[1].slice(0, -1), 0, 100);
    const lightness = readNumber(parts[2].slice(0, -1), 0, 100);
    return hslToRgb(hue, saturation, lightness);
}

export function formatColor(channels) {
    const [red, green, blue] = channels.map((value) => value / 255);
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const difference = maximum - minimum;
    const lightness = (maximum + minimum) / 2;
    let hue = 0;
    let saturation = 0;

    if (difference !== 0) {
        saturation = difference / (1 - Math.abs(2 * lightness - 1));
        if (maximum === red) hue = (green - blue) / difference % 6;
        else if (maximum === green) hue = (blue - red) / difference + 2;
        else hue = (red - green) / difference + 4;
        hue = (hue * 60 + 360) % 360;
    }

    const round = (number) => Math.round(number * 100) / 100;
    const hex = "#" + channels.map((value) =>
        value.toString(16).padStart(2, "0")
    ).join("").toUpperCase();

    return {
        hex,
        rgb: `rgb(${channels.join(", ")})`,
        hsl: `hsl(${round(hue) % 360}, ${round(saturation * 100)}%, ${round(lightness * 100)}%)`
    };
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

// Controles do Color Studio

export function initializeColorStudio() {
    const panel = document.getElementById("tool-colors");
    if (!panel || panel.dataset.colorsInitialized === "true") return;
    panel.dataset.colorsInitialized = "true";

    const get = (id) => document.getElementById(id);
    const picker = get("color-picker");
    const input = get("color-input");
    const converter = get("color-converter-form");
    const gradientForm = get("gradient-form");
    const start = get("gradient-start");
    const end = get("gradient-end");
    const angle = get("gradient-angle");

    const preview = get("color-preview");
    const resultsTitle = get("color-hex").closest(".surface")?.querySelector("h3");

    preview?.remove();
    if (resultsTitle) resultsTitle.textContent = "Valores da cor";

    function message(id, text = "", status = "success") {
        const element = get(id);
        element.textContent = text;
        element.dataset.status = status;
    }

    function applyColor(value, announce = false) {
        try {
            const color = formatColor(parseColor(value));
            picker.value = color.hex;
            input.value = color.hex;
            input.removeAttribute("aria-invalid");
            get("color-hex").value = color.hex;
            get("color-rgb").value = color.rgb;
            get("color-hsl").value = color.hsl;
            message("color-message", announce ? "Cor aplicada." : "");
        } catch {
            input.setAttribute("aria-invalid", "true");
            message("color-message", "Cor inválida. Use #E6ACC8, rgb(230, 172, 200) ou hsl(331, 54%, 79%), sem transparência.", "error");
        }
    }

    function applyGradient(announce = false) {
        const degrees = Number(angle.value);
        if (angle.value.trim() === "" || !Number.isFinite(degrees) ||
            degrees < 0 || degrees > 360 || !angle.validity.valid) {
            angle.setAttribute("aria-invalid", "true");
            message("gradient-message", "Informe um ângulo inteiro entre 0 e 360 graus.", "error");
            return;
        }

        angle.removeAttribute("aria-invalid");
        const css = `linear-gradient(${degrees}deg, ${start.value.toUpperCase()}, ${end.value.toUpperCase()})`;
        get("gradient-preview").style.backgroundImage = css;
        get("gradient-preview").setAttribute("aria-label", `Gradiente de ${start.value} para ${end.value}, a ${degrees} graus`);
        get("gradient-output").value = `background: ${css};`;
        message("gradient-message", announce ? "Gradiente gerado." : "");
    }

    converter.addEventListener("submit", (event) => {
        event.preventDefault();
        applyColor(input.value, true);
    });

    input.addEventListener("input", () => {
        input.removeAttribute("aria-invalid");
        message("color-message");
    });

    picker.addEventListener("input", () => applyColor(picker.value));

    gradientForm.addEventListener("submit", (event) => {
        event.preventDefault();
        applyGradient(true);
    });

    gradientForm.addEventListener("invalid", () => applyGradient(), true);
    [start, end, angle].forEach((control) => {
        control.addEventListener("input", () => applyGradient());
    });

    panel.addEventListener("click", async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest("[data-copy-target]");
        if (!button || !panel.contains(button)) return;
        const target = get(button.dataset.copyTarget);
        const messageId = button.dataset.copyTarget === "gradient-output"
            ? "gradient-message" : "color-message";

        if (!target?.value) {
            message(messageId, "Gere um resultado antes de copiar.", "error");
            return;
        }

        button.disabled = true;
        try {
            await copyText(target.value);
            message(messageId, "Copiado para a área de transferência.");
        } catch {
            message(messageId, "Não foi possível copiar. Selecione o resultado e copie manualmente.", "error");
        } finally {
            button.disabled = false;
        }
    });

    applyColor(input.value || picker.value);
    applyGradient();
}
