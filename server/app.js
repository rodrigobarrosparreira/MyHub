// Roteamento da API, separado de index.js para poder ser testado sem abrir
// porta fixa: os testes criam o servidor em uma porta aleatória.

import { ErroHttp, responderJson } from "./http.js";
import { aplicarCabecalhosDeSeguranca, exigirToken } from "./seguranca.js";
import { rotasDeExercicios } from "./rotas/exercicios.js";
import { rotasDeFinancas } from "./rotas/financas.js";
import { rotasDeLembretes } from "./rotas/lembretes.js";
import { rotasDeResumo } from "./rotas/resumo.js";
import { rotasDeNotificacoes } from "./rotas/notificacoes.js";

const rotas = [
    {
        metodo: "GET",
        padrao: /^\/api\/health$/,
        // Pública de propósito: serve para o app testar se o servidor está no ar
        // e não devolve nenhum dado do usuário.
        publica: true,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, { status: "ok", horario: new Date().toISOString() });
        },
    },
    ...rotasDeResumo,
    ...rotasDeExercicios,
    ...rotasDeLembretes,
    ...rotasDeFinancas,
    ...rotasDeNotificacoes,
];

export function procurarRota(metodo, caminho) {
    let caminhoExiste = false;

    for (const rota of rotas) {
        const encontrado = rota.padrao.exec(caminho);

        if (encontrado === null) {
            continue;
        }

        caminhoExiste = true;

        if (rota.metodo === metodo) {
            return { rota, parametros: encontrado.slice(1).map(decodeURIComponent) };
        }
    }

    if (caminhoExiste) {
        throw new ErroHttp(405, "Método não permitido para este endereço.");
    }

    throw new ErroHttp(404, "Endereço não encontrado.");
}

/**
 * Cria a função que atende cada requisição.
 *
 * @param {{ token: string | null, origemCors: string, https: boolean, registrar?: (linha: string) => void }} opcoes
 */
export function criarAplicacao({ token, origemCors, https, registrar = console.log }) {
    return async function atender(requisicao, resposta) {
        aplicarCabecalhosDeSeguranca(resposta, { origemCors, https });

        if (requisicao.method === "OPTIONS") {
            resposta.writeHead(204);
            resposta.end();
            return;
        }

        // Só o caminho entra no log — nunca a query string nem os cabeçalhos,
        // onde poderia estar o token.
        const caminho =
            new URL(requisicao.url, "http://localhost").pathname.replace(/\/+$/, "") || "/";

        try {
            const { rota, parametros } = procurarRota(requisicao.method, caminho);

            if (!rota.publica) {
                exigirToken(requisicao, token);
            }

            await rota.acao(requisicao, resposta, parametros);

            registrar(`${requisicao.method} ${caminho} -> ${resposta.statusCode}`);
        } catch (erro) {
            const status = erro instanceof ErroHttp ? erro.status : 500;
            const mensagem =
                erro instanceof ErroHttp ? erro.message : "Erro inesperado no servidor.";

            // Detalhes de erro interno ficam só no terminal do servidor; o
            // cliente recebe uma mensagem genérica (sem stack trace).
            if (status === 500) {
                console.error(`${requisicao.method} ${caminho} -> 500`, erro);
            } else {
                registrar(`${requisicao.method} ${caminho} -> ${status} (${mensagem})`);
            }

            if (status === 401) {
                resposta.setHeader("WWW-Authenticate", 'Bearer realm="myhub"');
            }

            if (!resposta.headersSent) {
                responderJson(resposta, status, { erro: mensagem });
            } else {
                resposta.end();
            }
        }
    };
}
