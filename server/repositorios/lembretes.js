// Acesso ao banco para os lembretes.

import { randomUUID } from "node:crypto";
import { banco } from "../db.js";

function converter(linha) {
    return {
        id: linha.id,
        titulo: linha.titulo,
        texto: linha.texto,
        quando: linha.quando,
        concluido: linha.concluido === 1,
        notificacaoId: linha.notificacao_id,
    };
}

const COLUNAS = "id, titulo, texto, quando, concluido, notificacao_id";

export function listarLembretes() {
    return banco
        .prepare(`SELECT ${COLUNAS} FROM lembretes ORDER BY quando`)
        .all()
        .map(converter);
}

export function obterLembrete(id) {
    const linha = banco.prepare(`SELECT ${COLUNAS} FROM lembretes WHERE id = ?`).get(id);

    return linha === undefined ? null : converter(linha);
}

export function criarLembrete(dados) {
    const id = randomUUID();

    banco
        .prepare(
            `INSERT INTO lembretes (id, titulo, texto, quando, concluido, notificacao_id, criado_em)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
            id,
            dados.titulo,
            dados.texto,
            dados.quando,
            dados.concluido ? 1 : 0,
            dados.notificacaoId,
            new Date().toISOString()
        );

    return obterLembrete(id);
}

export function atualizarLembrete(id, dados) {
    const resultado = banco
        .prepare(
            `UPDATE lembretes
             SET titulo = ?, texto = ?, quando = ?, concluido = ?, notificacao_id = ?
             WHERE id = ?`
        )
        .run(
            dados.titulo,
            dados.texto,
            dados.quando,
            dados.concluido ? 1 : 0,
            dados.notificacaoId,
            id
        );

    if (resultado.changes === 0) {
        return null;
    }

    return obterLembrete(id);
}

export function removerLembrete(id) {
    const resultado = banco.prepare("DELETE FROM lembretes WHERE id = ?").run(id);

    return resultado.changes > 0;
}

export function contarPendentes() {
    return banco
        .prepare("SELECT COUNT(*) AS total FROM lembretes WHERE concluido = 0")
        .get().total;
}

export function proximoLembrete(agoraIso) {
    const linha = banco
        .prepare(
            `SELECT ${COLUNAS}
             FROM lembretes
             WHERE concluido = 0 AND quando >= ?
             ORDER BY quando
             LIMIT 1`
        )
        .get(agoraIso);

    return linha === undefined ? null : converter(linha);
}
