import { ESPACO_NA_FILA, DURACAO_DA_LACUNA, DURACAO_DO_NAN, DURACAO_DO_BRILHO } from "./interacoes.js";

const PATAS_E_ANTENAS_BESOURO = new Path2D(
    "M-2 -11 Q-3 -13 -5 -14 M2 -11 Q3 -13 5 -14 " +
    "M-7 -5 Q-10 -7 -11 -5 M7 -5 Q10 -7 11 -5 " +
    "M-8 0 Q-11 0 -12 3 M8 0 Q11 0 12 3 " +
    "M-7 5 Q-10 6 -10 9 M7 5 Q10 6 10 9",
);

const CASCO_BESOURO = new Path2D(
    "M0 -7 C-6 -7 -9 -4 -9 2 C-9 8 -5 12 0 12 " +
    "C5 12 9 8 9 2 C9 -4 6 -7 0 -7 Z",
);

const BRILHO_BESOURO = new Path2D("M-6 4 Q-8 -2 -3 -5");

const ASAS_TRASEIRAS_MARIPOSA = new Path2D(
    "M0 -1 C-5 -2 -12 2 -11 6 Q-10 12 -4 10 Q-1 9 0 5 " +
    "Q1 9 4 10 Q10 12 11 6 C12 2 5 -2 0 -1 Z",
);

const ASAS_MARIPOSA = new Path2D(
    "M0 -2 C-4 -6 -11 -11 -16 -10 Q-17 -8 -14 -2 " +
    "Q-9 6 -2 6 L0 3 L2 6 Q9 6 14 -2 Q17 -8 16 -10 C11 -11 4 -6 0 -2 Z",
);

const MARCAS_MARIPOSA = new Path2D(
    "M-13 -6 Q-8 -5 -4 1 M13 -6 Q8 -5 4 1 " +
    "M-11 0 Q-8 3 -5 3 M11 0 Q8 3 5 3",
);

const ANTENAS_MARIPOSA = new Path2D("M-1 -4 Q-2 -8 -5 -9 M1 -4 Q2 -8 5 -9");

function desenharLoop(ctx, criatura) {
    const {
        x, y, raio, centroX, centroY, raioOrbita, angulo, sentido, tempoAteNovaInversao,
    } = criatura;

    if (tempoAteNovaInversao > 0) {
        ctx.beginPath();
        ctx.arc(centroX, centroY, raioOrbita, angulo - sentido * 0.55, angulo, sentido < 0);
        ctx.strokeStyle = `rgb(202 144 106 / ${tempoAteNovaInversao * 2})`;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angulo + (sentido + 1) * Math.PI / 2);
    ctx.scale(raio / 14, raio / 14);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#ab8061";
    ctx.stroke(PATAS_E_ANTENAS_BESOURO);

    ctx.beginPath();
    ctx.ellipse(0, -7, 5.8, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#8c664c";
    ctx.fill();

    ctx.fillStyle = "#b78b57";
    ctx.fill(CASCO_BESOURO);
    ctx.strokeStyle = "#654832";
    ctx.stroke(CASCO_BESOURO);

    ctx.strokeStyle = "#e1b782";
    ctx.stroke(BRILHO_BESOURO);

    ctx.strokeStyle = "#654832";

    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 11);
    ctx.stroke();
    ctx.restore();
}

