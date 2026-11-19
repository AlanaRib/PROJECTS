const INTERVALO_ENTRE_INVERSOES = 0.3;
const ALCANCE_DO_FIO = 6;
export const ESPACO_NA_FILA = 27;
export const DURACAO_DA_LACUNA = 1.4;
export const DURACAO_DO_NAN = 2.3;
export const DURACAO_DO_BRILHO = 0.65;

function estaoEmContato(primeira, segunda, margem = 0) {
    const distanciaX = primeira.x - segunda.x;
    const distanciaY = primeira.y - segunda.y;
    const alcance = primeira.raio + segunda.raio + margem;

    return distanciaX ** 2 + distanciaY ** 2 <= alcance ** 2;
}

function atualizarBesouro(besouro, fantasmas, aranhas, delta) {
    besouro.tempoAteNovaInversao = Math.max(
        0,
        (besouro.tempoAteNovaInversao ?? 0) - delta,
    );

    const encontrouFantasma = fantasmas.some((fantasma) => estaoEmContato(besouro, fantasma));
    const encontrouAranha = aranhas.some((aranha) => estaoEmContato(besouro, aranha));
    const novoEncontro =
        (encontrouFantasma && !besouro.emContatoComFantasma) ||
        (encontrouAranha && !besouro.emContatoComAranha);

    if (novoEncontro && besouro.tempoAteNovaInversao === 0) {
        besouro.sentido *= -1;
        besouro.tempoAteNovaInversao = INTERVALO_ENTRE_INVERSOES;
    }

    besouro.emContatoComFantasma = encontrouFantasma;
    besouro.emContatoComAranha = encontrouAranha;
}

function pertoDoSegmento(x, y, inicio, fim) {
    const dx = fim.x - inicio.x;
    const dy = fim.y - inicio.y;
    const comprimentoQuadrado = dx ** 2 + dy ** 2;
    const projecao = comprimentoQuadrado === 0
        ? 0
        : ((x - inicio.x) * dx + (y - inicio.y) * dy) / comprimentoQuadrado;
    const posicao = Math.max(0, Math.min(1, projecao));

    return (x - inicio.x - dx * posicao) ** 2
        + (y - inicio.y - dy * posicao) ** 2 <= ALCANCE_DO_FIO ** 2;
}

function cruzamentoComFio(x, y, aranhas) {
    for (const aranha of aranhas) {
        let fim = aranha;

        for (let indice = aranha.rastro.length - 1; indice >= 0; indice--) {
            const inicio = aranha.rastro[indice];

            if (pertoDoSegmento(x, y, inicio, fim)) {
                return { aranha, inicio, fim: { x: fim.x, y: fim.y } };
            }

            fim = inicio;
        }
    }

    return null;
}

function atualizarFormigas(fila, fantasmas, aranhas, delta) {
    fila.tempoLacuna = Math.max(0, (fila.tempoLacuna ?? 0) - delta);
    fila.tempoNaN = Math.max(0, (fila.tempoNaN ?? 0) - delta);

    const tocouMariposa = fantasmas.some((fantasma) => estaoEmContato(fila, fantasma));
    if (tocouMariposa && !fila.emContatoComMariposa && fila.tempoLacuna === 0) {
        fila.tempoLacuna = DURACAO_DA_LACUNA;
    }
    fila.emContatoComMariposa = tocouMariposa;

    const angulo = Math.atan2(fila.velocidadeY, fila.velocidadeX);
    const liderX = fila.x + Math.cos(angulo) * ESPACO_NA_FILA;
    const liderY = fila.y + Math.sin(angulo) * ESPACO_NA_FILA;
    const tocouFio = Boolean(cruzamentoComFio(liderX, liderY, aranhas));

    if (tocouFio && !fila.emContatoComFio && fila.tempoNaN === 0) {
        fila.tempoNaN = DURACAO_DO_NAN;
    }
    fila.emContatoComFio = tocouFio;
}

export function aplicarInteracoes(criaturas, delta) {
    const fantasmas = criaturas.filter((criatura) => criatura.especie === "fantasma");
    const aranhas = criaturas.filter((criatura) => criatura.especie === "nan");
    const filas = criaturas.filter((criatura) => criatura.especie === "indice");

    for (const aranha of aranhas) {
        aranha.tempoBrilho = Math.max(0, (aranha.tempoBrilho ?? 0) - delta);
    }

    for (const fila of filas) {
        atualizarFormigas(fila, fantasmas, aranhas, delta);
    }

    const filaTodaRoxa = filas.some(
        (fila) => fila.tempoNaN > 0 && DURACAO_DO_NAN - fila.tempoNaN >= 0.6,
    );

    for (const besouro of criaturas) {
        if (besouro.especie !== "loop") continue;

        atualizarBesouro(besouro, fantasmas, aranhas, delta);
        const cruzamento = cruzamentoComFio(besouro.x, besouro.y, aranhas);

        if (cruzamento && !besouro.emContatoComFio && filaTodaRoxa) {
            const { aranha, inicio, fim } = cruzamento;
            aranha.trechoIluminado = { inicio, fim };
            aranha.tempoBrilho = DURACAO_DO_BRILHO;
        }

        besouro.emContatoComFio = Boolean(cruzamento);
    }
}
