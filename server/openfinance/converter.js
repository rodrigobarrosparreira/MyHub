// Converte uma transação do Pluggy (Open Finance) para o formato que o
// servidor grava, o mesmo das transações lidas do CSV (src/types/financas.ts).
//
// Convenções do Pluggy, verificadas no plano pessoal (Meu Pluggy):
//   - conta corrente: `amount` negativo = saiu dinheiro (igual ao extrato);
//   - cartão de crédito: `amount` positivo = compra, negativo = pagamento ou estorno
//     (igual à fatura). Aqui tudo vira a convenção do extrato: negativo = saída.
//
// Nada aqui acessa rede ou banco: é uma função pura, fácil de testar.

import { categoriaDoPluggyEhInterna, categoriaDoPluggyEhPagamentoDeFatura, categorizar, normalizar } from "./categorias.js";

/** Prefixo do identificador: separa o que veio do Open Finance do que veio do CSV. */
export const PREFIXO_DO_IDENTIFICADOR = "pluggy:";

/** Subtipos de conta do Pluggy que o app acompanha, e a origem de cada um. */
export const ORIGEM_POR_SUBTIPO = {
    CHECKING_ACCOUNT: "conta",
    CREDIT_CARD: "cartao",
};

const TAMANHO_MAXIMO_DA_DESCRICAO = 200;

/**
 * Tira da descrição dados de terceiros que o app não precisa guardar: CPF e
 * CNPJ (mesmo mascarados, como "•••.123.456-••") e dados bancários
 * ("Agência: 1 Conta: 2-3"). É a mesma intenção da leitura do extrato no app.
 */
