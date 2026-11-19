import { criarCriatura, atualizarCriatura } from "./CRIATURAS/especies.js";
import { aplicarInteracoes } from "./interacoes.js";

export function criarTerrario(limites, limitePopulacao) {
    const criaturas = [];

    function adicionar(especie) {
        if (criaturas.length >= limitePopulacao) {
            return;
        }

        const criatura = criarCriatura(especie, limites);

        if (criatura) {
            criaturas.push(criatura);
        }
    }

    function atualizar(delta) {
        for (const criatura of criaturas) {
            atualizarCriatura(criatura, delta, limites);
        }

        aplicarInteracoes(criaturas, delta);
    }

    function limpar() {
        criaturas.length = 0;
    }

    return { criaturas, adicionar, atualizar, limpar };
}
