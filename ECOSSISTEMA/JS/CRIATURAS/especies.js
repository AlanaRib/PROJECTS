function sortearPosicao(tamanho, margem) {
    return margem + Math.random() * (tamanho - 2 * margem);
}

function avancarEixo(posicao, velocidade, raio, tamanho, delta) {
    const proximaPosicao = posicao + velocidade * delta;
    const maximo = tamanho - raio;

    if (proximaPosicao < raio) {
        return [raio, Math.abs(velocidade)];
    }

    if (proximaPosicao > maximo) {
        return [maximo, -Math.abs(velocidade)];
    }

    return [proximaPosicao, velocidade];
}

export function criarCriatura(especie, { largura, altura }) {
    const menorDimensao = Math.min(largura, altura);

    if (especie === "loop") {
        const raio = Math.min(11, menorDimensao / 8);
        const raioOrbita = Math.min(48, menorDimensao / 3);
        const margem = raio + raioOrbita;
        const centroX = sortearPosicao(largura, margem);
        const centroY = sortearPosicao(altura, margem);
        const angulo = Math.random() * 2 * Math.PI;

        return {
            especie,
            raio,
            raioOrbita,
            centroX,
            centroY,
            angulo,
            sentido: 1,
            x: centroX + Math.cos(angulo) * raioOrbita,
            y: centroY + Math.sin(angulo) * raioOrbita,
            opacidade: 1,
        };
    }

    if (especie === "fantasma") {
        const raio = Math.min(13, menorDimensao / 8);
        const direcao = Math.random() * 2 * Math.PI;
        const velocidade = 85;

        return {
            especie,
            raio,
            x: sortearPosicao(largura, raio),
            y: sortearPosicao(altura, raio),
            velocidadeX: Math.cos(direcao) * velocidade,
            velocidadeY: Math.sin(direcao) * velocidade,
            idade: 0,
            opacidade: 1,
        };
    }

    if (especie === "nan" || especie === "indice") {
        const raio = Math.min(24, menorDimensao / 8);
        const direcao = Math.random() * 2 * Math.PI;
        const velocidade = especie === "nan" ? 48 : 62;

        return {
            especie,
            raio,
            x: sortearPosicao(largura, raio),
            y: sortearPosicao(altura, raio),
            velocidadeX: Math.cos(direcao) * velocidade,
            velocidadeY: Math.sin(direcao) * velocidade,
            idade: 0,
            rastro: [],
        };
    }

    return null;
}

export function atualizarCriatura(criatura, delta, { largura, altura }) {
    if (criatura.especie === "loop") {
        criatura.angulo += 1.8 * criatura.sentido * delta;
        criatura.x = criatura.centroX + Math.cos(criatura.angulo) * criatura.raioOrbita;
        criatura.y = criatura.centroY + Math.sin(criatura.angulo) * criatura.raioOrbita;
        return;
    }

    criatura.idade += delta;
    const rastro = criatura.rastro;

    if (rastro && (!rastro.length || criatura.idade - rastro.at(-1).tempo >= 0.09)) {
        rastro.push({ x: criatura.x, y: criatura.y, tempo: criatura.idade });
        const capacidade = criatura.especie === "nan" ? 110 : 6;
        if (rastro.length > capacidade) rastro.shift();
    }

    if (criatura.especie === "indice" && criatura.idade % 2.4 >= 2) {
        return;
    }

    [criatura.x, criatura.velocidadeX] = avancarEixo(
        criatura.x, criatura.velocidadeX, criatura.raio, largura, delta,
    );

    [criatura.y, criatura.velocidadeY] = avancarEixo(
        criatura.y, criatura.velocidadeY, criatura.raio, altura, delta,
    );

    criatura.opacidade = 0.7 + Math.cos(criatura.idade * 6) * 0.3;
}

