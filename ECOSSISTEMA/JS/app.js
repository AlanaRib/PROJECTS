import { criarTerrario } from "./terrario.js";
import { criarRenderizador } from "./render.js";

const canvas = document.querySelector("#terrario");
const populacao = document.querySelector("#populacao");
const botoesEspecies = document.querySelectorAll("[data-especie]");
const botaoLimpar = document.querySelector("#limpar-terrario");
const botoesErros = document.querySelectorAll("[data-abrir-erro]");

const limites = { largura: canvas.width, altura: canvas.height };
const limitePopulacao = 30;
const terrario = criarTerrario(limites, limitePopulacao);
const renderizador = criarRenderizador(canvas, limites);

const errosPorEspecie = new Map();

for (const botao of botoesErros) {
    const trecho = document.getElementById(botao.getAttribute("aria-controls"));
    const especie = trecho.id.slice("terminal-".length);
    const explicacao = trecho.querySelector(".informativo");

    errosPorEspecie.set(especie, { botao, trecho, explicacao });

    botao.addEventListener("click", () => {
        mostrarErro(errosPorEspecie.get(especie), trecho.hidden);
    });
}

function mostrarErro({ botao, trecho, explicacao }, abrir) {
    trecho.hidden = !abrir;
    explicacao.open = abrir;
    botao.setAttribute("aria-expanded", String(abrir));
}

let quadroPendente = null;
let tempoAnterior = null;

function atualizarControles() {
    const quantidade = terrario.criaturas.length;
    populacao.textContent = `${quantidade} / ${limitePopulacao} criaturas`;
    botaoLimpar.disabled = quantidade === 0;

    for (const botao of botoesEspecies) {
        botao.disabled = quantidade >= limitePopulacao;
    }
}

function animar(tempoAtual) {
    const delta = tempoAnterior === null
        ? 0
        : Math.min((tempoAtual - tempoAnterior) / 1000, 0.05);

    tempoAnterior = tempoAtual;
    terrario.atualizar(delta);
    renderizador.desenhar(terrario.criaturas);

    quadroPendente = requestAnimationFrame(animar);
}

for (const botao of botoesEspecies) {
    botao.addEventListener("click", () => {
        const especie = botao.dataset.especie;
        const quantidadeAnterior = terrario.criaturas.length;
        terrario.adicionar(especie);

        const erro = errosPorEspecie.get(especie);
        if (erro && terrario.criaturas.length > quantidadeAnterior) {
            mostrarErro(erro, true);
        }

        atualizarControles();

        if (quadroPendente === null && terrario.criaturas.length > 0) {
            quadroPendente = requestAnimationFrame(animar);
        }
    });
}

botaoLimpar.addEventListener("click", () => {
    if (quadroPendente !== null) {
        cancelAnimationFrame(quadroPendente);
        quadroPendente = null;
    }

    tempoAnterior = null;
    terrario.limpar();
    renderizador.desenhar(terrario.criaturas);
    atualizarControles();
});

renderizador.desenhar(terrario.criaturas);
atualizarControles();
