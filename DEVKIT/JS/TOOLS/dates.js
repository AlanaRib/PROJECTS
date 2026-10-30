// Validação e conversão de datas

const DAY = 86400000;
const MAX_TIME = 8640000000000000;
const pad = (value) => String(value).padStart(2, "0");

function validDate(date) {
    if (!Number.isFinite(date.getTime())) {
        throw new Error("A data está fora do intervalo suportado.");
    }
    return date;
}

function calendarDate(year, month, day, hour, minute, second, millisecond) {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, millisecond);

    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day || date.getUTCHours() !== hour ||
        date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second) {
        throw new Error("Data ou horário inválido. Confira o dia, o mês e a hora.");
    }
    return date;
}

export function parseLocalDate(text) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(text);
    if (!match) throw new Error("Informe uma data e um horário local válidos.");

    const [, y, mo, d, h, mi, s = "0", fraction = "0"] = match;
    const [year, month, day, hour, minute, second] = [y, mo, d, h, mi, s].map(Number);
    const millisecond = Number(fraction.padEnd(3, "0"));
    if (year < 1) throw new Error("O ano deve estar entre 0001 e 9999.");
    calendarDate(year, month, day, hour, minute, second, millisecond);

    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(hour, minute, second, millisecond);

    if (date.getFullYear() !== year || date.getMonth() !== month - 1 ||
        date.getDate() !== day || date.getHours() !== hour ||
        date.getMinutes() !== minute || date.getSeconds() !== second) {
        throw new Error("Esse horário não existe no fuso local, possivelmente por uma mudança de horário de verão.");
    }
    return validDate(date);
}

export function parseTimestamp(text, format) {
    const value = text.trim();
    if (!value) throw new Error("Informe um timestamp ou uma data ISO.");

    if (format === "seconds" || format === "milliseconds") {
        const pattern = format === "seconds"
            ? /^[+-]?\d+(?:\.\d{1,3})?$/ : /^[+-]?\d+$/;
        if (!pattern.test(value)) {
            throw new Error(format === "seconds"
                ? "Use segundos numéricos, com ponto e até três casas decimais."
                : "Use um número inteiro de milissegundos.");
        }

        const negative = value.startsWith("-");
        const unsigned = value.replace(/^[+-]/, "");
        const [whole, fraction = ""] = unsigned.split(".");
        let milliseconds = format === "seconds"
            ? BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"))
            : BigInt(whole);
        if (negative) milliseconds = -milliseconds;
        if (milliseconds > BigInt(MAX_TIME) || milliseconds < -BigInt(MAX_TIME)) {
            throw new Error("Timestamp fora do intervalo suportado.");
        }
        return validDate(new Date(Number(milliseconds)));
    }

    if (format !== "iso") throw new Error("Selecione um formato de entrada válido.");

    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
    if (!match) {
        throw new Error("Use ISO com fuso, como 2026-10-30T14:30:00-03:00 ou 2026-10-30T17:30:00Z.");
    }

    const [, y, mo, d, h, mi, s = "0", fraction = "0", zone] = match;
    const date = calendarDate(...[y, mo, d, h, mi, s].map(Number), Number(fraction.padEnd(3, "0")));
    let offset = 0;

    if (zone.toUpperCase() !== "Z") {
        const hours = Number(zone.slice(1, 3));
        const minutes = Number(zone.slice(4, 6));
        if (hours > 23 || minutes > 59) throw new Error("Fuso ISO inválido.");
        offset = (hours * 60 + minutes) * (zone[0] === "-" ? -1 : 1);
    }

    return validDate(new Date(date.getTime() - offset * 60000));
}

export function differenceDates(start, end) {
    const milliseconds = validDate(end).getTime() - validDate(start).getTime();
    let remaining = Math.abs(milliseconds);
    const days = Math.floor(remaining / DAY);
    remaining %= DAY;
    const hours = Math.floor(remaining / 3600000);
    remaining %= 3600000;
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor(remaining % 60000 / 1000);
    return { milliseconds, days, hours, minutes, seconds };
}

