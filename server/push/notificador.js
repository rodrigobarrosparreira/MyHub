// Envia um aviso para todos os aparelhos registrados.
//
// O "cliente" é quem fala com o serviço de push (o FCM em produção, um falso
// nos testes). Sem cliente configurado, o servidor continua funcionando
// normalmente e só responde que o push não está ativo.

import * as dispositivos from "../repositorios/dispositivos.js";

let cliente = null;

/** Define o cliente de push (null = push desligado). */
export function configurarPush(novoCliente) {
    cliente = novoCliente;
}

export function pushConfigurado() {
    return cliente !== null;
}

/**
 * Envia o aviso para cada aparelho. Tokens que o serviço diz não existirem
 * mais são apagados, para não tentar de novo.
 *
 * @returns {Promise<{ enviados: number, falhas: number, removidos: number }>}
 */
export async function enviarParaTodos(aviso) {
    const resultado = { enviados: 0, falhas: 0, removidos: 0 };

    if (cliente === null) {
        return resultado;
    }

    for (const token of dispositivos.listarTokens()) {
        const envio = await cliente.enviar(token, aviso);

        if (envio.ok) {
            resultado.enviados += 1;
            continue;
        }

        resultado.falhas += 1;

        if (envio.invalido) {
            dispositivos.removerDispositivo(token);
            resultado.removidos += 1;
        } else {
            // Só o motivo vai para o log, nunca o token do aparelho.
            console.error(`Push não enviado: ${envio.erro}`);
        }
    }

    return resultado;
}
