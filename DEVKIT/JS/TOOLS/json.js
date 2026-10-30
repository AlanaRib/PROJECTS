// Leitura e comparação de JSON

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export function parseJson(text) {
    if (!text.trim()) throw new Error("Cole um JSON para continuar.");

    return JSON.parse(text, (key, value) => {
        if (typeof value === "number" && (!Number.isFinite(value) ||
            (Number.isInteger(value) && !Number.isSafeInteger(value)))) {
            throw new Error("Há um número fora da precisão suportada. Use uma string para preservar esse valor.");
        }
        return value;
    });
}

function valueType(value) {
    if (value === null) return "null";
    return Array.isArray(value) ? "array" : typeof value;
}

function propertyPath(path, key) {
    return /^[A-Za-z_$][\w$]*$/.test(key)
        ? `${path}.${key}`
        : `${path}[${JSON.stringify(key)}]`;
}

export function compareJson(original, modified) {
    const differences = [];

    function visit(before, after, path) {
        if (before === after) return;

        const type = valueType(before);
        if (type !== valueType(after) || (type !== "object" && type !== "array")) {
            differences.push({ tipo: "alterado", caminho: path, antes: before, depois: after });
            return;
        }

        if (type === "array") {
            const length = Math.max(before.length, after.length);
            for (let index = 0; index < length; index++) {
                const location = `${path}[${index}]`;
                if (index >= before.length) {
                    differences.push({ tipo: "adicionado", caminho: location, depois: after[index] });
                } else if (index >= after.length) {
                    differences.push({ tipo: "removido", caminho: location, antes: before[index] });
                } else {
                    visit(before[index], after[index], location);
                }
            }
            return;
        }

        const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
        for (const key of keys) {
            const location = propertyPath(path, key);
            if (!hasOwn(before, key)) {
                differences.push({ tipo: "adicionado", caminho: location, depois: after[key] });
            } else if (!hasOwn(after, key)) {
                differences.push({ tipo: "removido", caminho: location, antes: before[key] });
            } else {
                visit(before[key], after[key], location);
            }
        }
    }

    visit(original, modified, "$");
    return differences;
}

// Caminhos de mapeamento: cliente.nome e pedidos[0].id

export function parsePath(path) {
    const text = path.trim();
    const pattern = /(?:^|\.)([^.\[\]\s]+)|\[(0|[1-9]\d*)\]/g;
    const tokens = [];
    let position = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        if (match.index !== position) break;
        if (match[2] !== undefined) {
            const index = Number(match[2]);
            if (!Number.isSafeInteger(index) || index > 100000) {
                throw new Error("Use índices de array entre 0 e 100000.");
            }
            tokens.push(index);
        } else {
            tokens.push(match[1]);
        }
        position = pattern.lastIndex;
    }

    if (!tokens.length || position !== text.length) {
        throw new Error(`Caminho inválido: ${text || "(vazio)"}. Use cliente.nome ou pedidos[0].id.`);
    }
    return tokens;
}

function readPath(source, tokens, label) {
    let current = source;
    for (const token of tokens) {
        if (current === null || typeof current !== "object" ||
            (Array.isArray(current) && typeof token !== "number") ||
            !hasOwn(current, token)) {
            throw new Error(`Origem não encontrada: ${label}.`);
        }
        current = current[token];
    }
    return current;
}

function defineValue(object, key, value) {
    Object.defineProperty(object, key, {
        value, enumerable: true, writable: true, configurable: true
    });
}

function removePath(object, tokens) {
    const parents = [];
    let current = object;

    for (const token of tokens.slice(0, -1)) {
        if (current === null || typeof current !== "object" || !hasOwn(current, token)) return;
        parents.push({ parent: current, key: token });
        current = current[token];
    }

    const key = tokens[tokens.length - 1];
    if (current === null || typeof current !== "object" || !hasOwn(current, key)) return;

    // Mantém os índices dos demais itens do array.
    if (Array.isArray(current)) current[key] = null;
    else delete current[key];

    for (let index = parents.length - 1; index >= 0; index--) {
        const entry = parents[index];
        const child = entry.parent[entry.key];
        if (Array.isArray(entry.parent) || child === null ||
            Array.isArray(child) || typeof child !== "object" || Object.keys(child).length) break;
        delete entry.parent[entry.key];
    }
}

