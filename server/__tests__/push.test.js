// Testes das notificações push: cliente do FCM (com chave gerada na hora e um
// "fetch" falso — nada sai para a internet), avisos do dia, agendador e rotas.

import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DB_PATH = ":memory:";

const { criarAplicacao } = await import("../app.js");
const { criarClienteFcm, lerContaDeServico, montarJwt, montarMensagem } = await import("../push/fcm.js");
const { avisosDoDia } = await import("../push/avisos.js");
const { configurarPush, enviarParaTodos } = await import("../push/notificador.js");
const { enviarAvisosDoDia, iniciarAgendador } = await import("../push/agendador.js");
const dispositivos = await import("../repositorios/dispositivos.js");
const financas = await import("../repositorios/financas.js");
const exercicios = await import("../repositorios/exercicios.js");
const { lerConfiguracao } = await import("../config.js");
const { banco } = await import("../db.js");

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const conta = {
    projectId: "projeto-teste",
    clientEmail: "teste@projeto-teste.iam.gserviceaccount.com",
    privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
    tokenUri: "https://oauth2.googleapis.com/token",
};

/** Cliente de push falso: guarda o que foi enviado. */
function clienteFalso(resultadoPorToken = {}) {
    const enviados = [];

    return {
        enviados,
        async enviar(token, aviso) {
            enviados.push({ token, aviso });
            return resultadoPorToken[token] ?? { ok: true, invalido: false, erro: null };
        },
    };
}

function limparTabelas() {
    banco.exec("DELETE FROM dispositivos; DELETE FROM avisos_enviados; DELETE FROM contas_fixas; DELETE FROM exercicios;");
    financas.salvarRenda({ valorMensal: 0, diaDoPagamento: null });
}

describe("cliente do FCM", () => {
    test("JWT assinado com a chave da conta de serviço", () => {
        const jwt = montarJwt(conta, 1_000);
        const [cabecalho, declaracoes, assinatura] = jwt.split(".");
        const valido = createVerify("RSA-SHA256")
            .update(`${cabecalho}.${declaracoes}`)
            .verify(publicKey, assinatura, "base64url");
        const corpo = JSON.parse(Buffer.from(declaracoes, "base64url").toString());

        assert.equal(valido, true);
        assert.equal(corpo.iss, conta.clientEmail);
        assert.equal(corpo.scope, "https://www.googleapis.com/auth/firebase.messaging");
        assert.equal(corpo.exp - corpo.iat, 3600);
    });

    test("mensagem com título, texto, tela de destino e canal do Android", () => {
        const mensagem = montarMensagem("tok", {
            titulo: "Aluguel vence hoje",
            texto: "R$ 1.200,00",
            destino: { tela: "Bills", params: { destaque: "c1" } },
        });

        assert.equal(mensagem.message.token, "tok");
        assert.deepEqual(mensagem.message.notification, { title: "Aluguel vence hoje", body: "R$ 1.200,00" });
        assert.deepEqual(mensagem.message.data, { tela: "Bills", params: '{"destaque":"c1"}' });
        assert.equal(mensagem.message.android.notification.channel_id, "avisos");
    });

    test("pega o token de acesso uma vez, envia e reconhece token inválido", async () => {
        const chamadas = [];
        let respostaDoEnvio = { status: 200, corpo: {} };

        const buscar = async (url, opcoes) => {
            chamadas.push({ url, opcoes });

            if (url === conta.tokenUri) {
                return Response.json({ access_token: "acesso-1", expires_in: 3600 });
            }

            return Response.json(respostaDoEnvio.corpo, { status: respostaDoEnvio.status });
        };

        const cliente = criarClienteFcm({ conta, buscar, agora: () => 5_000_000 });

        assert.deepEqual(await cliente.enviar("tok-1", { titulo: "a", texto: "b" }), { ok: true, invalido: false, erro: null });
        await cliente.enviar("tok-2", { titulo: "a", texto: "b" });

        const pedidosDeToken = chamadas.filter((chamada) => chamada.url === conta.tokenUri);
        const envio = chamadas.find((chamada) => chamada.url.includes("messages:send"));

        assert.equal(pedidosDeToken.length, 1);
        assert.match(envio.url, /projects\/projeto-teste\/messages:send$/);
        assert.equal(envio.opcoes.headers.Authorization, "Bearer acesso-1");

        respostaDoEnvio = { status: 404, corpo: { error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } } };
        const invalido = await cliente.enviar("tok-3", { titulo: "a", texto: "b" });

        assert.equal(invalido.ok, false);
        assert.equal(invalido.invalido, true);

        respostaDoEnvio = { status: 500, corpo: {} };
        const falhaTemporaria = await cliente.enviar("tok-4", { titulo: "a", texto: "b" });

        assert.equal(falhaTemporaria.invalido, false);
    });

    test("conta recusada pelo Google e rede fora viram falha, sem lançar", async () => {
        const recusada = criarClienteFcm({ conta, buscar: async () => new Response("{}", { status: 401 }) });
        const semRede = criarClienteFcm({
            conta,
            buscar: async () => {
                throw new Error("rede fora");
            },
        });

        assert.match((await recusada.enviar("t", { titulo: "a", texto: "b" })).erro, /recusou a conta/);
        assert.equal((await semRede.enviar("t", { titulo: "a", texto: "b" })).erro, "rede fora");
    });

    test("lê o arquivo da conta de serviço e explica quando está errado", () => {
        const pasta = mkdtempSync(join(tmpdir(), "myhub-"));
        const bom = join(pasta, "conta.json");
        const ruim = join(pasta, "ruim.json");

        writeFileSync(bom, JSON.stringify({ project_id: "p", client_email: "e", private_key: "k" }));
        writeFileSync(ruim, JSON.stringify({ project_id: "p" }));

        try {
            assert.deepEqual(lerContaDeServico(bom), {
                projectId: "p",
                clientEmail: "e",
                privateKey: "k",
                tokenUri: "https://oauth2.googleapis.com/token",
            });
            assert.throws(() => lerContaDeServico(ruim), /project_id, client_email e private_key/);
            assert.throws(() => lerContaDeServico(join(pasta, "nao-existe.json")), /Não foi possível ler/);
        } finally {
            rmSync(pasta, { recursive: true, force: true });
        }
    });

    test("configuração: arquivo do Firebase e hora dos avisos", () => {
        assert.equal(lerConfiguracao({}).contaDoFirebase, null);
        assert.equal(lerConfiguracao({}).horaDosAvisos, 8);
        assert.equal(lerConfiguracao({ FIREBASE_SERVICE_ACCOUNT: " c.json " }).contaDoFirebase, "c.json");
        assert.equal(lerConfiguracao({ HORA_DOS_AVISOS: "7" }).horaDosAvisos, 7);
        assert.throws(() => lerConfiguracao({ HORA_DOS_AVISOS: "25" }), /HORA_DOS_AVISOS/);
    });
});

