// Testes de integração da API: sobem o servidor de verdade em uma porta
// aleatória, com banco em memória, e fazem requisições HTTP com fetch.
//
// Nenhum dado real é tocado: DB_PATH=":memory:" cria um banco que só existe
// durante este processo.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

process.env.DB_PATH = ":memory:";

const { criarAplicacao } = await import("../app.js");

const TOKEN_DE_TESTE = "token-de-teste-0123456789abcdef";

let servidor;
let base;
const linhasDeLog = [];

before(async () => {
    servidor = createServer(
        criarAplicacao({
            token: TOKEN_DE_TESTE,
            origemCors: "*",
            https: false,
            registrar: (linha) => linhasDeLog.push(linha),
        })
    );

    await new Promise((resolver) => servidor.listen(0, "127.0.0.1", resolver));
    base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => new Promise((resolver) => servidor.close(resolver)));

async function chamar(caminho, { metodo = "GET", corpo, token = TOKEN_DE_TESTE, textoCru } = {}) {
    const cabecalhos = {};

    if (token !== null) {
        cabecalhos.Authorization = `Bearer ${token}`;
    }

    if (corpo !== undefined || textoCru !== undefined) {
        cabecalhos["Content-Type"] = "application/json";
    }

    const resposta = await fetch(base + caminho, {
        method: metodo,
        headers: cabecalhos,
        body: textoCru ?? (corpo === undefined ? undefined : JSON.stringify(corpo)),
    });

    const texto = await resposta.text();

    return {
        status: resposta.status,
        cabecalhos: resposta.headers,
        corpo: texto === "" ? null : JSON.parse(texto),
    };
}

describe("autenticação e infraestrutura", () => {
    test("/api/health é pública", async () => {
        const { status, corpo } = await chamar("/api/health", { token: null });

        assert.equal(status, 200);
        assert.equal(corpo.status, "ok");
    });

    test("rotas protegidas recusam sem token ou com token errado", async () => {
        const semToken = await chamar("/api/exercicios", { token: null });
        const tokenErrado = await chamar("/api/exercicios", { token: "errado" });

        assert.equal(semToken.status, 401);
        assert.equal(tokenErrado.status, 401);
        assert.match(semToken.cabecalhos.get("www-authenticate"), /Bearer/);
        assert.deepEqual(semToken.corpo, { erro: "Token de acesso ausente ou inválido." });
    });

    test("o token nunca aparece no log do servidor", () => {
        assert.ok(linhasDeLog.length > 0);
        assert.ok(linhasDeLog.every((linha) => !linha.includes(TOKEN_DE_TESTE)));
    });

    test("cabeçalhos de segurança em toda resposta", async () => {
        const { cabecalhos } = await chamar("/api/health");

        assert.equal(cabecalhos.get("x-content-type-options"), "nosniff");
        assert.equal(cabecalhos.get("cache-control"), "no-store");
    });

    test("OPTIONS responde 204 (pré-voo de CORS)", async () => {
        const resposta = await fetch(`${base}/api/exercicios`, { method: "OPTIONS" });

        assert.equal(resposta.status, 204);
    });

    test("404 para endereço desconhecido e 405 para método errado", async () => {
        assert.equal((await chamar("/api/nada")).status, 404);
        assert.equal((await chamar("/api/resumo", { metodo: "DELETE" })).status, 405);
    });

    test("corpo inválido dá 400", async () => {
        const naoJson = await chamar("/api/exercicios", { metodo: "POST", textoCru: "{oi" });
        const lista = await chamar("/api/exercicios", { metodo: "POST", textoCru: "[1,2]" });

        assert.equal(naoJson.status, 400);
        assert.equal(lista.status, 400);
    });

    test("corpo grande demais dá 413", async () => {
        const enorme = JSON.stringify({ nome: "x".repeat(200 * 1024) });
        const resposta = await fetch(`${base}/api/exercicios`, {
            method: "POST",
            headers: { Authorization: `Bearer ${TOKEN_DE_TESTE}`, "Content-Type": "application/json" },
            body: enorme,
        }).catch(() => null);

        // O servidor pode encerrar a conexão antes de o corpo terminar de subir.
        assert.ok(resposta === null || resposta.status === 413);
    });
});

describe("fluxo de exercícios e registros", () => {
    test("cria, lista, renomeia, registra treino, edita e apaga", async () => {
        const vazio = await chamar("/api/exercicios");
        assert.deepEqual(vazio.corpo, []);

        const criado = await chamar("/api/exercicios", { metodo: "POST", corpo: { nome: "  Supino " } });
        assert.equal(criado.status, 201);
        assert.equal(criado.corpo.nome, "Supino");
        const id = criado.corpo.id;

        const invalido = await chamar("/api/exercicios", { metodo: "POST", corpo: { nome: "" } });
        assert.equal(invalido.status, 400);

        const renomeado = await chamar(`/api/exercicios/${id}`, { metodo: "PUT", corpo: { nome: "Supino reto" } });
        assert.equal(renomeado.corpo.nome, "Supino reto");
        assert.deepEqual(renomeado.corpo.diasDaSemana, []);

        // Dias da semana do treino (0 = domingo).
        const dias = await chamar(`/api/exercicios/${id}/dias`, { metodo: "PUT", corpo: { diasDaSemana: [5, 1, 3] } });
        assert.equal(dias.status, 200);
        assert.deepEqual(dias.corpo.diasDaSemana, [1, 3, 5]);
        assert.deepEqual((await chamar("/api/exercicios")).corpo[0].diasDaSemana, [1, 3, 5]);

        for (const diasDaSemana of [undefined, [7], [1, 1], [1.5], "1,3", [0, 1, 2, 3, 4, 5, 6, 0]]) {
            const recusado = await chamar(`/api/exercicios/${id}/dias`, { metodo: "PUT", corpo: { diasDaSemana } });
            assert.equal(recusado.status, 400, JSON.stringify(diasDaSemana));
        }

        assert.equal(
            (await chamar("/api/exercicios/nao-existe/dias", { metodo: "PUT", corpo: { diasDaSemana: [] } })).status,
            404
        );
        assert.deepEqual(
            (await chamar(`/api/exercicios/${id}/dias`, { metodo: "PUT", corpo: { diasDaSemana: [] } })).corpo.diasDaSemana,
            []
        );

        const registro = await chamar(`/api/exercicios/${id}/registros`, {
            metodo: "POST",
            corpo: { peso: "40,5", series: 3, repeticoes: 10 },
        });
        assert.equal(registro.status, 201);
        assert.equal(registro.corpo.peso, 40.5);

        const recusado = await chamar(`/api/exercicios/${id}/registros`, {
            metodo: "POST",
            corpo: { peso: 40, series: 2.5, repeticoes: 10 },
        });
        assert.equal(recusado.status, 400);

        const editado = await chamar(`/api/exercicios/${id}/registros/${registro.corpo.id}`, {
            metodo: "PUT",
            corpo: { peso: 42, series: 4, repeticoes: 8 },
        });
        assert.equal(editado.corpo.peso, 42);
        assert.equal(editado.corpo.data, registro.corpo.data);

        const detalhe = await chamar(`/api/exercicios/${id}`);
        assert.equal(detalhe.corpo.registros.length, 1);

        const lista = await chamar("/api/exercicios");
        assert.equal(lista.corpo[0].registros.length, 1);

        const resumo = await chamar("/api/resumo");
        assert.equal(resumo.corpo.totalExercicios, 1);
        assert.equal(resumo.corpo.ultimoRegistro.exercicio, "Supino reto");

        assert.equal((await chamar(`/api/exercicios/${id}/registros/${registro.corpo.id}`, { metodo: "DELETE" })).status, 204);
        assert.equal((await chamar(`/api/exercicios/${id}/registros/${registro.corpo.id}`, { metodo: "DELETE" })).status, 404);
        assert.equal((await chamar(`/api/exercicios/${id}`, { metodo: "DELETE" })).status, 204);
    });

    test("ids inexistentes dão 404", async () => {
        assert.equal((await chamar("/api/exercicios/nao-existe")).status, 404);
        assert.equal((await chamar("/api/exercicios/nao-existe", { metodo: "PUT", corpo: { nome: "x" } })).status, 404);
        assert.equal((await chamar("/api/exercicios/nao-existe", { metodo: "DELETE" })).status, 404);
        assert.equal(
            (await chamar("/api/exercicios/nao-existe/registros", { metodo: "POST", corpo: { peso: 1, series: 1, repeticoes: 1 } })).status,
            404
        );

        const criado = await chamar("/api/exercicios", { metodo: "POST", corpo: { nome: "Remada" } });
        assert.equal(
            (await chamar(`/api/exercicios/${criado.corpo.id}/registros/nao-existe`, { metodo: "PUT", corpo: { peso: 1 } })).status,
            404
        );
    });
});

describe("fluxo de lembretes", () => {
    const futuro = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    test("cria, conclui, edita e apaga", async () => {
        const criado = await chamar("/api/lembretes", {
            metodo: "POST",
            corpo: { titulo: "Beber água", texto: "  2 litros ", quando: futuro(), notificacaoId: "abc" },
        });
        assert.equal(criado.status, 201);
        assert.equal(criado.corpo.texto, "2 litros");
        assert.equal(criado.corpo.concluido, false);
        const id = criado.corpo.id;

        const resumo = await chamar("/api/resumo");
        assert.equal(resumo.corpo.lembretesPendentes, 1);
        assert.equal(resumo.corpo.proximoLembrete.id, id);

        const concluido = await chamar(`/api/lembretes/${id}`, {
            metodo: "PUT",
            corpo: { concluido: true, notificacaoId: null },
        });
        assert.equal(concluido.corpo.concluido, true);
        assert.equal(concluido.corpo.notificacaoId, null);
        assert.equal(concluido.corpo.titulo, "Beber água");

        const editado = await chamar(`/api/lembretes/${id}`, {
            metodo: "PUT",
            corpo: { titulo: "Beber mais água", texto: "", quando: futuro() },
        });
        assert.equal(editado.corpo.titulo, "Beber mais água");

        const lista = await chamar("/api/lembretes");
        assert.equal(lista.corpo.length, 1);

        assert.equal((await chamar(`/api/lembretes/${id}`, { metodo: "DELETE" })).status, 204);
        assert.equal((await chamar(`/api/lembretes/${id}`, { metodo: "DELETE" })).status, 404);
        assert.equal((await chamar(`/api/lembretes/${id}`, { metodo: "PUT", corpo: {} })).status, 404);
    });

    test("recusa data no passado e campos inválidos", async () => {
        const passado = await chamar("/api/lembretes", {
            metodo: "POST",
            corpo: { titulo: "Atrasado", quando: "2000-01-01T00:00:00Z" },
        });
        assert.equal(passado.status, 400);
        assert.match(passado.corpo.erro, /futuro/);

        const semTitulo = await chamar("/api/lembretes", { metodo: "POST", corpo: { quando: futuro() } });
        assert.equal(semTitulo.status, 400);
    });
});