export function adjustDate(base, operation, days, hours, minutes) {
    if (!["add", "subtract"].includes(operation)) throw new Error("Selecione uma operação válida.");
    if (![days, hours, minutes].every((number) => Number.isSafeInteger(number) && number >= 0)) {
        throw new Error("Dias, horas e minutos devem ser inteiros iguais ou maiores que zero.");
    }

    const sign = operation === "add" ? 1 : -1;
    const result = new Date(validDate(base).getTime());
    if (days) result.setDate(result.getDate() + sign * days);
    validDate(result);
    result.setTime(result.getTime() + sign * (hours * 3600000 + minutes * 60000));
    validDate(result);
    if (result.getFullYear() < 1 || result.getFullYear() > 9999) {
        throw new Error("O resultado deve ficar entre os anos 0001 e 9999.");
    }
    return result;
}

function localDescription(date) {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "fuso do navegador";
    const text = date.toLocaleString("pt-BR", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    });
    return `${text} (${zone})`;
}

function timestampDescription(date) {
    const milliseconds = date.getTime();
    return [
        `Unix em segundos: ${milliseconds / 1000}`,
        `Unix em milissegundos: ${milliseconds}`,
        `ISO (UTC): ${date.toISOString()}`,
        `UTC: ${date.toUTCString()}`,
        `Local: ${localDescription(date)}`
    ].join("\n");
}

// Expressões cron de cinco campos

export function buildCron(mode, time, weekday, interval) {
    if (mode === "hourly") {
        const step = Number(interval);
        if (![1, 2, 3, 4, 6, 8, 12].includes(step)) {
            throw new Error("Selecione um intervalo de horas válido.");
        }
        const times = Array.from({ length: 24 / step }, (_, index) => `${pad(index * step)}:00`);
        return {
            expression: `0 ${step === 1 ? "*" : `*/${step}`} * * *`,
            description: `Todos os dias, nos horários: ${times.join(", ")}. Segue as horas do relógio no fuso do serviço.`
        };
    }

    if (!["daily", "weekdays", "weekly"].includes(mode)) {
        throw new Error("Selecione um tipo de agendamento válido.");
    }
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
        throw new Error("Informe um horário válido, entre 00:00 e 23:59.");
    }

    const hour = Number(match[1]);
    const minute = Number(match[2]);
    let day = "*";
    let description = `Todos os dias às ${time}.`;

    if (mode === "weekdays") {
        day = "1-5";
        description = `De segunda a sexta às ${time}, incluindo feriados.`;
    } else if (mode === "weekly") {
        if (!/^[0-6]$/.test(String(weekday))) throw new Error("Selecione um dia da semana válido.");
        day = String(weekday);
        const names = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
        description = `Uma vez por semana: ${names[Number(day)]}, às ${time}.`;
    }

    return {
        expression: `${minute} ${hour} * * ${day}`,
        description: `${description} O fuso é definido no serviço que executa o cron.`
    };
}

// Área de transferência

async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Alternativa sem permissão de clipboard.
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

// Controles de datas e agendamentos