const VOLTA = Math.PI * 2;
const CORES_GRILOS = [
    { casco: "#658eab", sombra: "#3d5c73", contorno: "#283c4c", brilho: "#a4c5dd", folha: "#3b6f98" },
    { casco: "#ad7651", sombra: "#744a32", contorno: "#4d3325", brilho: "#e0af8b", folha: "#a65e32" },
];
const ESCALA_GRILO = 0.84;
const FOLHA_VERDE = { preenchimento: "#3e7248", nervuras: "#80ab70" };
const LIMITE_CASCAS = 18;
const CICLO_DOS_GRILOS = 4.8;

const ASA_GRILO = new Path2D(
    "M7 -3 C3 -7 -6 -7 -13 -2 Q-15 0 -12 2 C-5 5 2 4 7 0 Z",
);
const CABECA_GRILO = new Path2D(
    "M6 -5 C9 -7 13 -5 14 -2 C15 1 12 4 8 3 Q5 2 5 -1 Z",
);
const NERVURAS_GRILO = new Path2D(
    "M-11 -1 Q-3 -4 4 -2 M-9 1 Q-3 0 -1 -1 M-5 2 L1 0",
);
const FOLHA = new Path2D(
    "M-18 3 C-8 -8 6 -8 18 -4 C12 5 -3 11 -18 3 Z",
);
const NERVURAS_FOLHA = new Path2D(
    "M-16 4 Q0 0 15 -4 M-7 2 L-3 -3 M0 0 L6 4 M5 -1 L9 -4",
);
const SEGMENTO_LAGARTA = new Path2D(
    "M-4 2 C-5 0 -4 -4 -1 -4 C2 -5 4 -3 4 0 Q4 3 1 4 Q-3 5 -4 2 Z",
);
const CASCA_LAGARTA = new Path2D(
    "M-5 1 Q-4 -4 0 -3 L2 -2 L4 -3 Q6 -1 4 2 Q0 4 -5 1 Z M-1 -2 Q-2 0 -1 2",
);

export function custoNovoBug(especie) {
    if (especie === "memoria") return 1;
    return especie === "corrida" ? 2 : 0;
}

function pintarForma(ctx, forma, preenchimento, contorno) {
    ctx.fillStyle = preenchimento;
    ctx.fill(forma);
    ctx.strokeStyle = contorno;
    ctx.stroke(forma);
}

function desenharGrilo(ctx, x, y, cor, lado, progresso, altura, tempo, perfil) {
    ctx.save();
    ctx.translate(x, y - altura);
    ctx.scale(ESCALA_GRILO, ESCALA_GRILO);
    ctx.scale(lado * perfil, 1);
    ctx.rotate(-0.64 * Math.sin(2 * Math.PI * progresso));

    const recolhimento = Math.min(1, altura / 16);
    const antena = Math.sin(tempo * 7) * 1.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = cor.brilho;
    ctx.beginPath();
    ctx.moveTo(11, -4);
    ctx.quadraticCurveTo(14, -11 + antena, 22, -10 + antena);
    ctx.moveTo(12, -3);
    ctx.quadraticCurveTo(17, -6, 21, -5 - antena);
    ctx.moveTo(5, 2);
    ctx.quadraticCurveTo(7, 5, 11 - 3 * recolhimento, 5);
    ctx.moveTo(1, 2);
    ctx.lineTo(2 + recolhimento * 4, 7 - recolhimento * 2);
    ctx.stroke();

    pintarForma(ctx, ASA_GRILO, cor.casco, cor.contorno);
    pintarForma(ctx, CABECA_GRILO, cor.sombra, cor.contorno);

    ctx.strokeStyle = cor.sombra;
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.moveTo(-1, 1);
    ctx.quadraticCurveTo(-6, -1, -9, 4);
    ctx.stroke();

    ctx.strokeStyle = cor.brilho;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-2, 1);
    ctx.quadraticCurveTo(-6, 0, -9, 4);
    ctx.lineTo(-16 + 7 * recolhimento, 8 - 2 * recolhimento);
    ctx.lineTo(-12 + 10 * recolhimento, 8 - 5 * recolhimento);
    ctx.stroke();
    ctx.stroke(NERVURAS_GRILO);

    ctx.fillStyle = cor.brilho;
    ctx.beginPath();
    ctx.arc(10.7, -2.6, 1, 0, VOLTA);
    ctx.fill();
    ctx.restore();
}

