// Rotas dos lembretes.

import { ErroHttp, lerCorpo, responderJson, responderSemConteudo } from "../http.js";
import { booleano, dataIso, textoObrigatorio, textoOpcional, textoOuNulo } from "../validacao.js";
import * as repositorio from "../repositorios/lembretes.js";

export const rotasDeLembretes = [
    {
        metodo: "GET",
        padrao: /^\/api\/lembretes$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.listarLembretes());
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/lembretes$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);

            const dados = {
                titulo: textoObrigatorio(corpo.titulo, "título", 80),
                texto: textoOpcional(corpo.texto, "detalhes", 500),
                quando: dataIso(corpo.quando, "quando"),
                concluido: false,
                notificacaoId: textoOuNulo(corpo.notificacaoId, "notificacaoId"),
            };

            if (new Date(dados.quando).getTime() <= Date.now()) {
                throw new ErroHttp(400, "A data do lembrete precisa estar no futuro.");
            }

            responderJson(resposta, 201, repositorio.criarLembrete(dados));
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/lembretes\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            const atual = repositorio.obterLembrete(id);

            if (atual === null) {
                throw new ErroHttp(404, "Lembrete não encontrado.");
            }

            const corpo = await lerCorpo(requisicao);

            // Atualização parcial: o que não vier no corpo continua como está.
            const dados = {
                titulo:
                    corpo.titulo === undefined
                        ? atual.titulo
                        : textoObrigatorio(corpo.titulo, "título", 80),
                texto:
                    corpo.texto === undefined
                        ? atual.texto
                        : textoOpcional(corpo.texto, "detalhes", 500),
                quando:
                    corpo.quando === undefined ? atual.quando : dataIso(corpo.quando, "quando"),
                concluido:
                    corpo.concluido === undefined
                        ? atual.concluido
                        : booleano(corpo.concluido, "concluido"),
                notificacaoId:
                    corpo.notificacaoId === undefined
                        ? atual.notificacaoId
                        : textoOuNulo(corpo.notificacaoId, "notificacaoId"),
            };

            responderJson(resposta, 200, repositorio.atualizarLembrete(id, dados));
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/lembretes\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            if (!repositorio.removerLembrete(id)) {
                throw new ErroHttp(404, "Lembrete não encontrado.");
            }

            responderSemConteudo(resposta);
        },
    },
];