describe("avisos do dia", () => {
    // Segunda-feira, 14/12/2026.
    const segunda = new Date(2026, 11, 14, 9, 0);

    test("pagamento, contas de hoje e de amanhã, e treino do dia", () => {
        const avisos = avisosDoDia(segunda, {
            renda: { valorMensal: 3000, diaDoPagamento: 14 },
            contas: [
                { id: "a", nome: "Aluguel", valor: 1200, dia: 14, categoria: "Moradia" },
                { id: "b", nome: "Internet", valor: 99.9, dia: 15, categoria: "Moradia" },
                { id: "c", nome: "Luz", valor: 150, dia: 20, categoria: "Moradia" },
            ],
            exercicios: [
                { id: "1", nome: "Supino", diasDaSemana: [1, 3] },
                { id: "2", nome: "Agachamento", diasDaSemana: [2] },
                { id: "3", nome: "Remada", diasDaSemana: [1] },
            ],
        });

        assert.deepEqual(
            avisos.map((aviso) => [aviso.chave, aviso.titulo, aviso.texto]),
            [
                ["pagamento:2026-12-14", "Hoje é dia do pagamento", "Sua renda de R$ 3.000,00 deve cair hoje."],
                ["conta:a:2026-12-14", "Aluguel vence hoje", "R$ 1.200,00 · Moradia"],
                ["conta:b:2026-12-14", "Internet vence amanhã", "R$ 99,90 · Moradia"],
                ["treino:2026-12-14", "Treino de hoje", "Supino, Remada"],
            ]
        );
        assert.deepEqual(avisos[1].destino, { tela: "Bills", params: { destaque: "a" } });
    });

    test("dia 31 vence no último dia de meses mais curtos; sem renda não avisa pagamento", () => {
        const avisos = avisosDoDia(new Date(2027, 1, 28, 9, 0), {
            renda: { valorMensal: 0, diaDoPagamento: 28 },
            contas: [{ id: "x", nome: "Cartão", valor: 10, dia: 31, categoria: "Outros" }],
            exercicios: [{ id: "1", nome: "Sem dia" }],
        });

        assert.deepEqual(avisos.map((aviso) => aviso.titulo), ["Cartão vence hoje"]);
    });
});

