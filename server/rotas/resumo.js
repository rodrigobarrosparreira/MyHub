// Rota usada pela tela inicial do aplicativo: junta, numa resposta só, o
// panorama das duas áreas (treino e lembretes).

import { responderJson } from "../http.js";
import { contarExercicios, ultimoRegistro } from "../repositorios/exercicios.js";
import { contarPendentes, proximoLembrete } from "../repositorios/lembretes.js";

export const rotasDeResumo = [
    {
        metodo: "GET",
        padrao: /^\/api\/resumo$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, {
                totalExercicios: contarExercicios(),
                ultimoRegistro: ultimoRegistro(),
                lembretesPendentes: contarPendentes(),
                proximoLembrete: proximoLembrete(new Date().toISOString()),
            });
        },
    },
];
