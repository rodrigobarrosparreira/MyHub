// Testes de unidade das validações do backend (server/validacao.js).

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { ErroHttp } from "../http.js";
import {
    booleano,
    dataIso,
    inteiroPositivo,
    numeroPositivo,
    textoObrigatorio,
    textoOpcional,
    textoOuNulo,
} from "../validacao.js";

function lancaErro400(funcao, trechoDaMensagem) {
    assert.throws(funcao, (erro) => {
        assert.ok(erro instanceof ErroHttp);
        assert.equal(erro.status, 400);
        assert.match(erro.message, trechoDaMensagem);
        return true;
    });
}

describe("textoObrigatorio", () => {
    test("devolve o texto sem espaços nas pontas", () => {
        assert.equal(textoObrigatorio("  Supino  ", "nome"), "Supino");
    });

    test("recusa ausente, vazio e longo demais", () => {
        lancaErro400(() => textoObrigatorio(undefined, "nome"), /obrigatório/);
        lancaErro400(() => textoObrigatorio("   ", "nome"), /não pode ficar vazio/);
        lancaErro400(() => textoObrigatorio("x".repeat(81), "nome", 80), /no máximo 80/);
    });
});

describe("textoOpcional", () => {
    test("ausente vira texto vazio", () => {
        assert.equal(textoOpcional(undefined, "detalhes"), "");
        assert.equal(textoOpcional(null, "detalhes"), "");
    });

    test("recusa tipo errado e texto longo", () => {
        lancaErro400(() => textoOpcional(42, "detalhes"), /deve ser um texto/);
        lancaErro400(() => textoOpcional("x".repeat(11), "detalhes", 10), /no máximo 10/);
    });

    test("limpa espaços", () => {
        assert.equal(textoOpcional("  oi ", "detalhes"), "oi");
    });
});

describe("numeroPositivo e inteiroPositivo", () => {
    test("aceita número e texto com vírgula", () => {
        assert.equal(numeroPositivo(12.5, "peso"), 12.5);
        assert.equal(numeroPositivo("12,5", "peso"), 12.5);
    });

    test("recusa não numérico, zero, negativo e acima do máximo", () => {
        lancaErro400(() => numeroPositivo("abc", "peso"), /deve ser um número/);
        lancaErro400(() => numeroPositivo(0, "peso"), /maior que zero/);
        lancaErro400(() => numeroPositivo(-3, "peso"), /maior que zero/);
        lancaErro400(() => numeroPositivo(1001, "peso", 1000), /menor ou igual a 1000/);
    });

    test("inteiroPositivo recusa fração", () => {
        assert.equal(inteiroPositivo(3, "séries"), 3);
        lancaErro400(() => inteiroPositivo(2.5, "séries"), /inteiro/);
    });
});

describe("dataIso", () => {
    test("normaliza para ISO", () => {
        assert.equal(dataIso("2030-01-02T03:04:05Z", "quando"), "2030-01-02T03:04:05.000Z");
    });

    test("recusa vazio e data inválida", () => {
        lancaErro400(() => dataIso("", "quando"), /obrigatório/);
        lancaErro400(() => dataIso("ontem", "quando"), /data válida/);
    });
});

describe("booleano e textoOuNulo", () => {
    test("booleano só aceita true/false", () => {
        assert.equal(booleano(true, "concluido"), true);
        lancaErro400(() => booleano("sim", "concluido"), /verdadeiro ou falso/);
    });

    test("textoOuNulo trata vazio como nulo", () => {
        assert.equal(textoOuNulo(undefined, "id"), null);
        assert.equal(textoOuNulo("   ", "id"), null);
        assert.equal(textoOuNulo(" abc ", "id"), "abc");
        lancaErro400(() => textoOuNulo(1, "id"), /texto ou nulo/);
        lancaErro400(() => textoOuNulo("x".repeat(5), "id", 4), /no máximo 4/);
    });
});