describe("envio e agendador", () => {
    beforeEach(() => {
        limparTabelas();
        configurarPush(null);
    });

    test("sem push configurado ou sem aparelhos, não envia nada", async () => {
        financas.salvarRenda({ valorMensal: 3000, diaDoPagamento: 14 });

        assert.deepEqual(await enviarParaTodos({ titulo: "a", texto: "b" }), { enviados: 0, falhas: 0, removidos: 0 });
        assert.deepEqual(await enviarAvisosDoDia({ agora: new Date(2026, 11, 14, 9) }), { avisos: 1, enviados: 0, falhas: 0 });

        configurarPush(clienteFalso());
        assert.deepEqual(await enviarAvisosDoDia({ agora: new Date(2026, 11, 14, 9) }), { avisos: 1, enviados: 0, falhas: 0 });
    });

    test("envia para todos, apaga token inválido e não repete o aviso no mesmo dia", async () => {
        const cliente = clienteFalso({ morto: { ok: false, invalido: true, erro: "404" } });

        configurarPush(cliente);
        dispositivos.registrarDispositivo("vivo", "android");
        dispositivos.registrarDispositivo("morto", "android");
        financas.salvarRenda({ valorMensal: 3000, diaDoPagamento: 14 });

        const primeiro = await enviarAvisosDoDia({ agora: new Date(2026, 11, 14, 9) });
        const repetido = await enviarAvisosDoDia({ agora: new Date(2026, 11, 14, 10) });
        const forcado = await enviarAvisosDoDia({ agora: new Date(2026, 11, 14, 10), forcar: true });

        assert.deepEqual(primeiro, { avisos: 1, enviados: 1, falhas: 1 });
        assert.deepEqual(repetido, { avisos: 1, enviados: 0, falhas: 0 });
        assert.equal(forcado.enviados, 1);
        assert.deepEqual(dispositivos.listarTokens(), ["vivo"]);
    });

    test("falha temporária não apaga o aparelho", async () => {
        configurarPush(clienteFalso({ t: { ok: false, invalido: false, erro: "500" } }));
        dispositivos.registrarDispositivo("t", "android");

        assert.deepEqual(await enviarParaTodos({ titulo: "a", texto: "b" }), { enviados: 0, falhas: 1, removidos: 0 });
        assert.deepEqual(dispositivos.listarTokens(), ["t"]);
    });

    test("agendador só roda a partir da hora mínima e pode ser parado", async () => {
        const cliente = clienteFalso();

        configurarPush(cliente);
        dispositivos.registrarDispositivo("t", "android");
        exercicios.definirDiasDaSemana(exercicios.criarExercicio("Supino").id, [1]);

        const pararCedo = iniciarAgendador({ intervaloMs: 60_000, horaMinima: 8, agora: () => new Date(2026, 11, 14, 6) });
        pararCedo();
        await new Promise((resolver) => setImmediate(resolver));
        assert.equal(cliente.enviados.length, 0);

        const parar = iniciarAgendador({ intervaloMs: 60_000, horaMinima: 8, agora: () => new Date(2026, 11, 14, 9) });
        parar();
        await new Promise((resolver) => setTimeout(resolver, 50));
        assert.deepEqual(cliente.enviados.map((envio) => envio.aviso.titulo), ["Treino de hoje"]);
    });
});

describe("rotas de notificações", () => {
    let servidor;
    let base;

    before(async () => {
        servidor = createServer(criarAplicacao({ token: null, origemCors: "*", https: false, registrar: () => {} }));
        await new Promise((resolver) => servidor.listen(0, "127.0.0.1", resolver));
        base = `http://127.0.0.1:${servidor.address().port}`;
    });

    after(() => new Promise((resolver) => servidor.close(resolver)));

    beforeEach(() => {
        limparTabelas();
        configurarPush(null);
    });

    async function chamar(caminho, metodo = "GET", corpo) {
        const resposta = await fetch(base + caminho, {
            method: metodo,
            headers: corpo === undefined ? {} : { "Content-Type": "application/json" },
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        const texto = await resposta.text();

        return { status: resposta.status, corpo: texto === "" ? null : JSON.parse(texto) };
    }

    test("registra, consulta e remove o aparelho, validando o corpo", async () => {
        assert.equal((await chamar("/api/dispositivos", "POST", { token: "abc", plataforma: "web" })).status, 400);
        assert.equal((await chamar("/api/dispositivos", "POST", { token: " ", plataforma: "android" })).status, 400);

        const registro = await chamar("/api/dispositivos", "POST", { token: "abc", plataforma: "android" });
        assert.deepEqual(registro, { status: 201, corpo: { registrado: true, configurado: false } });

        // Registrar de novo o mesmo aparelho não duplica.
        await chamar("/api/dispositivos", "POST", { token: "abc", plataforma: "android" });
        assert.deepEqual((await chamar("/api/notificacoes")).corpo, { configurado: false, dispositivos: 1 });

        assert.equal((await chamar("/api/dispositivos", "DELETE", { token: "abc" })).status, 204);
        assert.equal((await chamar("/api/notificacoes")).corpo.dispositivos, 0);
    });

    test("teste e avisos do dia explicam o que falta e enviam quando está pronto", async () => {
        const semPush = await chamar("/api/notificacoes/teste", "POST");
        assert.equal(semPush.status, 503);
        assert.match(semPush.corpo.erro, /FIREBASE_SERVICE_ACCOUNT/);

        const cliente = clienteFalso();
        configurarPush(cliente);

        const semAparelho = await chamar("/api/notificacoes/avisos-do-dia", "POST");
        assert.equal(semAparelho.status, 409);

        await chamar("/api/dispositivos", "POST", { token: "abc", plataforma: "android" });

        assert.deepEqual((await chamar("/api/notificacoes/teste", "POST")).corpo, { enviados: 1, falhas: 0, removidos: 0 });
        assert.equal(cliente.enviados[0].aviso.titulo, "MyHub");

        const avisos = await chamar("/api/notificacoes/avisos-do-dia", "POST");
        assert.equal(avisos.status, 200);
        assert.equal(typeof avisos.corpo.avisos, "number");
    });
});
