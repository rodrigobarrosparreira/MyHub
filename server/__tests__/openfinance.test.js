// Testes da sincronização com o Open Finance (Meu Pluggy). Nada sai para a
// internet: o Pluggy é simulado por um `fetch` falso ou por um cliente falso.
// Banco em memória; os dados são inventados.

import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

process.env.DB_PATH = ":memory:";

const { banco } = await import("../db.js");
const { criarAplicacao } = await import("../app.js");
const { lerConfiguracao } = await import("../config.js");
const { PALAVRAS_DAS_CATEGORIAS, categorizar } = await import("../openfinance/categorias.js");
const { converterTransacao, dataNoBrasil, limparDescricao, interpretarLancamentoDaConta } = await import(
    "../openfinance/converter.js"
);
const { criarClientePluggy, ErroDoPluggy } = await import("../openfinance/cliente.js");
const sincronizacao = await import("../openfinance/sincronizacao.js");

const TOKEN = "token-de-teste-0123456789abcdef";
const ITEM = "0b6c2a8e-1111-4222-8333-944455556666";
const OUTRO_ITEM = "0b6c2a8e-1111-4222-8333-000000000000";

const CONTA = { id: "conta-1", subtype: "CHECKING_ACCOUNT", type: "BANK", bankData: { transferNumber: "260/0001/123-4" } };
const CARTAO = { id: "cartao-1", subtype: "CREDIT_CARD", type: "CREDIT" };

function bruta(dados = {}) {
    return { id: "tx-1", date: "2026-12-10T15:00:00.000Z", description: "Padaria", amount: -10, status: "POSTED", ...dados };
}

// ---------------------------------------------------------------- categorias

describe("categorias", () => {
    test("as palavras são as mesmas do aplicativo (src/dominio/financas.ts)", () => {
        const codigo = readFileSync(new URL("../../src/dominio/financas.ts", import.meta.url), "utf8");
        const bloco = /PALAVRAS_DAS_CATEGORIAS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(codigo)[1];
        const doApp = [...bloco.matchAll(/\["([^"]+)",\s*"([^"]+)"\]/g)].map((m) => [m[1], m[2]]);

        assert.ok(doApp.length > 50);
        assert.deepEqual(PALAVRAS_DAS_CATEGORIAS, doApp);
    });

    test("nome primeiro, depois a categoria do Pluggy, depois a regra do app", () => {
        assert.equal(categorizar("IFOOD *LOJA", "gasto", "Cartão", "Shopping"), "Alimentação");
        assert.equal(categorizar("LOJA QUALQUER", "gasto", "Cartão", "Groceries"), "Alimentação");
        assert.equal(categorizar("CORRIDA", "gasto", "Cartão", "Taxi and ride-hailing"), "Transporte");
        assert.equal(categorizar("BANCO", "gasto", "Conta", "Bank fees"), "Taxas");
        assert.equal(categorizar("FULANO", "gasto", "Pix", null), "Transferências");
        assert.equal(categorizar("FULANO", "entrada", "Pix", "Salary"), "Receitas");
        assert.equal(categorizar("X", "interno", "Fatura", null), "Movimentação interna");
        assert.equal(categorizar("X", "gasto", "Cartão", "Categoria desconhecida"), "Outros");
    });
});

// ---------------------------------------------------------------- conversão

