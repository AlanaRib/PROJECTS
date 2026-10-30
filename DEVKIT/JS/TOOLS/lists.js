// Extração executada em Worker para limitar o tempo de regex personalizadas.
function extractionWorker() {
    self.onmessage = ({ data }) => {
        try {
            const patterns = {
                email: "[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+",
                url: "https?:\\/\\/[^\\s<>\\\"']+",
                ipv4: "\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b"
            };
            const flags = data.type === "custom" && !data.ignoreCase ? "g" : "gi";
            const regex = new RegExp(data.type === "custom" ? data.pattern : patterns[data.type], flags);
            const results = [];
            const seen = new Set();
            let match;
            while ((match = regex.exec(data.text)) !== null) {
                let value = match[0];
                if (!value) {
                    regex.lastIndex += 1;
                    continue;
                }
                if (data.type === "ipv4" && !value.split(".").every((part) =>
                    Number(part) <= 255 && (part === "0" || !part.startsWith("0"))
                )) continue;
                if (data.type === "url") {
                    value = value.replace(/[.,;:!?]+$/, "");
                    for (const [open, close] of [["(", ")"], ["[", "]"], ["{", "}"]]) {
                        while (value.endsWith(close) &&
                            value.split(close).length > value.split(open).length) {
                            value = value.slice(0, -1);
                        }
                    }
                    try {
                        if (!new URL(value).hostname) continue;
                    } catch { continue; }
                }
                const key = data.type === "custom" && data.ignoreCase
                    ? value.toLowerCase() : value;
                if (!data.unique || !seen.has(key)) results.push(value);
                seen.add(key);
                if (results.length > 100000) throw new Error("Mais de 100 mil resultados. Divida o texto em partes menores.");
            }
            self.postMessage({ results });
        } catch (error) {
            self.postMessage({ error: error.message });
        }
    };
}

function extractData(options) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(new Blob(
            [`(${extractionWorker.toString()})();`],
            { type: "text/javascript" }
        ));
        let worker;
        let timer;
        function finish(error, results) {
            clearTimeout(timer);
            worker?.terminate();
            URL.revokeObjectURL(url);
            if (error) reject(error);
            else resolve(results);
        }
        try {
            worker = new Worker(url);
            worker.onmessage = ({ data }) => finish(
                data.error ? new Error(data.error) : null, data.results
            );
            worker.onerror = (event) => {
                event.preventDefault();
                finish(new Error("Não foi possível executar a extração neste navegador."));
            };
            timer = setTimeout(() => finish(new Error(
                "A extração excedeu 3 segundos. Reduza o texto ou simplifique a expressão regular."
            )), 3000);
            worker.postMessage(options);
        } catch (error) { finish(error); }
    });
}

function compareLists(textA, textB, options) {
    function index(text) {
        const items = new Map();
        if (text === "") return items;
        for (let value of text.split(/\r\n|\n|\r/)) {
            if (options.trim) value = value.trim();
            if (options.ignoreEmpty && !value.trim()) continue;
            const key = options.ignoreCase ? value.toLowerCase() : value;
            if (items.has(key)) items.get(key).count += 1;
            else items.set(key, { value, count: 1 });
        }
        return items;
    }
    const a = index(textA);
    const b = index(textB);
    const values = (entries) => entries.map(([, item]) => item.value);
    return {
        common: values([...a].filter(([key]) => b.has(key))),
        "only-a": values([...a].filter(([key]) => !b.has(key))),
        "only-b": values([...b].filter(([key]) => !a.has(key))),
        "duplicates-a": values([...a].filter(([, item]) => item.count > 1)),
        "duplicates-b": values([...b].filter(([, item]) => item.count > 1)),
        union: values([...a, ...[...b].filter(([key]) => !a.has(key))])
    };
}

async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); return; } catch {}
    }
    const field = document.createElement("textarea");
    const active = document.activeElement;
    field.value = text;
    field.style.cssText = "position:fixed;opacity:0;pointer-events:none;";
    document.body.appendChild(field);
    try {
        field.select();
        if (!document.execCommand("copy")) throw new Error("Falha ao copiar.");
    } finally {
        field.remove();
        active?.focus({ preventScroll: true });
    }
}