export function limparDescricao(texto) {
    return String(texto ?? "")
        .replace(/\s*-?\s*(BANCO|BCO)\b.*?(AG[EÊ]NCIA|AG\.?)\s*:?.*$/i, "")
        .replace(/\s*-?\s*AG[EÊ]NCIA\s*:?.*$/i, "")
        .replace(/[•*\d]{2}\.?[•*\d]{3}\.?[•*\d]{3}\/?[•*\d]{4}-?[•*\d]{2}/g, "")
        .replace(/[•*\d]{3}\.[•*\d]{3}\.[•*\d]{3}-[•*\d]{2}/g, "")
        .replace(/\b\d{11}\b/g, "")
        .replace(/(\s*-\s*)+$/g, "")
        .replace(/^(\s*-\s*)+/g, "")
        .replace(/\s+-\s+-\s+/g, " - ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Entende a descrição de um lançamento da conta. Mesmas regras de
 * interpretarDescricaoDoExtrato (src/dominio/financas.ts), mais as dicas que o
 * Open Finance manda: o tipo da operação (PIX, TED, BOLETO...) e a categoria.
 *
 * `tipo` null significa "decide pelo sinal do valor".
 */
export function interpretarLancamentoDaConta(texto, { operacao = null, categoriaDoPluggy = null } = {}) {
    // O CSV separa as partes com " - "; o Open Finance do Nubank, com "|"
    // ("Transferência enviada pelo Pix|PIX Marketplace").
    const partes = String(texto ?? "")
        .split(/\s+-\s+|\s*\|\s*/)
        .map((parte) => parte.trim());
    const inicio = normalizar(partes[0]);
    const resto = partes.slice(1);
    const primeiroNome = resto[0] || partes[0];
    const tipoDaOperacao = normalizar(operacao).replace(/ /g, "_");

    if (inicio.startsWith("pagamento de fatura") || categoriaDoPluggyEhPagamentoDeFatura(categoriaDoPluggy)) {
        return { forma: "Fatura", descricao: "Pagamento da fatura", tipo: "interno" };
    }

    if (
        inicio.startsWith("aplicacao rdb") ||
        inicio.startsWith("resgate rdb") ||
        inicio.startsWith("dinheiro guardado") ||
        inicio.startsWith("dinheiro resgatado") ||
        tipoDaOperacao.startsWith("resgate_aplic") ||
        tipoDaOperacao.startsWith("aplicacao")
    ) {
        return { forma: "Caixinha", descricao: partes[0], tipo: "interno" };
    }

    if (inicio.startsWith("estorno") || inicio.startsWith("reembolso")) {
        return { forma: "Estorno", descricao: resto.join(" - ") || partes[0], tipo: "gasto" };
    }

    if (categoriaDoPluggyEhInterna(categoriaDoPluggy)) {
        return { forma: "Transferência", descricao: primeiroNome, tipo: "interno" };
    }

    if (inicio.startsWith("compra no debito") || tipoDaOperacao === "cartao") {
        return { forma: "Débito", descricao: inicio.startsWith("compra no debito") ? resto.join(" - ") || partes[0] : texto, tipo: null };
    }

    if (inicio.includes("pix") || tipoDaOperacao === "pix") {
        return { forma: "Pix", descricao: primeiroNome, tipo: null };
    }

    if (
        inicio.startsWith("transferencia") ||
        ["ted", "doc", "transferencia_mesma_instituicao"].includes(tipoDaOperacao)
    ) {
        return { forma: "Transferência", descricao: primeiroNome, tipo: null };
    }

    if (inicio.startsWith("pagamento de boleto") || tipoDaOperacao === "boleto" || tipoDaOperacao === "convenio_arrecadacao") {
        return {
            forma: "Boleto",
            descricao: inicio.startsWith("pagamento de boleto") ? resto.join(" - ") || partes[0] : partes[0],
            tipo: null,
        };
    }

    return { forma: "Conta", descricao: partes.filter((parte) => parte !== "").join(" - "), tipo: null };
}

/**
 * Data do lançamento no fuso de Brasília ("AAAA-MM-DD").
 *
 * O Pluggy manda data e hora em UTC. Uma compra às 22h em Brasília chega como
 * 01h do dia seguinte em UTC, então é convertida. Quando a hora é exatamente
 * meia-noite UTC, o banco mandou só a data: ela é usada como veio (converter
 * levaria para o dia anterior).
 */
export function dataNoBrasil(texto) {
    if (typeof texto !== "string") {
        return null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(texto) || /^\d{4}-\d{2}-\d{2}T00:00(:00(\.0+)?)?Z$/.test(texto)) {
        return texto.slice(0, 10);
    }

    const data = new Date(texto);

    if (Number.isNaN(data.getTime())) {
        return null;
    }

    // en-CA formata como AAAA-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(data);
}

/**
 * Nomes que o banco põe no lugar de quem recebeu ("PIX Marketplace"): não
 * dizem onde foi a compra. Comparados já normalizados.
 */
const NOMES_GENERICOS = new Set(["pix marketplace", "marketplace", "pix", "pagamento", "transferencia enviada pelo pix"]);

// Sufixos de razão social que só atrapalham a leitura ("... INSTITUICAO DE PAGAMENTO LTDA").
const SUFIXOS_DE_EMPRESA =
    /(\s+(instituicao|instituição)\s+de\s+pagamentos?|\s+(servicos|serviços)\s+de\s+pagamentos?|\s+ltda\.?|\s+s\.?\/?a\.?|\s+eireli|\s+epp|\s+me)+\s*$/i;

function emMaiusculasEMinusculas(texto) {
    return texto === texto.toUpperCase()
        ? texto.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, espaco, letra) => espaco + letra.toUpperCase())
        : texto;
}

/**
 * Nome de quem recebeu o pagamento, como o Pluggy manda em
 * paymentData.receiver.name, limpo para leitura ("MERCADO PAGO INSTITUICAO DE
 * PAGAMENTO LTDA" -> "Mercado Pago"). null quando não veio.
 */
export function nomeDoRecebedor(transacao) {
    const nome = transacao?.paymentData?.receiver?.name;

    if (typeof nome !== "string" || nome.trim() === "") {
        return null;
    }

    const limpo = limparDescricao(nome).replace(SUFIXOS_DE_EMPRESA, "").trim();

    return limpo === "" ? null : emMaiusculasEMinusculas(limpo);
}

