// Testes de integração do módulo de Finanças: servidor de verdade em porta
// aleatória, banco em memória. Os dados são inventados.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

process.env.DB_PATH = ":memory:";

const { criarAplicacao } = await import("../app.js");
const { chaveDaDescricao } = await import("../repositorios/financas.js");

const TOKEN = "token-de-teste-0123456789abcdef";

let servidor;
let base;

before(async () => {
    servidor = createServer(criarAplicacao({ token: TOKEN, origemCors: "*", https: false, registrar: () => {} }));
    await new Promise((resolver) => servidor.listen(0, "127.0.0.1", resolver));
    base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => new Promise((resolver) => servidor.close(resolver)));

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

function transacao(dados = {}) {
    return {
        origem: "conta",
        identificador: "id-1",
        data: "2026-11-01",
        descricao: "MP *PADARIA",
        forma: "Débito",
        valor: -4.5,
        tipo: "gasto",
        categoria: "Alimentação",
        ...dados,
    };
}

describe("chaveDaDescricao", () => {
    test("igual à do aplicativo", () => {
        assert.equal(chaveDaDescricao("Loja Ação - Parcela 2/5"), "loja acao");
        assert.equal(chaveDaDescricao("  MP   *Padaria "), "mp *padaria");
    });
});

describe("finanças", () => {
    test("exige token", async () => {
        const resposta = await fetch(`${base}/api/financas/renda`);
        assert.equal(resposta.status, 401);
    });

    test("renda começa vazia, é salva e validada", async () => {
        assert.deepEqual((await chamar("/api/financas/renda")).corpo, { valorMensal: 0, diaDoPagamento: null });

        const salva = await chamar("/api/financas/renda", {
            metodo: "PUT",
            corpo: { valorMensal: 3500.555, diaDoPagamento: 5 },
        });
        assert.equal(salva.status, 200);
        assert.deepEqual(salva.corpo, { valorMensal: 3500.56, diaDoPagamento: 5 });

        const semDia = await chamar("/api/financas/renda", { metodo: "PUT", corpo: { valorMensal: 3500 } });
        assert.equal(semDia.corpo.diaDoPagamento, null);

        for (const corpo of [{}, { valorMensal: -1 }, { valorMensal: "3500" }, { valorMensal: 1, diaDoPagamento: 32 }]) {
            assert.equal((await chamar("/api/financas/renda", { metodo: "PUT", corpo })).status, 400);
        }
    });

    test("importa, ignora repetidas e lista por mês", async () => {
        const lote = [
            transacao(),
            transacao({ identificador: "id-2", data: "2026-11-05", descricao: "Empresa", forma: "Pix", valor: 2500, tipo: "entrada", categoria: "Receitas" }),
            transacao({ identificador: "id-3", data: "2026-10-30", valor: -10 }),
        ];

        const primeira = await chamar("/api/financas/importacoes", { metodo: "POST", corpo: { transacoes: lote } });
        assert.equal(primeira.status, 201);
        assert.deepEqual(primeira.corpo, { importadas: 3, repetidas: 0, daSincronizacao: 0 });

        const segunda = await chamar("/api/financas/importacoes", { metodo: "POST", corpo: { transacoes: lote } });
        assert.deepEqual(segunda.corpo, { importadas: 0, repetidas: 3, daSincronizacao: 0 });

        // Mesmo identificador vindo da fatura é outra transação.
        const doCartao = await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [transacao({ origem: "cartao", forma: "Cartão" })] },
        });
        assert.equal(doCartao.corpo.importadas, 1);

        const novembro = await chamar("/api/financas/transacoes?mes=2026-11");
        assert.equal(novembro.status, 200);
        assert.equal(novembro.corpo.length, 3);
        assert.equal(novembro.corpo[0].data, "2026-11-05");
        assert.equal(typeof novembro.corpo[0].id, "string");

        assert.equal((await chamar("/api/financas/transacoes?mes=2026-10")).corpo.length, 1);
    });

    test("valida o mês e cada transação", async () => {
        assert.equal((await chamar("/api/financas/transacoes")).status, 400);
        assert.equal((await chamar("/api/financas/transacoes?mes=2026-13")).status, 400);

        const invalidos = [
            {},
            { transacoes: [] },
            { transacoes: Array.from({ length: 301 }, (_, i) => transacao({ identificador: `x${i}` })) },
            { transacoes: [null] },
            { transacoes: [transacao({ origem: "poupanca" })] },
            { transacoes: [transacao({ tipo: "outro" })] },
            { transacoes: [transacao({ categoria: 5 })] },
            { transacoes: [transacao({ data: "01/11/2026" })] },
            { transacoes: [transacao({ data: "2026-02-30" })] },
            { transacoes: [transacao({ valor: "10" })] },
            { transacoes: [transacao({ valor: 1e9 })] },
            { transacoes: [transacao({ descricao: "" })] },
        ];

        for (const corpo of invalidos) {
            const resposta = await chamar("/api/financas/importacoes", { metodo: "POST", corpo });
            assert.equal(resposta.status, 400, JSON.stringify(corpo).slice(0, 80));
            assert.equal(typeof resposta.corpo.erro, "string");
        }
    });

    test("muda a categoria de uma ou de todas do mesmo estabelecimento", async () => {
        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: {
                transacoes: [
                    transacao({ identificador: "loja-1", data: "2026-09-01", descricao: "Loja Ação - Parcela 1/3", categoria: "Outros" }),
                    transacao({ identificador: "loja-2", data: "2026-09-02", descricao: "LOJA ACAO - Parcela 2/3", categoria: "Outros" }),
                    transacao({ identificador: "outra", data: "2026-09-03", descricao: "Outra loja", categoria: "Outros" }),
                ],
            },
        });

        const setembro = (await chamar("/api/financas/transacoes?mes=2026-09")).corpo;
        const primeira = setembro.find((t) => t.identificador === "loja-1");
        const outra = setembro.find((t) => t.identificador === "outra");

        const so = await chamar(`/api/financas/transacoes/${outra.id}`, { metodo: "PUT", corpo: { categoria: "Lazer" } });
        assert.equal(so.status, 200);
        assert.equal(so.corpo.alteradas, 1);
        assert.equal(so.corpo.transacao.categoria, "Lazer");

        const todas = await chamar(`/api/financas/transacoes/${primeira.id}`, {
            metodo: "PUT",
            corpo: { categoria: "Compras", lembrar: true },
        });
        assert.equal(todas.corpo.alteradas, 2);

        const depois = (await chamar("/api/financas/transacoes?mes=2026-09")).corpo;
        assert.deepEqual(
            depois.map((t) => t.categoria).sort(),
            ["Compras", "Compras", "Lazer"]
        );

        // A regra vale para a próxima importação.
        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [transacao({ identificador: "loja-3", data: "2026-09-10", descricao: "Loja Acao - Parcela 3/3", categoria: "Outros" })] },
        });
        const terceira = (await chamar("/api/financas/transacoes?mes=2026-09")).corpo.find((t) => t.identificador === "loja-3");
        assert.equal(terceira.categoria, "Compras");

        assert.equal((await chamar(`/api/financas/transacoes/${primeira.id}`, { metodo: "PUT", corpo: { categoria: "Nada" } })).status, 400);
        assert.equal((await chamar(`/api/financas/transacoes/${primeira.id}`, { metodo: "PUT", corpo: { categoria: "Lazer", lembrar: "sim" } })).status, 400);
        assert.equal((await chamar("/api/financas/transacoes/nao-existe", { metodo: "PUT", corpo: { categoria: "Lazer" } })).status, 404);
    });

    test("apaga uma transação ou o mês inteiro", async () => {
        const [primeira] = (await chamar("/api/financas/transacoes?mes=2026-09")).corpo;

        assert.equal((await chamar(`/api/financas/transacoes/${primeira.id}`, { metodo: "DELETE" })).status, 204);
        assert.equal((await chamar(`/api/financas/transacoes/${primeira.id}`, { metodo: "DELETE" })).status, 404);

        const mes = await chamar("/api/financas/transacoes?mes=2026-09", { metodo: "DELETE" });
        assert.equal(mes.status, 200);
        assert.equal(mes.corpo.apagadas, 3);
        assert.equal((await chamar("/api/financas/transacoes?mes=2026-09")).corpo.length, 0);
    });

    test("categorias: lista padrão, cria, recusa repetida e exclui movendo para Outros", async () => {
        const iniciais = (await chamar("/api/financas/categorias")).corpo;
        assert.equal(iniciais[0].nome, "Alimentação");
        assert.deepEqual(iniciais.find((c) => c.nome === "Outros"), { nome: "Outros", fixa: true });
        assert.deepEqual(iniciais.find((c) => c.nome === "Lazer"), { nome: "Lazer", fixa: false });

        const criada = await chamar("/api/financas/categorias", { metodo: "POST", corpo: { nome: "  Pets   e  vet " } });
        assert.equal(criada.status, 201);
        assert.deepEqual(criada.corpo, { nome: "Pets e vet", fixa: false });

        const repetida = await chamar("/api/financas/categorias", { metodo: "POST", corpo: { nome: "SAUDE" } });
        assert.equal(repetida.status, 409);
        assert.equal(repetida.corpo.erro, 'Já existe a categoria "Saúde".');

        assert.equal((await chamar("/api/financas/categorias", { metodo: "POST", corpo: { nome: "" } })).status, 400);
        assert.equal((await chamar("/api/financas/categorias", { metodo: "POST", corpo: { nome: "x".repeat(31) } })).status, 400);

        // A categoria nova pode ser usada e vira regra.
        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [transacao({ identificador: "pet-1", data: "2026-08-01", descricao: "Pet Shop", categoria: "Outros" })] },
        });
        const [pet] = (await chamar("/api/financas/transacoes?mes=2026-08")).corpo;
        const mudou = await chamar(`/api/financas/transacoes/${pet.id}`, {
            metodo: "PUT",
            corpo: { categoria: "Pets e vet", lembrar: true },
        });
        assert.equal(mudou.corpo.transacao.categoria, "Pets e vet");

        const excluida = await chamar(`/api/financas/categorias/${encodeURIComponent("Pets e vet")}`, { metodo: "DELETE" });
        assert.equal(excluida.status, 200);
        assert.deepEqual(excluida.corpo, { movidas: 1 });
        assert.equal((await chamar("/api/financas/transacoes?mes=2026-08")).corpo[0].categoria, "Outros");

        // A regra também some: reimportar outro "Pet Shop" não aponta para a categoria apagada.
        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [transacao({ identificador: "pet-2", data: "2026-08-02", descricao: "Pet Shop", categoria: "Compras" })] },
        });
        const pet2 = (await chamar("/api/financas/transacoes?mes=2026-08")).corpo.find((t) => t.identificador === "pet-2");
        assert.equal(pet2.categoria, "Compras");

        assert.equal((await chamar(`/api/financas/categorias/${encodeURIComponent("Pets e vet")}`, { metodo: "DELETE" })).status, 404);
        assert.equal((await chamar("/api/financas/categorias/Outros", { metodo: "DELETE" })).status, 400);
    });

    test("importação com categoria excluída cai em Outros; limite de categorias", async () => {
        assert.equal((await chamar("/api/financas/categorias/Lazer", { metodo: "DELETE" })).status, 200);

        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: [transacao({ identificador: "cinema", data: "2026-07-01", descricao: "Cinema", categoria: "Lazer" })] },
        });
        assert.equal((await chamar("/api/financas/transacoes?mes=2026-07")).corpo[0].categoria, "Outros");
        assert.equal((await chamar("/api/financas/categorias")).corpo.some((c) => c.nome === "Lazer"), false);

        let status = 201;
        for (let i = 0; status === 201 && i < 50; i++) {
            status = (await chamar("/api/financas/categorias", { metodo: "POST", corpo: { nome: `Extra ${i}` } })).status;
        }
        assert.equal(status, 400);
        assert.equal((await chamar("/api/financas/categorias")).corpo.length, 40);
    });

    test("histórico mensal: totais por mês e categoria, meses vazios marcados", async () => {
        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: {
                transacoes: [
                    transacao({ identificador: "h1", data: "2025-01-10", valor: -100, categoria: "Alimentação" }),
                    transacao({ identificador: "h2", data: "2025-01-20", valor: -50.5, categoria: "Transporte" }),
                    transacao({ identificador: "h3", data: "2025-01-25", valor: 10, categoria: "Alimentação" }),
                    transacao({ identificador: "h4", data: "2025-01-05", valor: 3000, tipo: "entrada", categoria: "Receitas" }),
                    transacao({ identificador: "h5", data: "2025-01-15", valor: -900, tipo: "interno", categoria: "Movimentação interna" }),
                    transacao({ identificador: "h6", data: "2025-03-02", valor: -200, categoria: "Alimentação" }),
                    transacao({ identificador: "h7", data: "2025-04-01", valor: -999, categoria: "Lazer" }),
                ],
            },
        });

        const resposta = await chamar("/api/financas/historico?ate=2025-03&meses=3");
        assert.equal(resposta.status, 200);
        assert.deepEqual(resposta.corpo, [
            {
                mes: "2025-01",
                temDados: true,
                gastos: 140.5,
                entradas: 3000,
                categorias: [
                    { categoria: "Alimentação", total: 90 },
                    { categoria: "Transporte", total: 50.5 },
                ],
            },
            { mes: "2025-02", temDados: false, gastos: 0, entradas: 0, categorias: [] },
            { mes: "2025-03", temDados: true, gastos: 200, entradas: 0, categorias: [{ categoria: "Alimentação", total: 200 }] },
        ]);

        // Virada de ano e quantidade padrão (6).
        const padrao = (await chamar("/api/financas/historico?ate=2025-02")).corpo;
        assert.deepEqual(padrao.map((m) => m.mes), ["2024-09", "2024-10", "2024-11", "2024-12", "2025-01", "2025-02"]);

        for (const consulta of ["", "?ate=2025-13", "?ate=2025-03&meses=1", "?ate=2025-03&meses=25", "?ate=2025-03&meses=x"]) {
            assert.equal((await chamar(`/api/financas/historico${consulta}`)).status, 400, consulta);
        }
    });

    test("contas fixas: cria, lista por dia, edita, valida e apaga", async () => {
        const internet = await chamar("/api/financas/contas", {
            metodo: "POST",
            corpo: { nome: " Internet ", valor: 99.904, dia: 15, categoria: "Moradia" },
        });
        assert.equal(internet.status, 201);
        assert.deepEqual(
            { ...internet.corpo, id: undefined },
            { id: undefined, nome: "Internet", valor: 99.9, dia: 15, categoria: "Moradia" }
        );

        await chamar("/api/financas/contas", { metodo: "POST", corpo: { nome: "Aluguel", valor: 1200, dia: 5, categoria: "Moradia" } });
        assert.deepEqual((await chamar("/api/financas/contas")).corpo.map((c) => c.nome), ["Aluguel", "Internet"]);

        const editada = await chamar(`/api/financas/contas/${internet.corpo.id}`, {
            metodo: "PUT",
            corpo: { nome: "Internet fibra", valor: 120, dia: 31, categoria: "Assinaturas" },
        });
        assert.equal(editada.status, 200);
        assert.equal(editada.corpo.dia, 31);

        const invalidas = [
            {},
            { nome: "X", valor: 0, dia: 1, categoria: "Moradia" },
            { nome: "X", valor: "10", dia: 1, categoria: "Moradia" },
            { nome: "X", valor: 10, dia: 32, categoria: "Moradia" },
            { nome: "X", valor: 10, dia: 1.5, categoria: "Moradia" },
            { nome: "X", valor: 10, dia: 1, categoria: "Inexistente" },
        ];
        for (const corpo of invalidas) {
            assert.equal((await chamar("/api/financas/contas", { metodo: "POST", corpo })).status, 400, JSON.stringify(corpo));
        }

        assert.equal((await chamar("/api/financas/contas/nao-existe", { metodo: "PUT", corpo: { nome: "X", valor: 1, dia: 1, categoria: "Moradia" } })).status, 404);

        // Excluir a categoria da conta move a conta para "Outros".
        // (Os testes anteriores já chegaram ao limite de categorias; usa uma das padrão.)
        const comEducacao = await chamar(`/api/financas/contas/${internet.corpo.id}`, {
            metodo: "PUT",
            corpo: { nome: "Internet fibra", valor: 120, dia: 31, categoria: "Educação" },
        });
        assert.equal(comEducacao.status, 200);
        assert.equal((await chamar(`/api/financas/categorias/${encodeURIComponent("Educação")}`, { metodo: "DELETE" })).status, 200);
        const depois = (await chamar("/api/financas/contas")).corpo.find((c) => c.id === internet.corpo.id);
        assert.equal(depois.categoria, "Outros");

        assert.equal((await chamar(`/api/financas/contas/${internet.corpo.id}`, { metodo: "DELETE" })).status, 204);
        assert.equal((await chamar(`/api/financas/contas/${internet.corpo.id}`, { metodo: "DELETE" })).status, 404);
    });

    test("o resumo da tela inicial traz os gastos do mês atual e a renda", async () => {
        const hoje = new Date();
        const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-01`;

        await chamar("/api/financas/importacoes", {
            metodo: "POST",
            corpo: {
                transacoes: [
                    transacao({ identificador: "hoje-1", data: dia, valor: -100.1 }),
                    transacao({ identificador: "hoje-2", data: dia, valor: 20.05 }),
                    transacao({ identificador: "hoje-3", data: dia, valor: -800, tipo: "interno", categoria: "Movimentação interna" }),
                ],
            },
        });

        const resumo = await chamar("/api/resumo");
        assert.deepEqual(resumo.corpo.financas, { gastosDoMes: 80.05, rendaMensal: 3500 });
    });
});

describe("apelido da transação", () => {
    const MES = "2025-03";

    async function importar(lista) {
        const resposta = await chamar("/api/financas/importacoes", { metodo: "POST", corpo: { transacoes: lista } });
        assert.equal(resposta.status, 201);
    }

    async function doMes() {
        return (await chamar(`/api/financas/transacoes?mes=${MES}`)).corpo;
    }

    test("só nesta, nas próximas do mesmo lugar, e apagar", async () => {
        await importar([
            transacao({ identificador: "ap-1", data: `${MES}-01`, descricao: "PIX Marketplace" }),
            transacao({ identificador: "ap-2", data: `${MES}-02`, descricao: "Pix marketplace" }),
            transacao({ identificador: "ap-3", data: `${MES}-03`, descricao: "OUTRA LOJA" }),
        ]);

        const [primeira] = (await doMes()).filter((t) => t.identificador === "ap-1");
        assert.equal(primeira.apelido, null);

        // Só nesta transação.
        const so = await chamar(`/api/financas/transacoes/${primeira.id}/apelido`, {
            metodo: "PUT",
            corpo: { apelido: "  Capinha   do celular ", lembrar: false },
        });
        assert.equal(so.status, 200);
        assert.equal(so.corpo.alteradas, 1);
        assert.equal(so.corpo.transacao.apelido, "Capinha do celular");
        assert.equal((await doMes()).find((t) => t.identificador === "ap-2").apelido, null);

        // Lembrando: as outras do mesmo lugar sem apelido recebem, e as próximas também.
        const segunda = (await doMes()).find((t) => t.identificador === "ap-2");
        const lembrada = await chamar(`/api/financas/transacoes/${segunda.id}/apelido`, {
            metodo: "PUT",
            corpo: { apelido: "Shopee", lembrar: true },
        });
        assert.equal(lembrada.corpo.alteradas, 1, "a que já tinha apelido próprio fica como está");

        await importar([transacao({ identificador: "ap-4", data: `${MES}-04`, descricao: "PIX MARKETPLACE" })]);
        const porId = Object.fromEntries((await doMes()).map((t) => [t.identificador, t.apelido]));
        assert.deepEqual(
            { 1: porId["ap-1"], 2: porId["ap-2"], 3: porId["ap-3"], 4: porId["ap-4"] },
            { 1: "Capinha do celular", 2: "Shopee", 3: null, 4: "Shopee" }
        );

        // Apagar lembrando desfaz a regra e tira das que estavam com ela.
        const apagada = await chamar(`/api/financas/transacoes/${segunda.id}/apelido`, {
            metodo: "PUT",
            corpo: { apelido: "", lembrar: true },
        });
        assert.equal(apagada.corpo.transacao.apelido, null);
        await importar([transacao({ identificador: "ap-5", data: `${MES}-05`, descricao: "PIX Marketplace" })]);
        const fim = Object.fromEntries((await doMes()).map((t) => [t.identificador, t.apelido]));
        assert.equal(fim["ap-1"], "Capinha do celular");
        assert.equal(fim["ap-4"], null);
        assert.equal(fim["ap-5"], null);
    });

    test("validação e transação inexistente", async () => {
        const longo = await chamar("/api/financas/transacoes/qualquer/apelido", {
            metodo: "PUT",
            corpo: { apelido: "x".repeat(61) },
        });
        assert.equal(longo.status, 400);

        const tipoErrado = await chamar("/api/financas/transacoes/qualquer/apelido", { metodo: "PUT", corpo: { apelido: 5 } });
        assert.equal(tipoErrado.status, 400);

        const inexistente = await chamar("/api/financas/transacoes/nao-existe/apelido", {
            metodo: "PUT",
            corpo: { apelido: "X" },
        });
        assert.equal(inexistente.status, 404);
    });
});
