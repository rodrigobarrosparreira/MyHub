// Segurança das requisições: token de acesso e cabeçalhos de resposta.

import { createHash, timingSafeEqual } from "node:crypto";
import { ErroHttp } from "./http.js";

/** Extrai o token de um cabeçalho "Authorization: Bearer <token>". */
export function extrairBearer(cabecalho) {
    if (typeof cabecalho !== "string") {
        return null;
    }

    const encontrado = /^Bearer\s+(\S+)\s*$/i.exec(cabecalho);

    return encontrado === null ? null : encontrado[1];
}

function resumo(texto) {
    return createHash("sha256").update(texto, "utf8").digest();
}

/**
 * Compara o token recebido com o esperado em tempo constante.
 *
 * Uma comparação com `===` termina no primeiro caractere diferente, e o tempo
 * de resposta acabaria revelando quantos caracteres o atacante acertou. Os dois
 * lados viram um hash SHA-256 (mesmo tamanho) e são comparados com
 * `timingSafeEqual`.
 */
export function tokenConfere(recebido, esperado) {
    if (typeof recebido !== "string" || typeof esperado !== "string") {
        return false;
    }

    return timingSafeEqual(resumo(recebido), resumo(esperado));
}

/**
 * Lança 401 se o servidor exige token e a requisição não trouxe o correto.
 * Quando `tokenEsperado` é null, o servidor está em modo aberto (desenvolvimento).
 */
export function exigirToken(requisicao, tokenEsperado) {
    if (tokenEsperado === null) {
        return;
    }

    const recebido = extrairBearer(requisicao.headers.authorization);

    if (!tokenConfere(recebido, tokenEsperado)) {
        throw new ErroHttp(401, "Token de acesso ausente ou inválido.");
    }
}

/** Cabeçalhos aplicados a toda resposta. */
export function aplicarCabecalhosDeSeguranca(resposta, { origemCors, https }) {
    resposta.setHeader("Access-Control-Allow-Origin", origemCors);
    resposta.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    resposta.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    // O navegador não tenta "adivinhar" o tipo do conteúdo.
    resposta.setHeader("X-Content-Type-Options", "nosniff");
    // A API não deve ser embutida em páginas de terceiros.
    resposta.setHeader("X-Frame-Options", "DENY");
    // Respostas com dados do usuário não ficam guardadas em cache intermediário.
    resposta.setHeader("Cache-Control", "no-store");
    resposta.setHeader("Referrer-Policy", "no-referrer");

    if (https) {
        // Depois do primeiro acesso, o cliente só fala com este host por HTTPS.
        resposta.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
}
