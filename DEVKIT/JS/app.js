import { initializeColorStudio } from "./TOOLS/colors.js";
import { initializeTextEncoder } from "./TOOLS/encoder.js";
import { initializeJsonWorkspace } from "./TOOLS/json.js";
import { initializeDates } from "./TOOLS/dates.js";
import { initializeLists } from "./TOOLS/lists.js";

// Temas das ferramentas

const TOOL_THEMES = {
    colors: {
        accent: "pink",
        color: "#EDB5D3",
        rgb: "237, 181, 211",
        constellation: "blue"
    },
    encoder: {
        accent: "lilac",
        color: "#B18AE8",
        rgb: "177, 138, 232",
        constellation: "lilac"
    },
    json: {
        accent: "gold",
        color: "#DFC485",
        rgb: "223, 196, 133",
        constellation: "gold"
    },
    dates: {
        accent: "blue",
        color: "#A7D8F3",
        rgb: "167, 216, 243",
        constellation: "blue"
    },
    lists: {
        accent: "mint",
        color: "#A4DDC7",
        rgb: "164, 221, 199",
        constellation: "blue"
    }
};

const LILAC_CONSTELLATION = new URL(
    "../IMGS/devkit-constellation-lilac.png",
    import.meta.url
).href;

const LILAC_NAVIGATION_STAR = new URL(
    "../IMGS/navigation-star-lilac.png",
    import.meta.url
).href;

const root = document.documentElement;
const navigation = document.querySelector(".tool-navigation");

const navigationButtons = [
    ...document.querySelectorAll("[data-tool-target]")
];

const toolPanels = [
    ...document.querySelectorAll(".tool-panel[data-tool]")
];

const currentToolName = document.getElementById("current-tool-name");
const brandConstellation = document.getElementById("brand-constellation");

let currentTool = "colors";

// Assets do Text Encoder

function initializeEncoderAssets() {
    const navigationImage = document.querySelector(
        '[data-tool-target="encoder"] .navigation-icon img'
    );

    if (navigationImage) {
        navigationImage.src = LILAC_NAVIGATION_STAR;
        navigationImage.style.filter = "none";
    }

    if (brandConstellation) {
        brandConstellation.dataset.srcLilac = LILAC_CONSTELLATION;
    }
}

// Navegação principal

function applyToolTheme(toolName) {
    const theme = TOOL_THEMES[toolName];

    if (!theme) return;

    document.body.dataset.activeTool = toolName;
    document.body.dataset.accent = theme.accent;

    root.style.setProperty("--accent", theme.color);
    root.style.setProperty("--accent-rgb", theme.rgb);

    if (!brandConstellation) return;

    const sources = {
        blue: brandConstellation.dataset.srcBlue,
        gold: brandConstellation.dataset.srcGold,
        lilac: LILAC_CONSTELLATION
    };

    const source = sources[theme.constellation];

    if (
        source &&
        brandConstellation.getAttribute("src") !== source
    ) {
        brandConstellation.setAttribute("src", source);
    }

    brandConstellation.dataset.accent = theme.accent;

    // A constelação lilás já possui a cor final.
    if (toolName === "encoder") {
        brandConstellation.style.filter = "none";
    } else {
        brandConstellation.style.removeProperty("filter");
    }
}

function selectTool(toolName) {
    const selectedPanel = toolPanels.find(
        (panel) => panel.dataset.tool === toolName
    );

    const selectedButton = navigationButtons.find(
        (button) => button.dataset.toolTarget === toolName
    );

    if (!selectedPanel || !selectedButton) return;

    currentTool = toolName;

    navigationButtons.forEach((button) => {
        const isSelected = button === selectedButton;

        button.classList.toggle("is-active", isSelected);

        if (isSelected) {
            button.setAttribute("aria-current", "true");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    toolPanels.forEach((panel) => {
        panel.hidden = panel !== selectedPanel;
    });

    const title = selectedPanel.querySelector("h1")
        ?.textContent.trim() || "Ferramentas";

    if (currentToolName) {
        currentToolName.textContent = title;
    }

    document.title = `DevKit — ${title}`;

    applyToolTheme(toolName);
}

navigation?.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;

    const button = event.target.closest("[data-tool-target]");

    if (!button || !navigation.contains(button)) return;

    selectTool(button.dataset.toolTarget);
});

// Abas internas

function selectOperation(group, selectedButton) {
    const toolPanel = group.closest(".tool-panel");

    const buttons = [
        ...group.querySelectorAll("[data-tab-target]")
    ];

    const selectedPanel = document.getElementById(
        selectedButton.dataset.tabTarget
    );

    if (
        !toolPanel ||
        !buttons.includes(selectedButton) ||
        !selectedPanel ||
        !toolPanel.contains(selectedPanel)
    ) {
        return;
    }

    buttons.forEach((button) => {
        const isSelected = button === selectedButton;

        button.classList.toggle("is-active", isSelected);
        button.setAttribute("aria-pressed", String(isSelected));

        const panel = document.getElementById(
            button.dataset.tabTarget
        );

        if (panel && toolPanel.contains(panel)) {
            panel.hidden = !isSelected;
        }
    });
}

document.querySelectorAll(".tool-tabs").forEach((group) => {
    group.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) return;

        const button = event.target.closest("[data-tab-target]");

        if (button && group.contains(button)) {
            selectOperation(group, button);
        }
    });

    const initialButton =
        group.querySelector('[aria-pressed="true"]') ||
        group.querySelector("[data-tab-target]");

    if (initialButton) {
        selectOperation(group, initialButton);
    }
});