describe("converterTransacao", () => {
    test("compra no cartão vira gasto negativo", () => {
        const convertida = converterTransacao(bruta({ description: "UBER *TRIP", amount: 25.5 }), CARTAO);

        assert.deepEqual(convertida, {
            origem: "cartao",
            identificador: "pluggy:tx-1",
            data: "2026-12-10",
            descricao: "UBER *TRIP",
            forma: "Cartão",
            valor: -25.5,
            tipo: "gasto",
            categoria: "Transporte",
        });
    });

    test("no cartão, estorno abate o gasto e pagamento é movimento interno", () => {
        const estorno = converterTransacao(bruta({ description: "Estorno LOJA", amount: -30 }), CARTAO);
        assert.equal(estorno.tipo, "gasto");
        assert.equal(estorno.valor, 30);

        const pagamento = converterTransacao(bruta({ description: "Pagamento recebido", amount: -800 }), CARTAO);
        assert.equal(pagamento.tipo, "interno");
        assert.equal(pagamento.descricao, "Pagamento da fatura");

        const pelaCategoria = converterTransacao(
            bruta({ description: "PAGTO", amount: -800, category: "Credit card payment" }),
            CARTAO
        );
        assert.equal(pelaCategoria.tipo, "interno");
    });

    test("conta: Pix enviado, Pix recebido, fatura e caixinha", () => {
        const enviado = converterTransacao(
            bruta({
                description: "Transferência enviada pelo Pix - FULANO DE TAL - •••.123.456-•• - BANCO X (0001) Agência: 1 Conta: 2-3",
                amount: -50,
            }),
            CONTA
        );
        assert.equal(enviado.forma, "Pix");
        assert.equal(enviado.descricao, "FULANO DE TAL");
        assert.equal(enviado.tipo, "gasto");
        assert.equal(enviado.categoria, "Transferências");

        const recebido = converterTransacao(bruta({ description: "EMPRESA LTDA", amount: 3000, operationType: "PIX" }), CONTA);
        assert.equal(recebido.forma, "Pix");
        assert.equal(recebido.tipo, "entrada");
        assert.equal(recebido.categoria, "Receitas");

        const fatura = converterTransacao(bruta({ description: "Pagamento de fatura", amount: -800 }), CONTA);
        assert.equal(fatura.tipo, "interno");

        const caixinha = converterTransacao(bruta({ description: "Aplicação RDB", amount: -100 }), CONTA);
        assert.equal(caixinha.tipo, "interno");
        assert.equal(caixinha.forma, "Caixinha");

        const paraSiMesmo = converterTransacao(
            bruta({ description: "TRANSF", amount: -100, category: "Same person transfer" }),
            CONTA
        );
        assert.equal(paraSiMesmo.tipo, "interno");

        const debito = converterTransacao(bruta({ description: "Compra no débito - PADARIA X", amount: -9 }), CONTA);
        assert.equal(debito.forma, "Débito");
        assert.equal(debito.descricao, "PADARIA X");
        assert.equal(debito.categoria, "Alimentação");
    });

    test("ignora pendente, conta não acompanhada e dado incompleto", () => {
        assert.equal(converterTransacao(bruta({ status: "PENDING" }), CONTA), null);
        assert.equal(converterTransacao(bruta(), { id: "p", subtype: "SAVINGS_ACCOUNT" }), null);
        assert.equal(converterTransacao(bruta({ amount: 0 }), CONTA), null);
        assert.equal(converterTransacao(bruta({ amount: "10" }), CONTA), null);
        assert.equal(converterTransacao(bruta({ id: "" }), CONTA), null);
        assert.equal(converterTransacao(bruta({ date: "ontem" }), CONTA), null);
        assert.equal(converterTransacao(null, CONTA), null);
    });

    test("data no fuso de Brasília; meia-noite UTC é só a data", () => {
        assert.equal(dataNoBrasil("2026-12-11T01:30:00.000Z"), "2026-12-10");
        assert.equal(dataNoBrasil("2026-12-11T00:00:00.000Z"), "2026-12-11");
        assert.equal(dataNoBrasil("2026-12-11"), "2026-12-11");
        assert.equal(dataNoBrasil(null), null);
    });

    test("descrição sem CPF, CNPJ nem dados bancários de terceiros", () => {
        assert.equal(limparDescricao("FULANO - •••.123.456-•• - BANCO X Agência: 1 Conta: 2-3"), "FULANO");
        assert.equal(limparDescricao("LOJA 12.345.678/0001-90"), "LOJA");
        assert.equal(limparDescricao("FULANO 12345678901"), "FULANO");
        assert.equal(limparDescricao("MP *PADARIA"), "MP *PADARIA");

        const longa = converterTransacao(bruta({ description: "x".repeat(300) }), CONTA);
        assert.equal(longa.descricao.length, 200);
    });

    test("tipo da operação do Open Finance ajuda quando a descrição não diz", () => {
        assert.equal(interpretarLancamentoDaConta("FULANO", { operacao: "TED" }).forma, "Transferência");
        assert.equal(interpretarLancamentoDaConta("CONTA DE LUZ", { operacao: "BOLETO" }).forma, "Boleto");
        assert.equal(interpretarLancamentoDaConta("LOJA", { operacao: "CARTAO" }).forma, "Débito");
        assert.equal(interpretarLancamentoDaConta("RESGATE", { operacao: "RESGATE_APLIC_FINANCEIRA" }).tipo, "interno");
        assert.equal(interpretarLancamentoDaConta("Estorno - LOJA").tipo, "gasto");
        assert.equal(interpretarLancamentoDaConta("Pagamento de boleto - CIA").descricao, "CIA");
        assert.equal(interpretarLancamentoDaConta("Transferência recebida - FULANO").forma, "Transferência");
        assert.equal(interpretarLancamentoDaConta("OUTRA COISA").forma, "Conta");
    });

    test("conta: separador \"|\" do Open Finance do Nubank", () => {
        const enviado = converterTransacao(
            bruta({ description: "Transferência enviada pelo Pix|PADARIA DO BAIRRO", amount: -12, operationType: "PIX" }),
            CONTA
        );
        assert.equal(enviado.forma, "Pix");
        assert.equal(enviado.descricao, "PADARIA DO BAIRRO");

        const recebido = converterTransacao(
            bruta({ description: "Transferência Recebida|FULANO DE TAL", amount: 30, operationType: "PIX" }),
            CONTA
        );
        assert.equal(recebido.descricao, "FULANO DE TAL");
        assert.equal(recebido.tipo, "entrada");

        const debito = converterTransacao(bruta({ description: "Compra no débito via NuPay|iFood", amount: -40 }), CONTA);
        assert.equal(debito.forma, "Débito");
        assert.equal(debito.descricao, "iFood");
        assert.equal(debito.categoria, "Alimentação");
    });

    test("nome genérico do banco vira o nome de quem recebeu", () => {
        const marketplace = (dados = {}) =>
            bruta({
                description: "Transferência enviada pelo Pix|PIX Marketplace",
                amount: -50,
                operationType: "PIX",
                category: "Services",
                paymentData: { receiver: { name: "MERCADO PAGO INSTITUICAO DE PAGAMENTO LTDA" } },
                ...dados,
            });

        const convertida = converterTransacao(marketplace(), CONTA);
        assert.equal(convertida.descricao, "Mercado Pago (PIX Marketplace)");
        // A categoria vem da descrição do banco: "Mercado Pago" não é supermercado.
        assert.equal(convertida.categoria, "Transferências");

        // Sem o recebedor, fica como o banco mandou.
        assert.equal(converterTransacao(marketplace({ paymentData: undefined }), CONTA).descricao, "PIX Marketplace");

        // Nome que já diz o lugar não é trocado pelo recebedor.
        const especifica = converterTransacao(
            marketplace({ description: "Transferência enviada pelo Pix|LOJA X LTDA", paymentData: { receiver: { name: "FULANO" } } }),
            CONTA
        );
        assert.equal(especifica.descricao, "LOJA X LTDA");

        // Nome em caixa mista fica como veio; dados de terceiros saem.
        const mista = converterTransacao(
            marketplace({ paymentData: { receiver: { name: "Shopee Pagamentos S.A. 12.345.678/0001-90" } } }),
            CONTA
        );
        assert.equal(mista.descricao, "Shopee Pagamentos (PIX Marketplace)");

        // Em entradas, o recebedor é a própria pessoa: não é usado.
        const entrada = converterTransacao(marketplace({ amount: 50 }), CONTA);
        assert.equal(entrada.descricao, "PIX Marketplace");
    });
});

