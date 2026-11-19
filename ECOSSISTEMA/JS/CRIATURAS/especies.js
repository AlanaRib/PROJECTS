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