function desenharCorrida(ctx, grupo, amplitude) {
    const fase = grupo.tempo % CICLO_DOS_GRILOS;
    const ordemInvertida = Math.floor(grupo.tempo / CICLO_DOS_GRILOS) % 2;
    const primeiro = ordemInvertida ? 1 - grupo.primeiroGrilo : grupo.primeiroGrilo;
    const cor = CORES_GRILOS[fase < 1.75 ? primeiro : 1 - primeiro];
    const folhaPintada = fase >= 1;

    ctx.save();
    ctx.translate(grupo.x, grupo.y);
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;
    pintarForma(ctx, FOLHA, folhaPintada ? cor.folha : FOLHA_VERDE.preenchimento, "#303e37");
    ctx.strokeStyle = folhaPintada ? cor.brilho : FOLHA_VERDE.nervuras;
    ctx.stroke(NERVURAS_FOLHA);
    ctx.restore();

    for (let indice = 0; indice < 2; indice++) {
        const lado = indice === 0 ? 1 : -1;
        const chegada = indice === primeiro ? 1 : 1.75;
        const inicio = chegada - 0.66;
        const retorno = indice === primeiro ? 2.44 : 2.96;
        const voltando = fase >= retorno - 0.18 && fase < 4.24;
        const virada = Math.min(Math.abs(fase - (retorno - 0.18)), Math.abs(fase - 4.24));
        const perfil = 0.48 + 0.52 * Math.min(1, virada / 0.16);
        const distancia = amplitude + (indice === 0 ? 10 : 0);
        const progresso = voltando
            ? Math.min(1, Math.max(0, (fase - retorno) / 0.61))
            : Math.min(1, Math.max(0, (fase - inicio) / 0.66));
        const deslocamento = progresso * progresso * (3 - 2 * progresso);
        const altura = progresso > 0 && progresso < 1
            ? Math.sin(Math.PI * progresso) * (voltando ? 15 : 22)
            : 0;
        const avancar = fase >= 4.24 ? 0 : voltando ? 1 - deslocamento : deslocamento;
        const x = grupo.x - lado * (distancia - (distancia - 12) * avancar);

        desenharGrilo(
            ctx, x, grupo.y + lado * 3, CORES_GRILOS[indice],
            voltando ? -lado : lado, progresso, altura, grupo.tempo, perfil,
        );
    }
}

function posicaoLagarta(grupo, tempo) {
    const passo = tempo * 0.78 + Math.sin(tempo * 5.2) * 0.052;
    return {
        x: grupo.x + Math.sin(passo) * grupo.percursoX,
        y: grupo.y + Math.sin(passo * 0.71 + grupo.fase) * grupo.percursoY,
    };
}

function trilhaLagarta(grupo) {
    const distanciaAlvo = 4.5 + Math.sin(grupo.tempo * 5.2) * 0.7;
    let tempo = grupo.tempo;
    let anterior = posicaoLagarta(grupo, tempo);
    const adiante = posicaoLagarta(grupo, tempo + 0.04);
    const pontos = [{ ...anterior, angulo: Math.atan2(adiante.y - anterior.y, adiante.x - anterior.x) }];

    for (let segmento = 1; segmento <= 6; segmento++) {
        const pontoDaFrente = pontos.at(-1);
        let distancia = 0;

        for (let amostra = 0; amostra < 24 && distancia < distanciaAlvo; amostra++) {
            const intervalo = 0.035;
            const ponto = posicaoLagarta(grupo, tempo - intervalo);
            const trecho = Math.hypot(ponto.x - anterior.x, ponto.y - anterior.y);
            const fracao = trecho > 0 ? Math.min(1, (distanciaAlvo - distancia) / trecho) : 1;
            tempo -= intervalo * fracao;
            distancia += trecho * fracao;
            anterior = fracao === 1 ? ponto : posicaoLagarta(grupo, tempo);
        }

        pontos.push({
            ...anterior,
            angulo: Math.atan2(pontoDaFrente.y - anterior.y, pontoDaFrente.x - anterior.x),
        });
    }

    return pontos;
}