// ---------------------------------------------------------------- cliente

function respostaJson(status, corpo) {
    return new Response(corpo === undefined ? "" : JSON.stringify(corpo), { status });
}

describe("criarClientePluggy", () => {
    test("autentica uma vez, segue a paginação e repete as datas", async () => {
        const chamadas = [];
        const fetchFalso = async (url, opcoes = {}) => {
            chamadas.push({ url, chave: opcoes.headers?.["X-API-KEY"] ?? null, corpo: opcoes.body ?? null });

            if (url.endsWith("/auth")) {
                return respostaJson(200, { apiKey: "chave-1" });
            }

            if (url.includes("after=")) {
                return respostaJson(200, { results: [{ id: "b" }] });
            }

            return respostaJson(200, { results: [{ id: "a" }], next: "?accountId=c1&after=xyz" });
        };
        const cliente = criarClientePluggy({ clientId: "id", clientSecret: "segredo", fetch: fetchFalso, endereco: "http://pluggy" });

        const transacoes = await cliente.transacoes("c1", { de: "2026-12-01", ate: "2026-12-15" });

        assert.deepEqual(transacoes.map((t) => t.id), ["a", "b"]);
        assert.equal(chamadas.length, 3);
        assert.deepEqual(JSON.parse(chamadas[0].corpo), { clientId: "id", clientSecret: "segredo" });
        assert.equal(chamadas[1].url, "http://pluggy/v2/transactions?accountId=c1&dateFrom=2026-12-01&dateTo=2026-12-15");
        assert.equal(chamadas[2].url, "http://pluggy/v2/transactions?accountId=c1&after=xyz&dateFrom=2026-12-01&dateTo=2026-12-15");
        assert.equal(chamadas[2].chave, "chave-1");

        await cliente.contas(ITEM);
        assert.equal(chamadas.filter((c) => c.url.endsWith("/auth")).length, 1);
    });

    test("pede chave nova quando ela vence e quando o Pluggy recusa", async () => {
        let relogio = 0;
        let chaves = 0;
        let recusar = false;
        const fetchFalso = async (url, opcoes = {}) => {
            if (url.endsWith("/auth")) {
                chaves += 1;
                return respostaJson(200, { apiKey: `chave-${chaves}` });
            }

            if (recusar && opcoes.headers["X-API-KEY"] === "chave-2") {
                return respostaJson(401, { message: "expired" });
            }

            return respostaJson(200, { results: [] });
        };
        const cliente = criarClientePluggy({ clientId: "id", clientSecret: "s", fetch: fetchFalso, agora: () => relogio });

        await cliente.contas(ITEM);
        relogio = 3 * 60 * 60 * 1000;
        await cliente.contas(ITEM);
        assert.equal(chaves, 2);

        recusar = true;
        await cliente.contas(ITEM);
        assert.equal(chaves, 3);
    });

    test("erros explicados sem expor o segredo; next estranho encerra", async () => {
        const erro = async (status) => {
            const cliente = criarClientePluggy({
                clientId: "id",
                clientSecret: "segredo-super-secreto",
                fetch: async (url) => (url.endsWith("/auth") ? respostaJson(200, { apiKey: "k" }) : respostaJson(status, {})),
            });

            return cliente.item(ITEM).then(
                () => assert.fail("deveria falhar"),
                (e) => e
            );
        };

        for (const [status, trecho] of [
            [403, "recusou o acesso"],
            [404, "PLUGGY_ITEM_IDS"],
            [429, "Muitas consultas"],
            [500, "respondeu 500 em /items/"],
        ]) {
            const e = await erro(status);
            assert.ok(e instanceof ErroDoPluggy);
            assert.match(e.message, new RegExp(trecho));
            assert.doesNotMatch(e.message, /segredo/);
        }

        const semChave = criarClientePluggy({
            clientId: "id",
            clientSecret: "segredo",
            fetch: async () => respostaJson(401, { message: "invalid" }),
        });
        await assert.rejects(semChave.item(ITEM), /recusou o acesso/);

        const semRede = criarClientePluggy({
            clientId: "id",
            clientSecret: "segredo",
            fetch: async () => {
                throw new TypeError("fetch failed");
            },
        });
        await assert.rejects(semRede.item(ITEM), /Não foi possível falar com o Pluggy/);

        let paginas = 0;
        const estranho = criarClientePluggy({
            clientId: "id",
            clientSecret: "s",
            fetch: async (url) => {
                if (url.endsWith("/auth")) {
                    return respostaJson(200, { apiKey: "k" });
                }

                paginas += 1;
                return respostaJson(200, { results: [{ id: "a" }], next: "https://outro.site/x" });
            },
        });
        assert.equal((await estranho.transacoes("c1", { de: "2026-12-01", ate: "2026-12-02" })).length, 1);
        assert.equal(paginas, 1);
    });
});

