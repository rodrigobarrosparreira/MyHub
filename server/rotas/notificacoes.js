// Rotas das notificações push: o app registra o aparelho e pode pedir um
// envio de teste ou os avisos de hoje na hora (para demonstração).

import { ErroHttp, lerCorpo, responderJson, responderSemConteudo } from "../http.js";
import * as dispositivos from "../repositorios/dispositivos.js";
import { enviarParaTodos, pushConfigurado } from "../push/notificador.js";
import { enviarAvisosDoDia } from "../push/agendador.js";

const PLATAFORMAS = ["android", "ios"];

function lerToken(corpo) {
    const token = corpo.token;

    if (typeof token !== "string" || token.trim() === "" || token.length > 4096) {
        throw new ErroHttp(400, 'O campo "token" deve ser o token do aparelho (texto).');
    }

    return token.trim();
}

function exigirPushPronto() {
    if (!pushConfigurado()) {
        throw new ErroHttp(
            503,
            "As notificações push não estão configuradas no servidor (defina FIREBASE_SERVICE_ACCOUNT no server/.env)."
        );
    }

    if (dispositivos.contarDispositivos() === 0) {
        throw new ErroHttp(409, "Nenhum aparelho registrado. Ative as notificações no app primeiro.");
    }
}

export const rotasDeNotificacoes = [
    {
        metodo: "GET",
        padrao: /^\/api\/notificacoes$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, {
                configurado: pushConfigurado(),
                dispositivos: dispositivos.contarDispositivos(),
            });
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/dispositivos$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);
            const plataforma = corpo.plataforma;

            if (!PLATAFORMAS.includes(plataforma)) {
                throw new ErroHttp(400, 'O campo "plataforma" deve ser "android" ou "ios".');
            }

            dispositivos.registrarDispositivo(lerToken(corpo), plataforma);
            responderJson(resposta, 201, { registrado: true, configurado: pushConfigurado() });
        },
    },
    {
        // DELETE com corpo de propósito: o token não vai na URL, que aparece
        // no log do servidor.
        metodo: "DELETE",
        padrao: /^\/api\/dispositivos$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);

            dispositivos.removerDispositivo(lerToken(corpo));
            responderSemConteudo(resposta);
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/notificacoes\/teste$/,
        async acao(requisicao, resposta) {
            exigirPushPronto();

            const envio = await enviarParaTodos({
                titulo: "MyHub",
                texto: "Notificação de teste: o push está funcionando.",
                destino: { tela: "Profile", params: {} },
            });

            responderJson(resposta, 200, envio);
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/notificacoes\/avisos-do-dia$/,
        async acao(requisicao, resposta) {
            exigirPushPronto();
            responderJson(resposta, 200, await enviarAvisosDoDia({ forcar: true }));
        },
    },
];
