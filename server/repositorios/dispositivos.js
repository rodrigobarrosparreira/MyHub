// Aparelhos registrados para receber notificações push e controle dos avisos
// já enviados.

import { banco } from "../db.js";

/** Registra (ou atualiza) o token de um aparelho. */
export function registrarDispositivo(token, plataforma) {
    const agora = new Date().toISOString();

    banco
        .prepare(
            `INSERT INTO dispositivos (token, plataforma, criado_em, atualizado_em)
             VALUES (?, ?, ?, ?)
             ON CONFLICT (token) DO UPDATE SET plataforma = excluded.plataforma,
                                               atualizado_em = excluded.atualizado_em`
        )
        .run(token, plataforma, agora, agora);
}

/** Remove o aparelho. Devolve true se ele existia. */
export function removerDispositivo(token) {
    return banco.prepare("DELETE FROM dispositivos WHERE token = ?").run(token).changes > 0;
}

export function listarTokens() {
    return banco
        .prepare("SELECT token FROM dispositivos ORDER BY criado_em")
        .all()
        .map((linha) => linha.token);
}

export function contarDispositivos() {
    return banco.prepare("SELECT COUNT(*) AS total FROM dispositivos").get().total;
}

export function avisoJaEnviado(chave) {
    return banco.prepare("SELECT 1 FROM avisos_enviados WHERE chave = ?").get(chave) !== undefined;
}

export function marcarAvisoEnviado(chave) {
    banco
        .prepare("INSERT OR IGNORE INTO avisos_enviados (chave, enviado_em) VALUES (?, ?)")
        .run(chave, new Date().toISOString());
}
