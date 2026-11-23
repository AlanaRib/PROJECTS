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
const CORES_GRILOS = ["#a2bc72", "#dc9864"];
const LIMITE_CASCAS = 48;

export function custoNovoBug(especie) {
    if (especie === "memoria") return 1;
    return especie === "corrida" ? 2 : 0;
}

function elipse(ctx, x, y, raioX, raioY, cor) {
    ctx.beginPath();
    ctx.ellipse(x, y, raioX, raioY, 0, 0, VOLTA);
    ctx.fillStyle = cor;
    ctx.fill();
}

function desenharGrilo(ctx, x, y, cor, lado) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(lado, 1);
    ctx.strokeStyle = cor;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, 1);
    ctx.lineTo(-10, -3);
    ctx.lineTo(-13, 6);
    ctx.moveTo(1, 2);
    ctx.lineTo(3, 7);
    ctx.moveTo(8, -3);
    ctx.lineTo(13, -8);
    ctx.stroke();
    elipse(ctx, -3, 0, 9, 4, cor);
    elipse(ctx, 7, -2, 4, 4, cor);
    elipse(ctx, 8, -3, 1, 1, "#272e23");
    ctx.restore();
}

function desenharLagarta(ctx, x, y, tempo) {
    for (let segmento = 4; segmento >= 0; segmento--) {
        const ondulacao = Math.sin(tempo * 7 - segmento * 0.7) * 2;
        elipse(ctx, x - segmento * 6, y + ondulacao, 5, 5, segmento % 2 ? "#a98656" : "#c5ac70");
    }
    elipse(ctx, x + 2, y - 1, 1, 1, "#423522");
}

export function criarNovosBugs({ largura, altura }) {
    const grupos = [];
    let quantidade = 0;
    const amplitude = Math.min(64, largura * 0.19);
    const raioLagarta = Math.min(32, largura * 0.12, altura * 0.12);

    function adicionar(especie) {
        grupos.push({
            especie,
            x: largura * (0.32 + Math.random() * 0.36),
            y: altura * (0.3 + Math.random() * 0.4),
            tempo: 0,
            cascas: [],
            primeiroGrilo: Math.random() < 0.5 ? 0 : 1,
        });
        quantidade += custoNovoBug(especie);
    }

    function atualizar(delta) {
        for (const grupo of grupos) {
            const anterior = grupo.tempo;
            grupo.tempo += delta;

            if (grupo.especie === "memoria"
                && Math.floor(anterior / 0.7) !== Math.floor(grupo.tempo / 0.7)
                && grupo.cascas.length < LIMITE_CASCAS) {
                const angulo = grupo.tempo * 0.84;
                grupo.cascas.push({
                    x: grupo.x + Math.cos(angulo) * raioLagarta + Math.cos(angulo * 2.6) * 15,
                    y: grupo.y + Math.sin(angulo) * raioLagarta + Math.sin(angulo * 2.6) * 12,
                });
            }
        }
    }

    function desenhar(ctx) {
        ctx.save();

        for (const grupo of grupos) {
            const { especie, x, y, tempo } = grupo;

            if (especie === "corrida") {
                const fase = tempo % 4;
                const primeiro = grupo.primeiroGrilo;
                const folha = fase < 0.85 ? "#425347"
                    : CORES_GRILOS[fase < 1.65 ? primeiro : 1 - primeiro];

                elipse(ctx, x, y, 19, 7, folha);
                ctx.strokeStyle = "#4e6148";
                ctx.beginPath();
                ctx.moveTo(x - 15, y);
                ctx.lineTo(x + 15, y);
                ctx.stroke();

                for (let indice = 0; indice < 2; indice++) {
                    const chegada = indice === primeiro ? 0.85 : 1.65;
                    const lado = indice === 0 ? 1 : -1;
                    const ida = Math.min(1, fase / chegada);
                    const volta = Math.min(1, Math.max(0, (fase - chegada - 0.25) / 0.7));
                    const alturaSalto = Math.sin(ida * Math.PI) * 23
                        + Math.sin(volta * Math.PI) * 17;

                    desenharGrilo(
                        ctx,
                        x - lado * amplitude * (1 - ida + volta),
                        y - alturaSalto,
                        CORES_GRILOS[indice],
                        volta > 0 ? -lado : lado,
                    );
                }
            } else if (especie === "memoria") {
                for (const casca of grupo.cascas) {
                    elipse(ctx, casca.x, casca.y, 5, 3, "#786849");
                }

                const angulo = tempo * 0.84;
                desenharLagarta(ctx, x + Math.cos(angulo) * raioLagarta,
                    y + Math.sin(angulo) * raioLagarta, tempo);
            }
        }

        ctx.restore();
    }

    function limpar() {
        grupos.length = 0;
        quantidade = 0;
    }

    return { adicionar, atualizar, desenhar, limpar, get quantidade() { return quantidade; } };
}