// ---------------------------------------------------------------- configuração

describe("configuração do Pluggy", () => {
    test("desligado sem variáveis; exige as três juntas e IDs válidos", () => {
        assert.equal(lerConfiguracao({}).pluggy, null);

        assert.deepEqual(
            lerConfiguracao({
                PLUGGY_CLIENT_ID: "id",
                PLUGGY_CLIENT_SECRET: "segredo",
                PLUGGY_ITEM_IDS: ` ${ITEM}, ${OUTRO_ITEM},${ITEM} `,
                PLUGGY_INICIO: "2026-12-01",
            }).pluggy,
            { clientId: "id", clientSecret: "segredo", itens: [ITEM, OUTRO_ITEM], inicio: "2026-12-01" }
        );

        assert.throws(() => lerConfiguracao({ PLUGGY_CLIENT_ID: "id" }), /juntos/);
        assert.throws(
            () => lerConfiguracao({ PLUGGY_CLIENT_ID: "id", PLUGGY_CLIENT_SECRET: "s", PLUGGY_ITEM_IDS: "nubank" }),
            /formato UUID/
        );
        assert.throws(
            () =>
                lerConfiguracao({
                    PLUGGY_CLIENT_ID: "id",
                    PLUGGY_CLIENT_SECRET: "s",
                    PLUGGY_ITEM_IDS: ITEM,
                    PLUGGY_INICIO: "2026-02-30",
                }),
            /AAAA-MM-DD/
        );
    });
});