function desenharMariposa(ctx, { x, y, raio, opacidade }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(raio / 17, raio / 17);
    ctx.globalAlpha = opacidade;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "#625663";
    ctx.fillStyle = "#88788a";
    ctx.fill(ASAS_TRASEIRAS_MARIPOSA);
    ctx.stroke(ASAS_TRASEIRAS_MARIPOSA);

    ctx.fillStyle = "#b3a0aa";
    ctx.fill(ASAS_MARIPOSA);
    ctx.stroke(ASAS_MARIPOSA);
    ctx.stroke(ANTENAS_MARIPOSA);

    ctx.strokeStyle = "#dfcbd0";
    ctx.lineWidth = 0.85;
    ctx.stroke(MARCAS_MARIPOSA);

    ctx.beginPath();
    ctx.ellipse(0, 0, 2.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#5b4a59";
    ctx.fill();
    ctx.restore();
}

const PATAS_ARANHA = new Path2D(
    "M-3 -6 Q-6 -8 -7 -12 M3 -6 Q6 -8 7 -12 " +
    "M-4 -5 Q-8 -7 -11 -9 M4 -5 Q8 -7 11 -9 " +
    "M-4 -3 Q-9 -4 -12 -1 M4 -3 Q9 -4 12 -1 " +
    "M-4 -1 Q-9 0 -11 5 M4 -1 Q9 0 11 5",
);

const ABDOMEN_ARANHA = new Path2D(
    "M0 -1 C-6 -1 -8 4 -8 8 C-8 13 -4 16 0 16 C4 16 8 13 8 8 C8 4 6 -1 0 -1 Z",
);

const CEFALOTORAX_ARANHA = new Path2D(
    "M0 -10 C-3.5 -10 -5.5 -7 -5.5 -4 C-5.5 0 -3 2 0 2 C3 2 5.5 0 5.5 -4 C5.5 -7 3.5 -10 0 -10 Z",
);

const BRILHO_ARANHA = new Path2D("M-5 8 Q-5 3 -1 2 M-3 -5 Q-3 -7 -1 -8");

function desenharAranha(ctx, { x, y, velocidadeX, velocidadeY, rastro, tempoBrilho, trechoIluminado }) {
    ctx.save();
    ctx.strokeStyle = "#bcb0c0";
    ctx.lineWidth = 0.9;
    ctx.globalAlpha = 0.62;
    ctx.beginPath();
    for (const ponto of rastro) {
        ctx.lineTo(ponto.x, ponto.y);
    }
    ctx.lineTo(x, y);
    ctx.stroke();

    if (tempoBrilho > 0) {
        const { inicio, fim } = trechoIluminado;
        ctx.globalAlpha = tempoBrilho / DURACAO_DO_BRILHO;
        ctx.shadowColor = "#f2ba6e";
        ctx.shadowBlur = 8;
        ctx.strokeStyle = "#ffe0a4";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(inicio.x, inicio.y);
        ctx.lineTo(fim.x, fim.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    ctx.translate(x, y);
    ctx.rotate(Math.atan2(velocidadeY, velocidadeX) + Math.PI / 2);
    ctx.scale(0.88, 0.88);
    ctx.globalAlpha = 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#8e626f";
    ctx.stroke(PATAS_ARANHA);

    ctx.strokeStyle = "#432432";
    ctx.fillStyle = "#965569";
    ctx.fill(ABDOMEN_ARANHA);
    ctx.stroke(ABDOMEN_ARANHA);

    ctx.fillStyle = "#744252";
    ctx.fill(CEFALOTORAX_ARANHA);
    ctx.stroke(CEFALOTORAX_ARANHA);

    ctx.strokeStyle = "#c58c99";
    ctx.lineWidth = 0.9;
    ctx.stroke(BRILHO_ARANHA);
    ctx.restore();
}

const ABDOMEN_FORMIGA = new Path2D(
    "M-2 0 C-4 -4.5 -9 -5 -12 -2.5 C-14 0 -12 4 -8 4 C-5 4 -3 2 -2 0 Z",
);
const TORAX_FORMIGA = new Path2D(
    "M-3 0 Q-1 -1.2 0 -1.2 C0 -3.5 5 -3.5 6 0 C5 3.5 0 3.5 0 1.2 Q-1 1.2 -3 0 Z",
);
const CABECA_FORMIGA = new Path2D(
    "M5 0 C5 -3.5 10 -4.5 12 -2 C14 0 12 3.5 9 3.5 C7 3.5 5 2 5 0 Z",
);
const PATAS_E_ANTENAS_FORMIGA = new Path2D(
    "M0 -1 Q-2 -4 -6 -6 M2 -2 Q1 -5 -1 -7 M4 -2 Q6 -4 5 -7 " +
    "M0 1 Q-2 4 -6 6 M2 2 Q1 5 -1 7 M4 2 Q6 4 5 7 " +
    "M11 -2 Q13 -6 16 -4 M11 2 Q13 6 16 4",
);
const BRILHO_FORMIGA = new Path2D("M-11 -1 Q-8 -3 -5 -1.8 M7 -1 Q9 -2.3 11 -1.4");

function desenharFormiga(ctx, x, y, angulo, opacidade, contaminada) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angulo);
    ctx.scale(0.78, 0.78);
    ctx.globalAlpha = opacidade;
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = contaminada ? "#ae82cb" : "#728aa7";
    ctx.stroke(PATAS_E_ANTENAS_FORMIGA);

    ctx.strokeStyle = contaminada ? "#603c83" : "#455d7b";
    ctx.fillStyle = contaminada ? "#9a5bca" : "#53769d";
    ctx.fill(ABDOMEN_FORMIGA);
    ctx.stroke(ABDOMEN_FORMIGA);

    ctx.fillStyle = contaminada ? "#7945aa" : "#486789";
    ctx.fill(TORAX_FORMIGA);
    ctx.stroke(TORAX_FORMIGA);
    ctx.fill(CABECA_FORMIGA);
    ctx.stroke(CABECA_FORMIGA);

    ctx.strokeStyle = contaminada ? "#e4c1ff" : "#93acc7";
    ctx.lineWidth = 0.85;
    ctx.stroke(BRILHO_FORMIGA);
    ctx.restore();
}

function desenharFormigas(ctx, { x, y, velocidadeX, velocidadeY, idade, tempoLacuna = 0, tempoNaN = 0 }, largura, altura) {
    const angulo = Math.atan2(velocidadeY, velocidadeX);
    const fase = idade % 2.4;
    const progresso = Math.min(1, Math.max(0, (fase - 2) / 0.4));
    const passo = Math.sin(progresso * Math.PI) * 16;
    const direcaoX = Math.cos(angulo);
    const direcaoY = Math.sin(angulo);
    const espaco = ESPACO_NA_FILA;
    const margemX = Math.min(largura / 2, Math.abs(direcaoX) * (espaco + passo) + 11);
    const margemY = Math.min(altura / 2, Math.abs(direcaoY) * (espaco + passo) + 11);
    x = Math.max(margemX, Math.min(largura - margemX, x));
    y = Math.max(margemY, Math.min(altura - margemY, y));


    const tempoContaminada = DURACAO_DO_NAN - tempoNaN;
    const dispersao = tempoNaN > 0
        ? Math.sin(Math.PI * Math.max(0, (tempoContaminada - 0.6) / (DURACAO_DO_NAN - 0.6)))
        : 0;
    const lacuna = tempoLacuna / DURACAO_DA_LACUNA;
    const busca = Math.sin(Math.PI * lacuna) * 15;

    desenharFormiga(
        ctx,
        x - direcaoX * espaco + direcaoY * dispersao * 16,
        y - direcaoY * espaco - direcaoX * dispersao * 16,
        angulo - dispersao,
        0.9,
        tempoNaN > 0 && tempoContaminada >= 0.6,
    );

    const opacidadeDoMeio = 1 - Math.min(1, Math.sin(Math.PI * lacuna) * 2);
    if (opacidadeDoMeio > 0) {
        desenharFormiga(
            ctx,
            x - direcaoY * dispersao * 18,
            y + direcaoX * dispersao * 18,
            angulo + dispersao,
            0.96 * opacidadeDoMeio,
            tempoNaN > 0 && tempoContaminada >= 0.3,
        );
    }

    const liderX = x + direcaoX * (espaco - busca);
    const liderY = y + direcaoY * (espaco - busca);

    if (progresso > 0) {
        ctx.save();
        ctx.translate(liderX, liderY);
        ctx.rotate(angulo);
        ctx.strokeStyle = "#779acb";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(16, 0, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    desenharFormiga(
        ctx,
        liderX + direcaoX * (passo + dispersao * 14),
        liderY + direcaoY * (passo + dispersao * 14),
        angulo + Math.PI * Math.sin(Math.PI * lacuna),
        1 - Math.sin(progresso * Math.PI) * 0.6,
        tempoNaN > 0,
    );
}

export function criarRenderizador(canvas, { largura, altura }) {
    const ctx = canvas.getContext("2d");
    let criaturasVisiveis = [];

    function desenhar(criaturas) {
        criaturasVisiveis = criaturas;
        ctx.clearRect(0, 0, largura, altura);

        for (const criatura of criaturas) {
            if (criatura.especie === "loop") {
                desenharLoop(ctx, criatura);
            } else if (criatura.especie === "fantasma") {
                desenharMariposa(ctx, criatura);
            } else if (criatura.especie === "nan") {
                desenharAranha(ctx, criatura);
            } else if (criatura.especie === "indice") {
                desenharFormigas(ctx, criatura, largura, altura);
            }
        }
    }

    const observador = new ResizeObserver(([{ contentRect }]) => {
        const densidade = Math.min(window.devicePixelRatio || 1, 2);
        const pixelsX = Math.max(1, Math.round(contentRect.width * densidade));
        const pixelsY = Math.max(1, Math.round(contentRect.height * densidade));

        if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
            canvas.width = pixelsX;
            canvas.height = pixelsY;
        }

        ctx.setTransform(pixelsX / largura, 0, 0, pixelsY / altura, 0, 0);
        desenhar(criaturasVisiveis);
    });

    observador.observe(canvas);

    return { desenhar };
}