export function initializeDates() {
    const panel = document.getElementById("tool-dates");
    if (!panel || panel.dataset.datesInitialized === "true") return;
    panel.dataset.datesInitialized = "true";
    const get = (id) => document.getElementById(id);
    const copying = new Set();

    function message(id, text = "", status = "success") {
        get(id).textContent = text;
        get(id).dataset.status = status;
    }

    function updateButtons() {
        panel.querySelectorAll("[data-copy-target]").forEach((button) => {
            button.disabled = !get(button.dataset.copyTarget).value || copying.has(button);
        });
    }

    function fieldValue(id, parser) {
        const field = get(id);
        field.removeAttribute("aria-invalid");
        try {
            return parser(field.value);
        } catch (error) {
            field.setAttribute("aria-invalid", "true");
            throw error;
        }
    }

    function readCount(id) {
        return fieldValue(id, (value) => {
            if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
                throw new Error("Preencha dias, horas e minutos com inteiros iguais ou maiores que zero.");
            }
            return Number(value);
        });
    }

    function difference() {
        const start = fieldValue("date-start", parseLocalDate);
        const end = fieldValue("date-end", parseLocalDate);
        const result = differenceDates(start, end);
        const sign = result.milliseconds < 0 ? "Intervalo negativo: " : "";
        get("date-difference-output").value = [
            `${sign}${result.days} dia(s), ${result.hours} hora(s), ${result.minutes} minuto(s) e ${result.seconds} segundo(s).`,
            `Total em horas: ${result.milliseconds / 3600000}`,
            `Total em minutos: ${result.milliseconds / 60000}`
        ].join("\n");
        message("date-difference-message", result.milliseconds < 0
            ? "O fim é anterior ao início. O intervalo é negativo; cada dia equivale a 24 horas."
            : "Intervalo calculado pelo tempo decorrido. Cada dia equivale a 24 horas.");
    }

    function adjust() {
        const base = fieldValue("date-base", parseLocalDate);
        const result = adjustDate(base, get("date-adjust-operation").value,
            readCount("date-adjust-days"), readCount("date-adjust-hours"), readCount("date-adjust-minutes"));
        get("date-adjust-output").value = `Local: ${localDescription(result)}\nISO (UTC): ${result.toISOString()}`;
        message("date-adjust-message", "Data calculada. Dias seguem o calendário local; horas e minutos representam tempo decorrido.");
    }

    function timestamp() {
        const date = fieldValue("timestamp-input", (value) => parseTimestamp(value, get("timestamp-format").value));
        get("timestamp-output").value = timestampDescription(date);
        message("timestamp-message", "Conversão concluída. O horário local usa o fuso do navegador.");
    }

    function cron() {
        const result = buildCron(get("cron-mode").value, get("cron-time").value,
            get("cron-weekday").value, get("cron-interval").value);
        get("cron-output").value = result.expression;
        get("cron-description").textContent = result.description;
        message("cron-message", "Expressão cron gerada. Este gerador não agenda nem executa tarefas.");
    }

    function configureCron() {
        const mode = get("cron-mode").value;
        const hourly = mode === "hourly";
        get("cron-time-field").hidden = hourly;
        get("cron-time").disabled = hourly;
        get("cron-time").required = !hourly;
        get("cron-weekday-field").hidden = mode !== "weekly";
        get("cron-weekday").disabled = mode !== "weekly";
        get("cron-interval-field").hidden = !hourly;
        get("cron-interval").disabled = !hourly;
    }

    const forms = [
        ["date-difference-form", "date-difference-output", "date-difference-message", difference],
        ["date-adjust-form", "date-adjust-output", "date-adjust-message", adjust],
        ["timestamp-form", "timestamp-output", "timestamp-message", timestamp],
        ["cron-form", "cron-output", "cron-message", cron]
    ];

    forms.forEach(([formId, outputId, messageId, action]) => {
        const form = get(formId);
        function clear() {
            get(outputId).value = "";
            message(messageId);
            form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
            if (formId === "cron-form") get("cron-description").textContent = "";
            updateButtons();
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            clear();
            try {
                action();
            } catch (error) {
                message(messageId, error.message, "error");
            }
            updateButtons();
        });
        form.addEventListener("input", clear);
        form.addEventListener("change", clear);
        form.addEventListener("invalid", (event) => {
            clear();
            event.target.setAttribute("aria-invalid", "true");
            message(messageId, "Confira os campos obrigatórios e os valores informados.", "error");
        }, true);
    });

    get("cron-mode").addEventListener("change", configureCron);

    get("timestamp-now").addEventListener("click", () => {
        const date = new Date();
        const format = get("timestamp-format").value;
        get("timestamp-input").value = format === "iso" ? date.toISOString()
            : String(format === "seconds" ? date.getTime() / 1000 : date.getTime());
        get("timestamp-input").removeAttribute("aria-invalid");
        timestamp();
        updateButtons();
    });

    panel.addEventListener("click", async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest("[data-copy-target]");
        if (!button || !panel.contains(button) || copying.has(button)) return;
        const target = get(button.dataset.copyTarget);
        if (!target?.value) return;
        const id = target.id === "cron-output" ? "cron-message" : "timestamp-message";
        copying.add(button);
        updateButtons();
        try {
            await copyText(target.value);
            message(id, "Resultado copiado para a área de transferência.");
        } catch {
            message(id, "Não foi possível copiar. Selecione o resultado e copie manualmente.", "error");
        } finally {
            copying.delete(button);
            updateButtons();
        }
    });

    configureCron();
    updateButtons();
}