function desenharLagarta(ctx, grupo) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const casca of grupo.cascas) {
        ctx.save();
        ctx.translate(casca.x, casca.y);
        ctx.rotate(casca.angulo);
        ctx.scale(0.86, 0.86);
        ctx.globalAlpha = 0.80;
        ctx.lineWidth = 1;
        pintarForma(ctx, CASCA_LAGARTA, "#715763", "#bd99a5");
        ctx.restore();
    }

    const pontos = trilhaLagarta(grupo);
    for (let segmento = pontos.length - 1; segmento >= 0; segmento--) {
        const { x, y, angulo } = pontos[segmento];
        const onda = Math.sin(grupo.tempo * 5.2 - segmento * 0.68);
        const tamanho = segmento === 0 ? 1.08 : 1 - segmento * 0.055;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angulo);
        ctx.translate(0, onda * (segmento > 0 ? 1.65 : 0.6));
        ctx.scale(tamanho, tamanho);
        if (segmento > 0 && segmento % 2 === 0) {
            ctx.strokeStyle = "#ad8593";
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(0, 2);
            ctx.quadraticCurveTo(-1 + onda, 5, 1 + onda, 5.3);
            ctx.stroke();
        }
        ctx.lineWidth = 1;
        pintarForma(ctx, SEGMENTO_LAGARTA, segmento === 0 ? "#a87982" : "#865c70", "#493641");

        ctx.strokeStyle = "#bc909e";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-2, -1.5);
        ctx.quadraticCurveTo(0, -3.5, 2, -2);
        ctx.stroke();

        if (segmento === 0) {
            ctx.strokeStyle = "#bc909e";
            ctx.beginPath();
            ctx.moveTo(2.5, -2.5);
            ctx.quadraticCurveTo(4.6, -5, 6 + onda, -4);
            ctx.moveTo(3, 0);
            ctx.quadraticCurveTo(5, -1, 6, 0.6);
            ctx.stroke();
            ctx.fillStyle = "#44313e";
            ctx.beginPath();
            ctx.arc(2.2, -0.9, 0.9, 0, VOLTA);
            ctx.fill();
        }
        ctx.restore();
    }
    ctx.restore();
}

export function criarNovosBugs({ largura, altura }) {
    const grupos = [];
    let quantidade = 0;
    const amplitude = Math.min(61, largura * 0.17);
    const percursoX = Math.min(70, largura * 0.2);
    const percursoY = Math.min(31, altura * 0.16);

    function adicionar(especie) {
        const centro = {
            x: largura * (0.3 + Math.random() * 0.4),
            y: altura * (0.25 + Math.random() * 0.5),
        };
        const movimento = especie === "corrida"
            ? { primeiroGrilo: Math.random() < 0.5 ? 0 : 1 }
            : { cascas: [], percursoX, percursoY, fase: Math.random() * VOLTA };
        grupos.push({ especie, ...centro, ...movimento, tempo: 0 });
        quantidade += custoNovoBug(especie);
    }

    function atualizar(delta) {
        for (const grupo of grupos) {
            const anterior = grupo.tempo;
            grupo.tempo += delta;

            if (grupo.especie !== "memoria" || grupo.cascas.length >= LIMITE_CASCAS
                || Math.floor(anterior / 1.6) === Math.floor(grupo.tempo / 1.6)) {
                continue;
            }

            grupo.cascas.push(trilhaLagarta(grupo).at(-1));
        }
    }

    function desenhar(ctx) {
        for (const grupo of grupos) {
            if (grupo.especie === "corrida") {
                desenharCorrida(ctx, grupo, amplitude);
            } else if (grupo.especie === "memoria") {
                desenharLagarta(ctx, grupo);
            }
        }
    }

    function limpar() {
        grupos.length = 0;
        quantidade = 0;
    }

    return { adicionar, atualizar, desenhar, limpar, get quantidade() { return quantidade; } };
}