// Formulários aguardam os módulos das ferramentas

document.querySelectorAll(".tool-panel form").forEach((form) => {
    form.addEventListener("submit", (event) => {
        event.preventDefault();
    });
});

// Valores visuais iniciais

function initializeVisualValues() {
    const initialColor = "#E6ACC8";
    const initialGradientEnd = "#A9D0E9";

    const colorPicker = document.getElementById("color-picker");
    const colorInput = document.getElementById("color-input");
    const colorPreview = document.getElementById("color-preview");

    const gradientStart = document.getElementById("gradient-start");
    const gradientEnd = document.getElementById("gradient-end");
    const gradientPreview = document.getElementById("gradient-preview");

    if (colorPicker) {
        colorPicker.value = initialColor;
    }

    if (colorInput) {
        colorInput.value = initialColor;
        colorInput.placeholder = initialColor;
    }

    if (colorPreview) {
        colorPreview.style.backgroundColor = initialColor;
    }

    if (gradientStart) {
        gradientStart.value = initialColor;
    }

    if (gradientEnd) {
        gradientEnd.value = initialGradientEnd;
    }

    if (gradientPreview) {
        gradientPreview.style.background =
            `linear-gradient(135deg, ${initialColor}, ${initialGradientEnd})`;
    }
}

// Atmosfera do observatório