export function mapJson(source, rules) {
    const result = JSON.parse(JSON.stringify(source));
    if (!rules.length) return result;

    const prepared = rules.map((rule, index) => {
        try {
            return {
                source: parsePath(rule.source),
                destination: parsePath(rule.destination),
                label: rule.source,
                destinationLabel: rule.destination
            };
        } catch (error) {
            throw new Error(`Regra ${index + 1}: ${error.message}`);
        }
    });

    // Destinos sobrepostos são rejeitados para evitar sobrescritas.
    const trie = { children: new Map(), terminal: false };
    for (const rule of prepared) {
        let node = trie;
        for (const token of rule.destination) {
            if (node.terminal) throw new Error("Há destinos sobrepostos nas regras de mapeamento.");
            if (!node.children.has(token)) {
                node.children.set(token, { children: new Map(), terminal: false });
            }
            node = node.children.get(token);
        }
        if (node.terminal || node.children.size) {
            throw new Error("Há destinos repetidos ou sobrepostos nas regras de mapeamento.");
        }
        node.terminal = true;
    }

    // Lê as origens antes de mover qualquer campo.
    const values = prepared.map((rule) =>
        JSON.parse(JSON.stringify(readPath(source, rule.source, rule.label)))
    );

    for (const rule of prepared) removePath(result, rule.source);

    for (const [ruleIndex, rule] of prepared.entries()) {
        let current = result;

        rule.destination.forEach((token, index) => {
            if (current === null || typeof current !== "object" ||
                Array.isArray(current) !== (typeof token === "number")) {
                throw new Error("Um destino foi usado como objeto e array ao mesmo tempo. Revise as regras.");
            }

            if (index === rule.destination.length - 1) {
                const wasMoved = prepared.some((item) =>
                    item.source.length === rule.destination.length &&
                    item.source.every((part, offset) => String(part) === String(rule.destination[offset]))
                );
                if (hasOwn(current, token) && !wasMoved) {
                    throw new Error(`O destino ${rule.destinationLabel} já contém um campo sem regra. Escolha outro destino para preservá-lo.`);
                }
                defineValue(current, token, values[ruleIndex]);
                return;
            }

            if (!hasOwn(current, token)) {
                defineValue(current, token,
                    typeof rule.destination[index + 1] === "number"
                        ? [] : Object.create(null));
            }
            current = current[token];
        });
    }
    return result;
}

// Cópia e download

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