function downloadText(text, filename) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    try { link.click(); } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function initializeLists() {
    const panel = document.getElementById("tool-lists");
    if (!panel || panel.dataset.listsInitialized === "true") return;
    const get = (id) => panel.querySelector(`#${id}`);
    const extractorForm = get("extractor-form");
    const compareForm = get("list-compare-form");
    if (!extractorForm || !compareForm) return;
    panel.dataset.listsInitialized = "true";

    const source = get("extractor-input");
    const extracted = get("extractor-output");
    const type = get("extractor-type");
    const pattern = get("extractor-pattern");
    const ignoreCase = get("extractor-ignore-case");
    const output = get("list-compare-output");
    const resultType = get("list-result-type");
    const submit = extractorForm.querySelector('[type="submit"]');
    let comparison = null;
    let extracting = false;
    let revision = 0;

    function message(id, text = "", error = false) {
        const element = get(id);
        element.textContent = text;
        element.dataset.state = error ? "error" : "success";
    }

    function updateButtons() {
        panel.querySelectorAll("[data-copy-target]").forEach((button) => {
            const target = get(button.dataset.copyTarget);
            button.disabled = !target?.value;
        });
        get("extractor-download").disabled = !extracted.value;
        get("list-download").disabled = !output.value;
    }

    function syncRegexFields() {
        const custom = type.value === "custom";
        get("extractor-regex-fields").hidden = !custom;
        pattern.disabled = !custom;
        pattern.required = custom;
        ignoreCase.disabled = !custom;
    }

    function invalidateExtraction() {
        revision += 1;
        extracted.value = "";
        pattern.removeAttribute("aria-invalid");
        message("extractor-message");
        updateButtons();
    }

    function invalidateComparison() {
        comparison = null;
        output.value = "";
        message("list-compare-message");
        updateButtons();
    }

    function renderComparison() {
        if (!comparison) return;
        const results = comparison[resultType.value] || [];
        output.value = results.join("\n");
        message("list-compare-message", `${results.length} item(ns) neste resultado. Cada item aparece uma vez; a primeira grafia é preservada.`);
        updateButtons();
    }

    extractorForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (extracting) return;
        invalidateExtraction();
        if (!source.value.trim()) {
            message("extractor-message", "Cole o texto que deseja analisar.", true);
            source.focus();
            return;
        }
        if (type.value === "custom") {
            try {
                if (!pattern.value.trim()) throw new Error("Informe uma expressão regular.");
                new RegExp(pattern.value, ignoreCase.checked ? "gi" : "g");
            } catch (error) {
                pattern.setAttribute("aria-invalid", "true");
                message("extractor-message", `Expressão inválida: ${error.message}`, true);
                pattern.focus();
                return;
            }
        }
        const currentRevision = revision;
        extracting = true;
        submit.disabled = true;
        extracted.setAttribute("aria-busy", "true");
        message("extractor-message", "Extraindo dados…");
        try {
            const results = await extractData({
                text: source.value,
                type: type.value,
                pattern: pattern.value,
                ignoreCase: ignoreCase.checked,
                unique: get("extractor-unique").checked
            });
            if (revision !== currentRevision) return;
            extracted.value = results.join("\n");
            message("extractor-message", results.length
                ? `${results.length} resultado(s) encontrado(s).`
                : "Nenhum resultado encontrado.");
        } catch (error) {
            if (revision === currentRevision) message("extractor-message", error.message, true);
        } finally {
            extracting = false;
            submit.disabled = false;
            extracted.removeAttribute("aria-busy");
            updateButtons();
        }
    });

    extractorForm.addEventListener("input", invalidateExtraction);
    type.addEventListener("change", () => {
        syncRegexFields();
        invalidateExtraction();
    });
    extractorForm.addEventListener("reset", () => {
        invalidateExtraction();
        setTimeout(() => {
            extracted.value = "";
            syncRegexFields();
            updateButtons();
        }, 0);
    });

    compareForm.addEventListener("submit", (event) => {
        event.preventDefault();
        comparison = compareLists(get("list-a").value, get("list-b").value, {
            trim: get("list-trim").checked,
            ignoreCase: get("list-ignore-case").checked,
            ignoreEmpty: get("list-ignore-empty").checked
        });
        renderComparison();
    });
    compareForm.addEventListener("input", invalidateComparison);
    compareForm.addEventListener("reset", invalidateComparison);
    resultType.addEventListener("change", renderComparison);

    panel.addEventListener("click", async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest("[data-copy-target]");
        if (!button || !panel.contains(button) || button.disabled) return;
        const target = get(button.dataset.copyTarget);
        if (!target?.value) return;
        const id = target === extracted ? "extractor-message" : "list-compare-message";
        try {
            await copyText(target.value);
            message(id, "Resultado copiado.");
        } catch {
            message(id, "Não foi possível copiar. Selecione o resultado e copie manualmente.", true);
        }
    });

    for (const [id, field, filename, messageId] of [
        ["extractor-download", extracted, "devkit-extracao.txt", "extractor-message"],
        ["list-download", output, "devkit-comparacao.txt", "list-compare-message"]
    ]) {
        get(id).addEventListener("click", () => {
            if (!field.value) return;
            try {
                downloadText(field.value, filename);
                message(messageId, "Download solicitado.");
            } catch {
                message(messageId, "Não foi possível baixar o TXT. Copie o resultado manualmente.", true);
            }
        });
    }

    syncRegexFields();
    updateButtons();
}
