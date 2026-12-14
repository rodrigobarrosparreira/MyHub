// Tarefa em segundo plano do servidor: de tempos em tempos, monta os avisos
// do dia e manda por push os que ainda não foram enviados.
//
// Fica no servidor (e não no celular) de propósito: o Android suspende apps
// em segundo plano, e o servidor está sempre ligado. O celular só acorda
// quando o aviso chega.

import { avisosDoDia } from "./avisos.js";
import { enviarParaTodos, pushConfigurado } from "./notificador.js";
import * as dispositivos from "../repositorios/dispositivos.js";
import { listarExercicios } from "../repositorios/exercicios.js";
import { listarContas, obterRenda } from "../repositorios/financas.js";

/**
 * Envia os avisos de hoje. Com `forcar`, reenvia mesmo os já enviados (usado
 * pelo botão "Enviar avisos de hoje" do app, para demonstração).
 */
export async function enviarAvisosDoDia({ agora = new Date(), forcar = false } = {}) {
    const avisos = avisosDoDia(agora, {
        contas: listarContas(),
        renda: obterRenda(),
        exercicios: listarExercicios(),
    });
    const resultado = { avisos: avisos.length, enviados: 0, falhas: 0 };

    if (!pushConfigurado() || dispositivos.contarDispositivos() === 0) {
        return resultado;
    }

    for (const aviso of avisos) {
        if (!forcar && dispositivos.avisoJaEnviado(aviso.chave)) {
            continue;
        }

        const envio = await enviarParaTodos(aviso);

        resultado.enviados += envio.enviados;
        resultado.falhas += envio.falhas;

        // Só conta como enviado se chegou em pelo menos um aparelho; senão,
        // tenta de novo na próxima rodada.
        if (envio.enviados > 0) {
            dispositivos.marcarAvisoEnviado(aviso.chave);
        }
    }

    return resultado;
}

/**
 * Roda `enviarAvisosDoDia` a cada `intervaloMs`, a partir de `horaMinima`
 * (antes disso ninguém quer ser acordado por um aviso de conta).
 * Devolve a função que para o agendador.
 */
export function iniciarAgendador({ intervaloMs = 15 * 60 * 1000, horaMinima = 8, agora = () => new Date() } = {}) {
    let rodando = false;

    async function rodada() {
        if (rodando || agora().getHours() < horaMinima) {
            return;
        }

        rodando = true;

        try {
            const { enviados } = await enviarAvisosDoDia({ agora: agora() });

            if (enviados > 0) {
                console.log(`Avisos do dia: ${enviados} notificação(ões) enviada(s).`);
            }
        } catch (erro) {
            console.error("Falha ao enviar os avisos do dia:", erro);
        } finally {
            rodando = false;
        }
    }

    const relogio = setInterval(rodada, intervaloMs);

    // Não impede o processo de terminar (ex.: Ctrl+C).
    relogio.unref();
    rodada();

    return () => clearInterval(relogio);
}
