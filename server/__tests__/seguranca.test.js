// Testes de unidade da camada de segurança e da configuração do backend.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErroHttp } from "../http.js";
import {
    aplicarCabecalhosDeSeguranca,
    exigirToken,
    extrairBearer,
    tokenConfere,
} from "../seguranca.js";
import { carregarArquivoEnv, lerConfiguracao } from "../config.js";

// Token apenas para teste, gerado aqui mesmo — não é credencial de nada.
const TOKEN_DE_TESTE = "token-de-teste-0123456789abcdef";

describe("extrairBearer", () => {
    test("lê o token do cabeçalho Authorization", () => {
        assert.equal(extrairBearer(`Bearer ${TOKEN_DE_TESTE}`), TOKEN_DE_TESTE);
        assert.equal(extrairBearer(`bearer ${TOKEN_DE_TESTE}`), TOKEN_DE_TESTE);
    });

    test("devolve null para cabeçalho ausente ou em outro formato", () => {
        assert.equal(extrairBearer(undefined), null);
        assert.equal(extrairBearer("Basic dXNlcjpzZW5oYQ=="), null);
        assert.equal(extrairBearer("Bearer"), null);
    });
});

describe("tokenConfere", () => {
    test("compara corretamente", () => {
        assert.equal(tokenConfere(TOKEN_DE_TESTE, TOKEN_DE_TESTE), true);
        assert.equal(tokenConfere("outro-valor", TOKEN_DE_TESTE), false);
        assert.equal(tokenConfere(null, TOKEN_DE_TESTE), false);
    });
});

describe("exigirToken", () => {
    const requisicao = (authorization) => ({ headers: { authorization } });

    test("modo aberto (sem token configurado) deixa passar", () => {
        assert.doesNotThrow(() => exigirToken(requisicao(undefined), null));
    });

    test("token correto passa e token errado/ausente dá 401", () => {
        assert.doesNotThrow(() => exigirToken(requisicao(`Bearer ${TOKEN_DE_TESTE}`), TOKEN_DE_TESTE));

        for (const cabecalho of [undefined, "Bearer errado"]) {
            assert.throws(
                () => exigirToken(requisicao(cabecalho), TOKEN_DE_TESTE),
                (erro) => erro instanceof ErroHttp && erro.status === 401
            );
        }
    });
});

describe("aplicarCabecalhosDeSeguranca", () => {
    function respostaFalsa() {
        const cabecalhos = {};
        return { cabecalhos, setHeader: (nome, valor) => (cabecalhos[nome] = valor) };
    }

    test("aplica os cabeçalhos básicos e HSTS só em HTTPS", () => {
        const http = respostaFalsa();
        aplicarCabecalhosDeSeguranca(http, { origemCors: "*", https: false });

        assert.equal(http.cabecalhos["X-Content-Type-Options"], "nosniff");
        assert.equal(http.cabecalhos["Cache-Control"], "no-store");
        assert.match(http.cabecalhos["Access-Control-Allow-Headers"], /Authorization/);
        assert.equal(http.cabecalhos["Strict-Transport-Security"], undefined);

        const https = respostaFalsa();
        aplicarCabecalhosDeSeguranca(https, { origemCors: "https://exemplo.com", https: true });

        assert.equal(https.cabecalhos["Access-Control-Allow-Origin"], "https://exemplo.com");
        assert.match(https.cabecalhos["Strict-Transport-Security"], /max-age=/);
    });
});

describe("lerConfiguracao", () => {
    test("usa valores padrão quando o ambiente está vazio", () => {
        assert.deepEqual(lerConfiguracao({}), {
            porta: 3333,
            host: "0.0.0.0",
            token: null,
            tls: null,
            origemCors: "*",
            contaDoFirebase: null,
            horaDosAvisos: 8,
            pluggy: null,
        });
    });

    test("lê token, porta, TLS e CORS do ambiente", () => {
        const configuracao = lerConfiguracao({
            PORT: "8443",
            API_TOKEN: ` ${TOKEN_DE_TESTE} `,
            TLS_CERT_FILE: "certs/cert.pem",
            TLS_KEY_FILE: "certs/key.pem",
            CORS_ORIGIN: "https://exemplo.com",
        });

        assert.equal(configuracao.porta, 8443);
        assert.equal(configuracao.token, TOKEN_DE_TESTE);
        assert.deepEqual(configuracao.tls, { certificado: "certs/cert.pem", chave: "certs/key.pem" });
        assert.equal(configuracao.origemCors, "https://exemplo.com");
    });

    test("recusa token curto e TLS incompleto", () => {
        assert.throws(() => lerConfiguracao({ API_TOKEN: "curto" }), /pelo menos 16/);
        assert.throws(() => lerConfiguracao({ TLS_CERT_FILE: "cert.pem" }), /juntos/);
    });
});

describe("carregarArquivoEnv", () => {
    test("devolve false quando o arquivo não existe", () => {
        assert.equal(carregarArquivoEnv(join(tmpdir(), "nao-existe-myhub.env")), false);
    });

    test("carrega as variáveis do arquivo", () => {
        const pasta = mkdtempSync(join(tmpdir(), "myhub-env-"));
        const arquivo = join(pasta, ".env");
        writeFileSync(arquivo, "MYHUB_TESTE_VARIAVEL=valor-do-arquivo\n");

        try {
            assert.equal(carregarArquivoEnv(arquivo), true);
            assert.equal(process.env.MYHUB_TESTE_VARIAVEL, "valor-do-arquivo");
        } finally {
            delete process.env.MYHUB_TESTE_VARIAVEL;
            rmSync(pasta, { recursive: true, force: true });
        }
    });
});