/**
 * Quando a descrição do banco é genérica ("PIX Marketplace"), usa o nome de
 * quem recebeu, mantendo a descrição original entre parênteses:
 * "Mercado Pago (PIX Marketplace)". Descrição que já diz o lugar fica como está.
 */
export function melhorarDescricao(descricao, transacao) {
    if (!NOMES_GENERICOS.has(normalizar(descricao))) {
        return descricao;
    }

    const recebedor = nomeDoRecebedor(transacao);

    return recebedor === null ? descricao : `${recebedor} (${descricao})`;
}

function cortar(texto) {
    return texto.length > TAMANHO_MAXIMO_DA_DESCRICAO ? texto.slice(0, TAMANHO_MAXIMO_DA_DESCRICAO).trim() : texto;
}

function valorEhSaida(quantia) {
    return quantia < 0;
}

function lancamentoDoCartao(transacao) {
    const quantia = transacao.amount;
    const titulo = transacao.description ?? "";
    const pagamento =
        quantia < 0 &&
        (categoriaDoPluggyEhPagamentoDeFatura(transacao.category) ||
            /^pagamento (recebido|de fatura|da fatura|efetuado)/.test(normalizar(titulo)));

    if (pagamento) {
        return { forma: "Fatura", descricao: "Pagamento da fatura", tipo: "interno" };
    }

    // Compra é gasto; crédito que não é pagamento é estorno, que também é
    // "gasto" (com valor positivo, abate o total do mês), como no CSV.
    return { forma: "Cartão", descricao: titulo, tipo: "gasto" };
}

/**
 * Converte uma transação do Pluggy. Devolve null para o que não deve ser
 * gravado: lançamento pendente (pode mudar ou sumir), conta de tipo que o app
 * não acompanha, ou dado incompleto.
 *
 * @param {object} transacao  item de GET /v2/transactions
 * @param {{ subtype: string }} conta  item de GET /accounts
 */
export function converterTransacao(transacao, conta) {
    const origem = ORIGEM_POR_SUBTIPO[conta?.subtype];

    if (origem === undefined || transacao === null || typeof transacao !== "object") {
        return null;
    }

    if (transacao.status === "PENDING") {
        return null;
    }

    const data = dataNoBrasil(transacao.date);
    const quantia = transacao.amount;

    if (
        data === null ||
        typeof transacao.id !== "string" ||
        transacao.id === "" ||
        typeof quantia !== "number" ||
        !Number.isFinite(quantia) ||
        quantia === 0
    ) {
        return null;
    }

    let forma;
    let descricao;
    let tipo;
    let valor;
    // Nome do recebedor que entrou no lugar de um nome genérico. A categoria
    // continua vindo da descrição do banco: "Mercado Pago" não é supermercado.
    let descricaoMelhorada = null;

    if (origem === "cartao") {
        ({ forma, descricao, tipo } = lancamentoDoCartao(transacao));
        valor = -quantia;
    } else {
        const lido = interpretarLancamentoDaConta(transacao.description, {
            operacao: transacao.operationType ?? null,
            categoriaDoPluggy: transacao.category ?? null,
        });

        forma = lido.forma;
        descricao = lido.descricao;

        if (valorEhSaida(quantia)) {
            descricaoMelhorada = melhorarDescricao(descricao, transacao);
        }
        valor = quantia;
        tipo = lido.tipo ?? (valor < 0 ? "gasto" : "entrada");
    }

    descricao = cortar(limparDescricao(descricao)) || forma;
    const categoria = categorizar(descricao, tipo, forma, transacao.category ?? null);

    if (descricaoMelhorada !== null) {
        descricao = cortar(limparDescricao(descricaoMelhorada)) || descricao;
    }

    return {
        origem,
        identificador: `${PREFIXO_DO_IDENTIFICADOR}${transacao.id}`,
        data,
        descricao,
        forma,
        valor: Math.round(valor * 100) / 100,
        tipo,
        categoria,
    };
}