function downloadJson(text, filename) {
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    try {
        link.click();
    } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

// Controles do JSON Workspace

export function initializeJsonWorkspace() {
    const panel = document.getElementById("tool-json");
    if (!panel || panel.dataset.jsonInitialized === "true") return;
    panel.dataset.jsonInitialized = "true";

    const get = (id) => document.getElementById(id);
    const editorInput = get("json-input");
    const editorOutput = get("json-output");
    const original = get("json-compare-original");
    const modified = get("json-compare-modified");
    const compareOutput = get("json-compare-output");
    const mapperInput = get("json-mapper-input");
    const mapperOutput = get("json-mapper-output");
    const rows = get("json-mapping-rows");
    const template = rows.querySelector(".mapping-row").cloneNode(true);
    let nextRow = 1;
    const copying = new Set();

    function message(id, text = "", status = "success") {
        get(id).textContent = text;
        get(id).dataset.status = status;
    }

    function updateButtons() {
        panel.querySelectorAll("[data-copy-target]").forEach((button) => {
            button.disabled = !get(button.dataset.copyTarget).value || copying.has(button);
        });
        get("json-download").disabled = !editorOutput.value;
        get("json-mapper-download").disabled = !mapperOutput.value;
    }

    function parseField(field, label) {
        field.removeAttribute("aria-invalid");
        try {
            return parseJson(field.value);
        } catch (error) {
            field.setAttribute("aria-invalid", "true");
            throw new Error(`${label}: ${error.message}`);
        }
    }

    function runEditor(operation) {
        try {
            const value = parseField(editorInput, "JSON de entrada");
            editorOutput.value = JSON.stringify(value, null, operation === "minify" ? 0 : 2);
            const messages = {
                format: "JSON formatado.", validate: "JSON válido.", minify: "JSON compactado."
            };
            message("json-editor-message", messages[operation]);
        } catch (error) {
            editorOutput.value = "";
            message("json-editor-message", error.message, "error");
        }
        updateButtons();
    }

    get("json-format").addEventListener("click", () => runEditor("format"));
    get("json-validate").addEventListener("click", () => runEditor("validate"));
    get("json-minify").addEventListener("click", () => runEditor("minify"));

    get("json-compare-button").addEventListener("click", () => {
        original.removeAttribute("aria-invalid");
        modified.removeAttribute("aria-invalid");
        try {
            const before = parseField(original, "JSON original");
            const after = parseField(modified, "JSON modificado");
            const differences = compareJson(before, after);
            compareOutput.value = differences.length
                ? JSON.stringify(differences, null, 2)
                : "Nenhuma diferença encontrada.";
            message("json-compare-message", differences.length
                ? `${differences.length} diferença(s) encontrada(s). Arrays são comparados por posição.`
                : "Os JSONs são equivalentes. A ordem das propriedades dos objetos é ignorada.");
        } catch (error) {
            compareOutput.value = "";
            message("json-compare-message", error.message, "error");
        }
    });

    function invalidateMapper() {
        mapperOutput.value = "";
        mapperInput.removeAttribute("aria-invalid");
        message("json-mapper-message");
        rows.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
        updateButtons();
    }

    function refreshRows() {
        [...rows.querySelectorAll(".mapping-row")].forEach((row, index) => {
            const remove = row.querySelector("[data-remove-mapping]");
            remove.setAttribute("aria-label", `Remover regra de mapeamento ${index + 1}`);
        });
    }

    get("json-add-mapping").addEventListener("click", () => {
        const row = template.cloneNode(true);
        const id = ++nextRow;
        ["source", "destination"].forEach((kind) => {
            const field = row.querySelector(`[data-mapping-${kind}]`);
            const label = row.querySelector(`label[for="${field.id}"]`);
            field.id = `mapping-${kind}-${id}`;
            field.value = "";
            field.removeAttribute("aria-invalid");
            label.htmlFor = field.id;
        });
        rows.appendChild(row);
        refreshRows();
        invalidateMapper();
        row.querySelector("[data-mapping-source]").focus();
    });

    rows.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) return;
        const remove = event.target.closest("[data-remove-mapping]");
        if (!remove || !rows.contains(remove)) return;
        const row = remove.closest(".mapping-row");
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        refreshRows();
        invalidateMapper();
        (next?.querySelector("[data-mapping-source]") || get("json-add-mapping")).focus();
    });

    get("json-map-button").addEventListener("click", () => {
        try {
            const source = parseField(mapperInput, "JSON de origem");
            const rules = [];
            for (const row of rows.querySelectorAll(".mapping-row")) {
                const from = row.querySelector("[data-mapping-source]");
                const to = row.querySelector("[data-mapping-destination]");
                from.removeAttribute("aria-invalid");
                to.removeAttribute("aria-invalid");
                if (!from.value.trim() && !to.value.trim()) continue;
                for (const field of [from, to]) {
                    try {
                        parsePath(field.value);
                    } catch (error) {
                        field.setAttribute("aria-invalid", "true");
                        throw error;
                    }
                }
                rules.push({ source: from.value.trim(), destination: to.value.trim() });
            }
            mapperOutput.value = JSON.stringify(mapJson(source, rules), null, 2);
            message("json-mapper-message", "JSON transformado. Os campos mapeados foram movidos e os campos sem regra foram preservados.");
        } catch (error) {
            mapperOutput.value = "";
            message("json-mapper-message", error.message, "error");
        }
        updateButtons();
    });

    editorInput.addEventListener("input", () => {
        editorOutput.value = "";
        editorInput.removeAttribute("aria-invalid");
        message("json-editor-message");
        updateButtons();
    });
    [original, modified].forEach((field) => field.addEventListener("input", () => {
        field.removeAttribute("aria-invalid");
        compareOutput.value = "";
        message("json-compare-message");
    }));
    mapperInput.addEventListener("input", invalidateMapper);
    rows.addEventListener("input", invalidateMapper);

    panel.addEventListener("click", async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest("[data-copy-target]");
        if (!button || !panel.contains(button) || copying.has(button)) return;
        const target = get(button.dataset.copyTarget);
        if (!target?.value) return;
        const messageId = target === editorOutput ? "json-editor-message" : "json-mapper-message";
        copying.add(button);
        updateButtons();
        try {
            await copyText(target.value);
            message(messageId, "Resultado copiado para a área de transferência.");
        } catch {
            message(messageId, "Não foi possível copiar. Selecione o resultado e copie manualmente.", "error");
        } finally {
            copying.delete(button);
            updateButtons();
        }
    });

    [["json-download", editorOutput, "devkit-formatado.json", "json-editor-message"],
        ["json-mapper-download", mapperOutput, "devkit-mapeado.json", "json-mapper-message"]
    ].forEach(([id, output, filename, messageId]) => {
        get(id).addEventListener("click", () => {
            if (!output.value) return;
            try {
                downloadJson(output.value, filename);
                message(messageId, "Download solicitado.");
            } catch {
                message(messageId, "Não foi possível baixar. Copie o resultado e salve como .json.", "error");
            }
        });
    });

    refreshRows();
    updateButtons();
}
