import { criarTerrario } from "./terrario.js";
import { criarRenderizador } from "./render.js";

import { criarNovosBugs, custoNovoBug } from "./CRIATURAS/especies.js";

const BUGS = {
    corrida: {
        botao: "Soltar grilos",
        titulo: "Condição de corrida",
        cor: "#aabe88",
        codigo: 'let folha;\nasync function pintar(cor, espera) {\n    await espera;\n    folha = cor;\n}\nawait Promise.all([pintar("verde", vooA), pintar("laranja", vooB)]);',
        explicacao: "Os dois grilos pintam a mesma folha. O último a pousar sobrescreve a primeira cor. Se a ordem importa, coordene as escritas ou defina uma regra explícita para escolher o resultado.",
    },
    memoria: {
        botao: "Soltar lagarta",
        titulo: "Vazamento de memória",
        cor: "#e2be88",
        codigo: "const cascas = [];\nfunction trocarDePele() {\n    cascas.push(criarCasca());\n}",
        explicacao: "A lagarta deixa cascas que se acumulam. Enquanto o array guardar referências a elas, o coletor de lixo não pode liberar esses objetos. Remova as referências quando elas perderem a utilidade.",
    },
};

export function instalarControlesDosNovosBugs() {
    const limpar = document.querySelector("#limpar-terrario");
    const selecao = document.querySelector(".selecao-erros");
    const saida = document.querySelector(".terminal-saida");

    for (const [especie, bug] of Object.entries(BUGS)) {
        const soltar = document.createElement("button");
        soltar.type = "button";
        soltar.dataset.especie = especie;
        soltar.textContent = bug.botao;
        soltar.style.color = bug.cor;
        limpar.before(soltar);

        const botao = document.createElement("button");
        botao.type = "button";
        botao.dataset.abrirErro = "";
        botao.textContent = bug.titulo;
        botao.setAttribute("aria-controls", "terminal-" + especie);
        botao.setAttribute("aria-expanded", "false");
        selecao.append(botao);

        const entrada = document.createElement("section");
        entrada.className = "entrada-terminal";
        entrada.id = "terminal-" + especie;
        entrada.setAttribute("aria-labelledby", "titulo-" + especie);
        entrada.hidden = true;
        entrada.innerHTML = '<div class="trecho-terminal"><h3></h3><pre><code></code></pre></div>'
            + '<details class="informativo"><summary>Entenda o erro</summary><ul><li></li></ul></details>';
        entrada.querySelector("h3").id = "titulo-" + especie;
        entrada.querySelector("h3").textContent = bug.titulo;
        entrada.querySelector("code").textContent = bug.codigo;
        entrada.querySelector("li").textContent = bug.explicacao;
        saida.append(entrada);
    }
}

instalarControlesDosNovosBugs();

const canvas = document.querySelector("#terrario");
const populacao = document.querySelector("#populacao");
const botoesEspecies = document.querySelectorAll("[data-especie]");
const botaoLimpar = document.querySelector("#limpar-terrario");
const botoesErros = document.querySelectorAll("[data-abrir-erro]");

const limites = { largura: canvas.width, altura: canvas.height };
const limitePopulacao = 30;
const terrario = criarTerrario(limites, limitePopulacao);
const renderizador = criarRenderizador(canvas, limites);

const novosBugs = criarNovosBugs(limites);
const contexto = canvas.getContext("2d");

function quantidadeTotal() {
    return terrario.criaturas.length + novosBugs.quantidade;
}

function desenhar() {
    renderizador.desenhar(terrario.criaturas);
    novosBugs.desenhar(contexto);
}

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
    const quantidade = quantidadeTotal();
    populacao.textContent = `${quantidade} / ${limitePopulacao} criaturas`;
    botaoLimpar.disabled = quantidade === 0;

    for (const botao of botoesEspecies) {
        botao.disabled = quantidade + (custoNovoBug(botao.dataset.especie) || 1) > limitePopulacao;
    }
}

function animar(tempoAtual) {
    const delta = tempoAnterior === null
        ? 0
        : Math.min((tempoAtual - tempoAnterior) / 1000, 0.05);

    tempoAnterior = tempoAtual;
    terrario.atualizar(delta);
    novosBugs.atualizar(delta);
    desenhar();

    quadroPendente = requestAnimationFrame(animar);
}

for (const botao of botoesEspecies) {
    botao.addEventListener("click", () => {
        const especie = botao.dataset.especie;
        const quantidadeAnterior = quantidadeTotal();
        const custo = custoNovoBug(especie);

        if (quantidadeAnterior + (custo || 1) > limitePopulacao) return;

        if (custo) {
            novosBugs.adicionar(especie);
        } else {
            terrario.adicionar(especie);
        }

        const erro = errosPorEspecie.get(especie);
        if (erro && quantidadeTotal() > quantidadeAnterior) {
            mostrarErro(erro, true);
        }

        atualizarControles();

        if (quadroPendente === null && quantidadeTotal() > 0) {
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
    novosBugs.limpar();
    desenhar();
    atualizarControles();
});

desenhar();
atualizarControles();
