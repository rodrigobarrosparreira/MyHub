// Validação dos dados que chegam do aplicativo.
//
// Toda função lança ErroHttp(400, mensagem) quando o valor não serve. A
// mensagem é escrita para ser exibida direto ao usuário no celular.

import { ErroHttp } from "./http.js";

export function textoObrigatorio(valor, campo, tamanhoMaximo = 120) {
    if (typeof valor !== "string") {
        throw new ErroHttp(400, `O campo "${campo}" é obrigatório.`);
    }

    const limpo = valor.trim();

    if (limpo === "") {
        throw new ErroHttp(400, `O campo "${campo}" não pode ficar vazio.`);
    }

    if (limpo.length > tamanhoMaximo) {
        throw new ErroHttp(400, `O campo "${campo}" pode ter no máximo ${tamanhoMaximo} caracteres.`);
    }

    return limpo;
}

export function textoOpcional(valor, campo, tamanhoMaximo = 500) {
    if (valor === undefined || valor === null) {
        return "";
    }

    if (typeof valor !== "string") {
        throw new ErroHttp(400, `O campo "${campo}" deve ser um texto.`);
    }

    const limpo = valor.trim();

    if (limpo.length > tamanhoMaximo) {
        throw new ErroHttp(400, `O campo "${campo}" pode ter no máximo ${tamanhoMaximo} caracteres.`);
    }

    return limpo;
}

export function numeroPositivo(valor, campo, maximo = 1000) {
    const numero = typeof valor === "string" ? Number(valor.replace(",", ".")) : valor;

    if (typeof numero !== "number" || !Number.isFinite(numero)) {
        throw new ErroHttp(400, `O campo "${campo}" deve ser um número.`);
    }

    if (numero <= 0) {
        throw new ErroHttp(400, `O campo "${campo}" deve ser maior que zero.`);
    }

    if (numero > maximo) {
        throw new ErroHttp(400, `O campo "${campo}" deve ser menor ou igual a ${maximo}.`);
    }

    return numero;
}

export function inteiroPositivo(valor, campo, maximo = 1000) {
    const numero = numeroPositivo(valor, campo, maximo);

    if (!Number.isInteger(numero)) {
        throw new ErroHttp(400, `O campo "${campo}" deve ser um número inteiro.`);
    }

    return numero;
}

export function dataIso(valor, campo) {
    if (typeof valor !== "string" || valor.trim() === "") {
        throw new ErroHttp(400, `O campo "${campo}" é obrigatório.`);
    }

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
        throw new ErroHttp(400, `O campo "${campo}" não contém uma data válida.`);
    }

    return data.toISOString();
}

export function booleano(valor, campo) {
    if (typeof valor !== "boolean") {
        throw new ErroHttp(400, `O campo "${campo}" deve ser verdadeiro ou falso.`);
    }

    return valor;
}

export function textoOuNulo(valor, campo, tamanhoMaximo = 200) {
    if (valor === null || valor === undefined) {
        return null;
    }

    if (typeof valor !== "string") {
        throw new ErroHttp(400, `O campo "${campo}" deve ser um texto ou nulo.`);
    }

    const limpo = valor.trim();

    if (limpo === "") {
        return null;
    }

    if (limpo.length > tamanhoMaximo) {
        throw new ErroHttp(400, `O campo "${campo}" pode ter no máximo ${tamanhoMaximo} caracteres.`);
    }

    return limpo;
}