// ---------------------------------------------------------------- sincronização e rotas

/** Pluggy falso: um banco com conta e cartão; as transações vêm de `dados`. */
function clienteFalso(dados) {
    const pedidos = [];

    return {
        pedidos,
        async item(itemId) {
            if (dados.falhar?.includes(itemId)) {
                throw new ErroDoPluggy("O Pluggy não encontrou a conexão.");
            }

            return { id: itemId, status: dados.status ?? "UPDATED", lastUpdatedAt: "2026-12-15T06:00:00.000Z" };
        },
        async contas() {
            return [CONTA, CARTAO, { id: "poupanca", subtype: "SAVINGS_ACCOUNT" }];
        },
        async transacoes(contaId, periodo) {
            pedidos.push({ contaId, ...periodo });

            return dados[contaId] ?? [];
        },
    };
}

let servidor;
let base;

before(async () => {
    servidor = createServer(criarAplicacao({ token: TOKEN, origemCors: "*", https: false, registrar: () => {} }));
    await new Promise((resolver) => servidor.listen(0, "127.0.0.1", resolver));
    base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => new Promise((resolver) => servidor.close(resolver)));

beforeEach(() => {
    banco.exec("DELETE FROM transacoes; DELETE FROM regras_de_categoria; DELETE FROM regras_de_apelido");
    banco.exec("DELETE FROM configuracoes WHERE chave LIKE 'openfinance_%'");
    sincronizacao.configurarSincronizacao(null);
});

async function chamar(caminho, { metodo = "GET", corpo } = {}) {
    const resposta = await fetch(base + caminho, {
        method: metodo,
        headers: {
            Authorization: `Bearer ${TOKEN}`,
            ...(corpo === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await resposta.text();

    return { status: resposta.status, corpo: texto === "" ? null : JSON.parse(texto) };
}

function doCsv(dados = {}) {
    return {
        origem: "conta",
        identificador: "csv-1",
        data: "2026-11-20",
        descricao: "PADARIA",
        forma: "Débito",
        valor: -5,
        tipo: "gasto",
        categoria: "Alimentação",
        ...dados,
    };
}

const AGORA = new Date("2026-12-15T15:00:00.000Z");

describe("sincronização", () => {
    test("desligada: situação vazia e POST recusado", async () => {
        const situacao = await chamar("/api/financas/sincronizacao");

        assert.equal(situacao.status, 200);
        assert.equal(situacao.corpo.configurada, false);
        assert.deepEqual(situacao.corpo.bancos, []);

        const pedido = await chamar("/api/financas/sincronizacao", { metodo: "POST" });
        assert.equal(pedido.status, 409);
        await assert.rejects(sincronizacao.sincronizar(), /não está configurada/);
    });

    test("primeira vez começa depois do último CSV e não duplica ao repetir", async () => {
        // CSV importado até 20/11 na conta; nada do cartão.
        assert.equal((await chamar("/api/financas/importacoes", { metodo: "POST", corpo: { transacoes: [doCsv()] } })).status, 201);

        const cliente = clienteFalso({
            "conta-1": [
                bruta({ id: "antiga", date: "2026-11-20T12:00:00.000Z", amount: -5 }),
                bruta({ id: "nova", date: "2026-12-02T12:00:00.000Z", description: "Compra no débito - IFOOD", amount: -40 }),
                bruta({ id: "pendente", status: "PENDING" }),
            ],
            "cartao-1": [bruta({ id: "c1", date: "2026-12-05T12:00:00.000Z", description: "NETFLIX", amount: 39.9 })],
        });
        sincronizacao.configurarSincronizacao({ cliente, itens: [ITEM] });

        const resultado = await sincronizacao.sincronizar({ agora: AGORA });

        assert.deepEqual(resultado, { importadas: 2, repetidas: 0, ignoradas: 2, falhas: 0 });
        // Conta: dia seguinte ao último CSV. Cartão: 6 meses (desde 01/07).
        assert.deepEqual(cliente.pedidos, [
            { contaId: "conta-1", de: "2026-11-21", ate: "2026-12-15" },
            { contaId: "cartao-1", de: "2026-07-01", ate: "2026-12-15" },
        ]);

        const dezembro = (await chamar("/api/financas/transacoes?mes=2026-12")).corpo;
        assert.deepEqual(
            dezembro.map((t) => [t.descricao, t.valor, t.categoria]).sort(),
            [
                ["IFOOD", -40, "Alimentação"],
                ["NETFLIX", -39.9, "Assinaturas"],
            ]
        );

        // Segunda rodada: revisa 30 dias desde o último sucesso, nada novo.
        cliente.pedidos.length = 0;
        const segunda = await sincronizacao.sincronizar({ agora: new Date("2026-12-16T15:00:00.000Z") });
        assert.equal(segunda.importadas, 0);
        assert.equal(segunda.repetidas, 2);
        assert.deepEqual(cliente.pedidos[1], { contaId: "cartao-1", de: "2026-11-15", ate: "2026-12-16" });

        const situacao = (await chamar("/api/financas/sincronizacao")).corpo;
        assert.equal(situacao.configurada, true);
        assert.equal(situacao.emAndamento, false);
        assert.equal(situacao.ultimoSucesso, "2026-12-16T15:00:00.000Z");
        assert.deepEqual(situacao.inicio, { cartao: "2026-07-01", conta: "2026-11-21" });
        assert.deepEqual(situacao.bancos, [
            { nome: "Nubank", situacao: "ok", atualizadoNoBanco: "2026-12-15T06:00:00.000Z", erro: null },
        ]);
        assert.ok(!JSON.stringify(situacao).includes(ITEM), "o ID da conexão não vai para o app");
    });

    test("CSV do período que já vem do banco não é gravado de novo", async () => {
        sincronizacao.configurarSincronizacao({ cliente: clienteFalso({}), itens: [ITEM], inicioFixo: "2026-12-01" });

        const resposta = await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: {
                transacoes: [
                    doCsv({ identificador: "a", data: "2026-11-30" }),
                    doCsv({ identificador: "b", data: "2026-12-01" }),
                    doCsv({ identificador: "c", data: "2026-12-09", origem: "cartao" }),
                ],
            },
        });

        assert.equal(resposta.status, 201);
        assert.deepEqual(resposta.corpo, { importadas: 1, repetidas: 0, daSincronizacao: 2 });

        const sohDoPeriodo = await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [doCsv({ identificador: "d", data: "2026-12-02" })] },
        });
        assert.deepEqual(sohDoPeriodo.corpo, { importadas: 0, repetidas: 0, daSincronizacao: 1 });

        const reservado = await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [doCsv({ identificador: "pluggy:x" })] },
        });
        assert.equal(reservado.status, 400);
    });

    test("POST sincroniza na hora; um banco com erro não impede os outros", async () => {
        const cliente = clienteFalso({
            falhar: [OUTRO_ITEM],
            status: "OUTDATED",
            "conta-1": [bruta({ id: "x", date: "2026-12-14T12:00:00.000Z", amount: -12 })],
        });
        sincronizacao.configurarSincronizacao({ cliente, itens: [ITEM, OUTRO_ITEM], inicioFixo: "2026-12-01" });

        const resposta = await chamar("/api/financas/sincronizacao", { metodo: "POST" });

        assert.equal(resposta.status, 200);
        assert.equal(resposta.corpo.importadas, 1);
        assert.equal(resposta.corpo.falhas, 1);
        assert.equal(resposta.corpo.situacao.erro, "O Pluggy não encontrou a conexão.");
        assert.deepEqual(
            resposta.corpo.situacao.bancos.map((b) => [b.nome, b.situacao]),
            [
                ["Nubank", "reconectar"],
                ["Banco 2", "erro"],
            ]
        );
        assert.notEqual(resposta.corpo.situacao.ultimoSucesso, null);
    });

    test("todos os bancos falhando: sem último sucesso; rodadas simultâneas viram uma", async () => {
        let pedidosDeItem = 0;
        const cliente = {
            async item() {
                pedidosDeItem += 1;
                await new Promise((resolver) => setTimeout(resolver, 20));
                throw new Error("bug inesperado");
            },
        };
        sincronizacao.configurarSincronizacao({ cliente, itens: [ITEM] });

        const erroOriginal = console.error;
        console.error = () => {};

        try {
            const [a, b] = await Promise.all([sincronizacao.sincronizar(), sincronizacao.sincronizar()]);

            assert.equal(a, b);
            assert.equal(pedidosDeItem, 1);
            assert.equal(a.falhas, 1);
        } finally {
            console.error = erroOriginal;
        }

        const situacao = sincronizacao.situacaoParaOApp();
        assert.equal(situacao.ultimoSucesso, null);
        // A data de início não fica guardada: o CSV continua aceito inteiro.
        assert.equal(situacao.inicio, null);
        assert.notEqual(situacao.ultimaTentativa, null);
        assert.equal(situacao.erro, "Erro inesperado ao sincronizar.");
    });

    test("agendador roda na hora e pode ser parado", async () => {
        sincronizacao.configurarSincronizacao({ cliente: clienteFalso({}), itens: [ITEM], inicioFixo: "2026-12-01" });

        const linhas = [];
        const parar = sincronizacao.iniciarSincronizacaoPeriodica({ intervaloMs: 60_000, registrar: (l) => linhas.push(l) });

        await new Promise((resolver) => setTimeout(resolver, 20));
        parar();

        assert.deepEqual(linhas, ["Open Finance: 0 transação(ões) nova(s)."]);
    });

    test("revisão atualiza a descrição e preserva categoria e apelido", async () => {
        const antiga = bruta({ id: "pix-1", date: "2026-12-10T12:00:00.000Z", description: "PIX Marketplace", amount: -50 });
        const cliente = clienteFalso({ "conta-1": [antiga] });
        sincronizacao.configurarSincronizacao({ cliente, itens: [ITEM], inicioFixo: "2026-12-01" });
        await sincronizacao.sincronizar({ agora: AGORA });

        const [gravada] = (await chamar("/api/financas/transacoes?mes=2026-12")).corpo;
        assert.equal(gravada.descricao, "PIX Marketplace");
        await chamar(`/api/financas/transacoes/${gravada.id}`, { metodo: "PUT", corpo: { categoria: "Lazer" } });
        await chamar(`/api/financas/transacoes/${gravada.id}/apelido`, { metodo: "PUT", corpo: { apelido: "Fone" } });

        // O banco passa a mandar o recebedor: a descrição melhora, o resto fica.
        cliente.pedidos.length = 0;
        const novaVersao = { ...antiga, paymentData: { receiver: { name: "MERCADO PAGO LTDA" } } };
        Object.assign(cliente, clienteFalso({ "conta-1": [novaVersao] }));
        const resultado = await sincronizacao.sincronizar({ agora: new Date("2026-12-16T15:00:00.000Z") });
        assert.equal(resultado.importadas, 0);

        const [depois] = (await chamar("/api/financas/transacoes?mes=2026-12")).corpo;
        assert.equal(depois.id, gravada.id);
        assert.equal(depois.descricao, "Mercado Pago (PIX Marketplace)");
        assert.equal(depois.categoria, "Lazer");
        assert.equal(depois.apelido, "Fone");
    });

    test("datas auxiliares", () => {
        assert.equal(sincronizacao.somarDias("2026-12-31", 1), "2027-01-01");
        assert.equal(sincronizacao.somarDias("2026-03-01", -1), "2026-02-28");
        assert.equal(sincronizacao.hojeNoBrasil(new Date("2026-12-16T02:00:00.000Z")), "2026-12-15");
    });
});
