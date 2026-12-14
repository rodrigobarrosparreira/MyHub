// Rotas de exercícios e dos registros de treino de cada exercício.

import { ErroHttp, lerCorpo, responderJson, responderSemConteudo } from "../http.js";
import { dataIso, inteiroPositivo, numeroPositivo, textoObrigatorio } from "../validacao.js";
import * as repositorio from "../repositorios/exercicios.js";

function lerDadosDoRegistro(corpo) {
    return {
        data: corpo.data === undefined ? new Date().toISOString() : dataIso(corpo.data, "data"),
        peso: numeroPositivo(corpo.peso, "peso", 1000),
        series: inteiroPositivo(corpo.series, "séries", 100),
        repeticoes: inteiroPositivo(corpo.repeticoes, "repetições", 1000),
    };
}

function garantirExercicio(id) {
    if (!repositorio.existeExercicio(id)) {
        throw new ErroHttp(404, "Exercício não encontrado.");
    }
}

export const rotasDeExercicios = [
    {
        metodo: "GET",
        padrao: /^\/api\/exercicios$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.listarExercicios());
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/exercicios$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);
            const nome = textoObrigatorio(corpo.nome, "nome", 80);

            responderJson(resposta, 201, repositorio.criarExercicio(nome));
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/exercicios\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            const exercicio = repositorio.obterExercicio(id);

            if (exercicio === null) {
                throw new ErroHttp(404, "Exercício não encontrado.");
            }

            responderJson(resposta, 200, exercicio);
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/exercicios\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            const corpo = await lerCorpo(requisicao);
            const nome = textoObrigatorio(corpo.nome, "nome", 80);
            const exercicio = repositorio.renomearExercicio(id, nome);

            if (exercicio === null) {
                throw new ErroHttp(404, "Exercício não encontrado.");
            }

            responderJson(resposta, 200, exercicio);
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/exercicios\/([^/]+)\/dias$/,
        async acao(requisicao, resposta, [id]) {
            const corpo = await lerCorpo(requisicao);
            const dias = corpo.diasDaSemana;

            if (
                !Array.isArray(dias) ||
                dias.length > 7 ||
                dias.some((dia) => !Number.isInteger(dia) || dia < 0 || dia > 6) ||
                new Set(dias).size !== dias.length
            ) {
                throw new ErroHttp(
                    400,
                    'O campo "diasDaSemana" deve ser uma lista de dias de 0 (domingo) a 6 (sábado), sem repetir.'
                );
            }

            const exercicio = repositorio.definirDiasDaSemana(id, dias);

            if (exercicio === null) {
                throw new ErroHttp(404, "Exercício não encontrado.");
            }

            responderJson(resposta, 200, exercicio);
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/exercicios\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            if (!repositorio.removerExercicio(id)) {
                throw new ErroHttp(404, "Exercício não encontrado.");
            }

            responderSemConteudo(resposta);
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/exercicios\/([^/]+)\/registros$/,
        async acao(requisicao, resposta, [exercicioId]) {
            garantirExercicio(exercicioId);

            const corpo = await lerCorpo(requisicao);
            const dados = lerDadosDoRegistro(corpo);

            responderJson(resposta, 201, repositorio.criarRegistro(exercicioId, dados));
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/exercicios\/([^/]+)\/registros\/([^/]+)$/,
        async acao(requisicao, resposta, [exercicioId, registroId]) {
            garantirExercicio(exercicioId);

            const atual = repositorio.obterRegistro(exercicioId, registroId);

            if (atual === null) {
                throw new ErroHttp(404, "Registro não encontrado.");
            }

            const corpo = await lerCorpo(requisicao);
            const dados = lerDadosDoRegistro({ data: atual.data, ...corpo });

            responderJson(
                resposta,
                200,
                repositorio.atualizarRegistro(exercicioId, registroId, dados)
            );
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/exercicios\/([^/]+)\/registros\/([^/]+)$/,
        async acao(requisicao, resposta, [exercicioId, registroId]) {
            garantirExercicio(exercicioId);

            if (!repositorio.removerRegistro(exercicioId, registroId)) {
                throw new ErroHttp(404, "Registro não encontrado.");
            }

            responderSemConteudo(resposta);
        },
    },
];
