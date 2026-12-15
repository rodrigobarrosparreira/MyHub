// Acesso ao banco para a sincronização com o Open Finance: a data a partir
// da qual as transações vêm do banco (e não mais do CSV) e a situação da
// última sincronização. Tudo fica na tabela `configuracoes`, em JSON.

import { banco } from "../db.js";
import { PREFIXO_DO_IDENTIFICADOR } from "../openfinance/converter.js";

const CHAVE_DO_INICIO = "openfinance_inicio";
const CHAVE_DA_SITUACAO = "openfinance_situacao";

function ler(chave) {
    const linha = banco.prepare("SELECT valor FROM configuracoes WHERE chave = ?").get(chave);

    if (linha === undefined) {
        return null;
    }

    try {
        return JSON.parse(linha.valor);
    } catch {
        return null;
    }
}

function salvar(chave, valor) {
    banco
        .prepare(
            `INSERT INTO configuracoes (chave, valor) VALUES (?, ?)
             ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`
        )
        .run(chave, JSON.stringify(valor));
}

/** { cartao: "AAAA-MM-DD", conta: "AAAA-MM-DD" } ou null (nunca sincronizou). */
export function obterInicio() {
    const inicio = ler(CHAVE_DO_INICIO);

    return inicio !== null && typeof inicio.cartao === "string" && typeof inicio.conta === "string" ? inicio : null;
}

export function salvarInicio(inicio) {
    salvar(CHAVE_DO_INICIO, { cartao: inicio.cartao, conta: inicio.conta });
}

/**
 * Data da transação mais recente de cada origem que NÃO veio do Open Finance
 * (ou seja, veio do CSV). null quando não há nenhuma.
 */
export function ultimaDataImportadaPorOrigem() {
    const linhas = banco
        .prepare(
            `SELECT origem, MAX(data) AS data FROM transacoes
             WHERE identificador NOT LIKE ?
             GROUP BY origem`
        )
        .all(`${PREFIXO_DO_IDENTIFICADOR}%`);
    const porOrigem = { cartao: null, conta: null };

    for (const linha of linhas) {
        porOrigem[linha.origem] = linha.data;
    }

    return porOrigem;
}

const SITUACAO_INICIAL = {
    ultimaTentativa: null,
    ultimoSucesso: null,
    importadas: 0,
    erro: null,
    // Por ID da conexão (item do Pluggy): nome, situação e último sucesso.
    itens: {},
};

export function obterSituacao() {
    const situacao = ler(CHAVE_DA_SITUACAO);

    if (situacao === null || typeof situacao !== "object") {
        return structuredClone(SITUACAO_INICIAL);
    }

    return { ...structuredClone(SITUACAO_INICIAL), ...situacao };
}

export function salvarSituacao(situacao) {
    salvar(CHAVE_DA_SITUACAO, situacao);
}
