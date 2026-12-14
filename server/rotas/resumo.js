// Rota usada pela tela inicial do aplicativo: junta, numa resposta só, o
// panorama das áreas (treino, lembretes e finanças do mês).

import { responderJson } from "../http.js";
import { contarExercicios, ultimoRegistro } from "../repositorios/exercicios.js";
import { contarPendentes, proximoLembrete } from "../repositorios/lembretes.js";
import { gastosDoMes, obterRenda } from "../repositorios/financas.js";

/** Mês "AAAA-MM" de hoje no fuso do servidor. */
function mesAtual() {
    const hoje = new Date();

    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
}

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
                financas: {
                    gastosDoMes: gastosDoMes(mesAtual()),
                    rendaMensal: obterRenda().valorMensal,
                },
            });
        },
    },
];