function initializeAtmosphere() {
    const canvas = document.createElement("canvas");

    canvas.className = "devkit-atmosphere";
    canvas.setAttribute("aria-hidden", "true");

    Object.assign(canvas.style, {
        position: "fixed",
        inset: "0",
        width: "100%",
        height: "100%",
        display: "block",
        pointerEvents: "none",
        zIndex: "10"
    });

    const context = canvas.getContext("2d");

    if (!context) return;

    document.body.appendChild(canvas);

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    const finePointer = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
    );

    const palette = [
        [169, 208, 233],
        [221, 193, 140],
        [197, 181, 236],
        [230, 172, 200]
    ];

    const particles = [];

    const pointer = {
        targetX: 0,
        targetY: 0,
        x: 0,
        y: 0,
        opacity: 0,
        active: false,
        positioned: false
    };

    const glowSprites = palette.map(createGlowSprite);

    let width = 0;
    let height = 0;
    let animationFrame = null;
    let resizeFrame = null;
    let previousTime = null;
    let elapsedTime = 0;
    let destroyed = false;

    function randomBetween(minimum, maximum) {
        return minimum + Math.random() * (maximum - minimum);
    }

    function createGlowSprite(color) {
        const sprite = document.createElement("canvas");

        sprite.width = 64;
        sprite.height = 64;

        const spriteContext = sprite.getContext("2d");

        if (!spriteContext) return null;

        const [red, green, blue] = color;

        const glow = spriteContext.createRadialGradient(
            32, 32, 0,
            32, 32, 32
        );

        glow.addColorStop(
            0,
            `rgba(${red}, ${green}, ${blue}, 0.28)`
        );

        glow.addColorStop(
            0.2,
            `rgba(${red}, ${green}, ${blue}, 0.1)`
        );

        glow.addColorStop(
            0.55,
            `rgba(${red}, ${green}, ${blue}, 0.025)`
        );

        glow.addColorStop(
            1,
            `rgba(${red}, ${green}, ${blue}, 0)`
        );

        spriteContext.fillStyle = glow;
        spriteContext.fillRect(0, 0, 64, 64);

        return sprite;
    }

    function createParticle(index) {
        return {
            anchorX: randomBetween(0.02, 0.98),
            anchorY: randomBetween(0.03, 0.97),
            radius: randomBetween(0.55, 1.15),
            orbitX: randomBetween(8, 26),
            orbitY: randomBetween(8, 22),
            speedX: randomBetween(0.06, 0.16),
            speedY: randomBetween(0.05, 0.14),
            phaseX: randomBetween(0, Math.PI * 2),
            phaseY: randomBetween(0, Math.PI * 2),
            pulsePhase: randomBetween(0, Math.PI * 2),
            pulseSpeed: randomBetween(0.35, 0.7),
            colorIndex: index % palette.length,
            sparkle: index % 7 === 0
        };
    }

    function resizeCanvas() {
        width = window.innerWidth;
        height = window.innerHeight;

        const pixelRatio = Math.min(
            window.devicePixelRatio || 1,
            2
        );

        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);

        context.setTransform(
            pixelRatio, 0,
            0, pixelRatio,
            0, 0
        );

        const count = width <= 600
            ? 18
            : Math.min(
                46,
                Math.round((width * height) / 45000) + 16
            );

        while (particles.length < count) {
            particles.push(createParticle(particles.length));
        }

        particles.length = count;
    }

    function drawParticle(particle) {
        const x = particle.anchorX * width +
            Math.sin(
                elapsedTime * particle.speedX + particle.phaseX
            ) * particle.orbitX;

        const y = particle.anchorY * height +
            Math.cos(
                elapsedTime * particle.speedY + particle.phaseY
            ) * particle.orbitY;

        const pulse = 0.5 + Math.sin(
            elapsedTime * particle.pulseSpeed + particle.pulsePhase
        ) * 0.5;

        const opacity = 0.15 + pulse * 0.4;
        const glowRadius = 10 + particle.radius * 6;

        const [red, green, blue] = palette[particle.colorIndex];
        const sprite = glowSprites[particle.colorIndex];

        if (sprite) {
            context.globalAlpha = opacity;

            context.drawImage(
                sprite,
                x - glowRadius,
                y - glowRadius,
                glowRadius * 2,
                glowRadius * 2
            );

            context.globalAlpha = 1;
        }

        context.fillStyle =
            `rgba(${red}, ${green}, ${blue}, ${opacity})`;

        context.beginPath();

        context.arc(
            x,
            y,
            particle.radius,
            0,
            Math.PI * 2
        );

        context.fill();

        if (particle.sparkle) {
            drawSparkle(x, y, pulse, red, green, blue);
        }
    }

    function drawSparkle(x, y, pulse, red, green, blue) {
        const length = 2.5 + pulse * 2;
        const opacity = 0.08 + pulse * 0.16;

        context.strokeStyle =
            `rgba(${red}, ${green}, ${blue}, ${opacity})`;

        context.lineWidth = 0.65;

        context.beginPath();
        context.moveTo(x - length, y);
        context.lineTo(x + length, y);
        context.moveTo(x, y - length);
        context.lineTo(x, y + length);
        context.stroke();
    }

    function drawPointerLight(delta) {
        const isActive = pointer.active &&
            finePointer.matches &&
            !reducedMotion.matches;

        const movementBlend = 1 - Math.exp(-delta * 9);
        const opacityBlend = 1 - Math.exp(-delta * 5);

        pointer.x += (
            pointer.targetX - pointer.x
        ) * movementBlend;

        pointer.y += (
            pointer.targetY - pointer.y
        ) * movementBlend;

        pointer.opacity += (
            (isActive ? 1 : 0) - pointer.opacity
        ) * opacityBlend;

        if (pointer.opacity < 0.005) return;

        const theme = TOOL_THEMES[currentTool] ||
            TOOL_THEMES.colors;

        const radius = 70;

        const glow = context.createRadialGradient(
            pointer.x,
            pointer.y,
            0,
            pointer.x,
            pointer.y,
            radius
        );

        glow.addColorStop(
            0,
            `rgba(${theme.rgb}, ${pointer.opacity * 0.055})`
        );

        glow.addColorStop(
            0.4,
            `rgba(${theme.rgb}, ${pointer.opacity * 0.02})`
        );

        glow.addColorStop(
            1,
            `rgba(${theme.rgb}, 0)`
        );

        context.fillStyle = glow;

        context.beginPath();
        context.arc(
            pointer.x,
            pointer.y,
            radius,
            0,
            Math.PI * 2
        );
        context.fill();

        context.fillStyle =
            `rgba(${theme.rgb}, ${pointer.opacity * 0.65})`;

        context.beginPath();
        context.arc(
            pointer.x,
            pointer.y,
            1,
            0,
            Math.PI * 2
        );
        context.fill();
    }

    function render(delta = 0) {
        context.clearRect(0, 0, width, height);

        particles.forEach(drawParticle);
        drawPointerLight(delta);
    }

    function animate(timestamp) {
        animationFrame = null;

        if (
            destroyed ||
            document.hidden ||
            reducedMotion.matches
        ) {
            return;
        }

        const delta = previousTime === null
            ? 0
            : Math.min(
                (timestamp - previousTime) / 1000,
                0.05
            );

        previousTime = timestamp;
        elapsedTime += delta;

        render(delta);

        animationFrame = window.requestAnimationFrame(animate);
    }

    function stopAnimation() {
        if (animationFrame !== null) {
            window.cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        previousTime = null;
    }

    function updateAnimationState() {
        stopAnimation();

        if (destroyed || document.hidden) return;

        if (reducedMotion.matches) {
            pointer.active = false;
            pointer.positioned = false;
            pointer.opacity = 0;

            render();
            return;
        }

        animationFrame = window.requestAnimationFrame(animate);
    }

    function handlePointerMove(event) {
        if (
            !finePointer.matches ||
            reducedMotion.matches ||
            event.pointerType !== "mouse"
        ) {
            return;
        }

        pointer.targetX = event.clientX;
        pointer.targetY = event.clientY;

        if (!pointer.positioned) {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.positioned = true;
        }

        pointer.active = true;
    }

    function hidePointerLight() {
        pointer.active = false;
        pointer.positioned = false;
    }

    function handlePointerCapabilityChange() {
        hidePointerLight();
    }

    function handleVisibilityChange() {
        hidePointerLight();
        pointer.opacity = 0;

        updateAnimationState();
    }

    function handleResize() {
        if (destroyed || resizeFrame !== null) return;

        resizeFrame = window.requestAnimationFrame(() => {
            resizeFrame = null;

            if (destroyed) return;

            resizeCanvas();

            if (reducedMotion.matches) {
                render();
            }
        });
    }

    function handlePageHide(event) {
        stopAnimation();

        if (!event.persisted) {
            destroy();
        }
    }

    function handlePageShow() {
        if (destroyed) return;

        hidePointerLight();
        pointer.opacity = 0;

        resizeCanvas();
        updateAnimationState();
    }

    function destroy() {
        if (destroyed) return;

        destroyed = true;

        stopAnimation();

        if (resizeFrame !== null) {
            window.cancelAnimationFrame(resizeFrame);
            resizeFrame = null;
        }

        window.removeEventListener("resize", handleResize);
        window.removeEventListener("blur", hidePointerLight);
        window.removeEventListener("pagehide", handlePageHide);
        window.removeEventListener("pageshow", handlePageShow);

        document.removeEventListener(
            "pointermove",
            handlePointerMove
        );

        document.documentElement.removeEventListener(
            "pointerleave",
            hidePointerLight
        );

        document.removeEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        reducedMotion.removeEventListener(
            "change",
            updateAnimationState
        );

        finePointer.removeEventListener(
            "change",
            handlePointerCapabilityChange
        );

        canvas.remove();
    }

    document.addEventListener(
        "pointermove",
        handlePointerMove,
        { passive: true }
    );

    document.documentElement.addEventListener(
        "pointerleave",
        hidePointerLight
    );

    document.addEventListener(
        "visibilitychange",
        handleVisibilityChange
    );

    window.addEventListener(
        "resize",
        handleResize,
        { passive: true }
    );

    window.addEventListener("blur", hidePointerLight);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    reducedMotion.addEventListener(
        "change",
        updateAnimationState
    );

    finePointer.addEventListener(
        "change",
        handlePointerCapabilityChange
    );

    resizeCanvas();
    updateAnimationState();
}

// Inicialização

initializeEncoderAssets();
initializeVisualValues();
initializeColorStudio();
initializeTextEncoder();
initializeJsonWorkspace();
initializeDates();
initializeLists();

const initialToolButton = navigationButtons.find(
    (button) => button.getAttribute("aria-current") === "true"
) || navigationButtons[0];

if (initialToolButton) {
    selectTool(initialToolButton.dataset.toolTarget);
}

initializeAtmosphere();
