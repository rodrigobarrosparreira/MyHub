// Rotas do módulo de Finanças.
//
// O CSV é lido no aplicativo (src/dominio/financas.ts); o servidor recebe as
// transações já interpretadas, confere cada campo e grava.
//
// Com o Open Finance ligado, as transações também chegam sozinhas
// (openfinance/sincronizacao.js); /sincronizacao mostra a situação e pede uma
// rodada na hora.

import { ErroHttp, lerCorpo, responderJson, responderSemConteudo } from "../http.js";
import { booleano, textoObrigatorio, textoOuNulo } from "../validacao.js";
import * as repositorio from "../repositorios/financas.js";
import {
    inicioParaImportacao,
    sincronizacaoConfigurada,
    sincronizar,
    situacaoParaOApp,
} from "../openfinance/sincronizacao.js";
import { PREFIXO_DO_IDENTIFICADOR } from "../openfinance/converter.js";

const ORIGENS = ["cartao", "conta"];
const TIPOS = ["gasto", "entrada", "interno"];

// Tamanho máximo do nome de uma categoria.
const TAMANHO_DO_NOME = 30;

// O app manda a importação em partes; cada parte cabe no limite de 100 KB do corpo.
export const TRANSACOES_POR_ENVIO = 300;

function mesDaUrl(requisicao) {
    const mes = new URL(requisicao.url, "http://localhost").searchParams.get("mes");

    return validarMes(mes);
}

function validarMes(mes) {
    if (typeof mes !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
        throw new ErroHttp(400, 'Informe o mês no formato AAAA-MM (ex.: "mes=2026-11").');
    }

    return mes;
}

function umDe(valor, opcoes, campo) {
    if (!opcoes.includes(valor)) {
        throw new ErroHttp(400, `O campo "${campo}" tem um valor inválido.`);
    }

    return valor;
}

function dataDoDia(valor, campo) {
    if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        throw new ErroHttp(400, `O campo "${campo}" deve estar no formato AAAA-MM-DD.`);
    }

    const data = new Date(`${valor}T00:00:00Z`);

    if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) {
        throw new ErroHttp(400, `O campo "${campo}" não contém uma data válida.`);
    }

    return valor;
}

function valorEmReais(valor, campo) {
    if (typeof valor !== "number" || !Number.isFinite(valor) || Math.abs(valor) > 10_000_000) {
        throw new ErroHttp(400, `O campo "${campo}" deve ser um valor em reais.`);
    }

    return Math.round(valor * 100) / 100;
}

/** O prefixo "pluggy:" é reservado para as transações do Open Finance. */
function semPrefixoDoOpenFinance(identificador) {
    if (identificador.startsWith(PREFIXO_DO_IDENTIFICADOR)) {
        throw new ErroHttp(400, 'O campo "identificador" tem um valor inválido.');
    }

    return identificador;
}

/**
 * Separa as transações do CSV que caem no período que já vem do Open Finance
 * (a partir da data de início de cada origem). Gravar as duas somaria o mesmo
 * gasto duas vezes, com identificadores diferentes.
 */
function separarPeriodoSincronizado(transacoes) {
    const inicio = inicioParaImportacao();

    if (inicio === null) {
        return { aGravar: transacoes, daSincronizacao: 0 };
    }

    const aGravar = transacoes.filter((t) => t.data < inicio[t.origem]);

    return { aGravar, daSincronizacao: transacoes.length - aGravar.length };
}

function lerTransacao(item, posicao) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
        throw new ErroHttp(400, `A transação ${posicao} não é um objeto.`);
    }

    return {
        origem: umDe(item.origem, ORIGENS, "origem"),
        identificador: semPrefixoDoOpenFinance(textoObrigatorio(item.identificador, "identificador", 300)),
        data: dataDoDia(item.data, "data"),
        descricao: textoObrigatorio(item.descricao, "descrição", 200),
        forma: textoObrigatorio(item.forma, "forma", 40),
        valor: valorEmReais(item.valor, "valor"),
        tipo: umDe(item.tipo, TIPOS, "tipo"),
        // Categoria que não existe mais (o usuário excluiu) vira "Outros" ao gravar.
        categoria: textoObrigatorio(item.categoria, "categoria", TAMANHO_DO_NOME),
    };
}

function lerRenda(corpo) {
    const valorMensal = corpo.valorMensal;
    const dia = corpo.diaDoPagamento ?? null;

    if (typeof valorMensal !== "number" || !Number.isFinite(valorMensal) || valorMensal < 0 || valorMensal > 10_000_000) {
        throw new ErroHttp(400, 'O campo "valorMensal" deve ser um valor em reais.');
    }

    if (dia !== null && (!Number.isInteger(dia) || dia < 1 || dia > 31)) {
        throw new ErroHttp(400, 'O campo "diaDoPagamento" deve ser um número de 1 a 31.');
    }

    return { valorMensal: Math.round(valorMensal * 100) / 100, diaDoPagamento: dia };
}

function lerConta(corpo) {
    const nome = textoObrigatorio(corpo.nome, "nome", 60);
    const valor = corpo.valor;
    const dia = corpo.dia;
    const categoria = textoObrigatorio(corpo.categoria, "categoria", TAMANHO_DO_NOME);

    if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor > 10_000_000) {
        throw new ErroHttp(400, 'O campo "valor" deve ser um valor em reais maior que zero.');
    }

    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
        throw new ErroHttp(400, 'O campo "dia" deve ser um número de 1 a 31.');
    }

    if (!repositorio.existeCategoria(categoria)) {
        throw new ErroHttp(400, `A categoria "${categoria}" não existe.`);
    }

    return { nome, valor: Math.round(valor * 100) / 100, dia, categoria };
}

export const rotasDeFinancas = [
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/sincronizacao$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, situacaoParaOApp());
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/financas\/sincronizacao$/,
        // Pede uma rodada agora e responde quando ela termina. Os dados no
        // Pluggy só mudam 1 vez por dia; o botão serve para não esperar as 6 h.
        async acao(requisicao, resposta) {
            if (!sincronizacaoConfigurada()) {
                throw new ErroHttp(
                    409,
                    "A sincronização com o banco não está configurada no servidor (veja PLUGGY_* no server/.env)."
                );
            }

            const resultado = await sincronizar();

            responderJson(resposta, 200, { ...resultado, situacao: situacaoParaOApp() });
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/contas$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.listarContas());
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/financas\/contas$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 201, repositorio.criarConta(lerConta(await lerCorpo(requisicao))));
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/financas\/contas\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            const conta = repositorio.atualizarConta(id, lerConta(await lerCorpo(requisicao)));

            if (conta === null) {
                throw new ErroHttp(404, "Conta não encontrada.");
            }

            responderJson(resposta, 200, conta);
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/financas\/contas\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            if (!repositorio.removerConta(id)) {
                throw new ErroHttp(404, "Conta não encontrada.");
            }

            responderSemConteudo(resposta);
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/historico$/,
        async acao(requisicao, resposta) {
            const parametros = new URL(requisicao.url, "http://localhost").searchParams;
            const ate = validarMes(parametros.get("ate"));
            const quantidade = parametros.get("meses") === null ? 6 : Number(parametros.get("meses"));

            if (!Number.isInteger(quantidade) || quantidade < 2 || quantidade > 24) {
                throw new ErroHttp(400, 'O parâmetro "meses" deve ser um número de 2 a 24.');
            }

            responderJson(resposta, 200, repositorio.historicoMensal(ate, quantidade));
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/categorias$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.listarCategorias());
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/financas\/categorias$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);
            const nome = textoObrigatorio(corpo.nome, "nome", TAMANHO_DO_NOME).replace(/\s+/g, " ");
            const parecida = repositorio.categoriaParecida(nome);

            if (parecida !== null) {
                throw new ErroHttp(409, `Já existe a categoria "${parecida}".`);
            }

            if (repositorio.contarCategorias() >= repositorio.MAXIMO_DE_CATEGORIAS) {
                throw new ErroHttp(400, `Você pode ter no máximo ${repositorio.MAXIMO_DE_CATEGORIAS} categorias.`);
            }

            responderJson(resposta, 201, repositorio.criarCategoria(nome));
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/financas\/categorias\/([^/]+)$/,
        async acao(requisicao, resposta, [nome]) {
            if (repositorio.CATEGORIAS_FIXAS.includes(nome)) {
                throw new ErroHttp(400, `A categoria "${nome}" é usada pelo app e não pode ser excluída.`);
            }

            if (!repositorio.existeCategoria(nome)) {
                throw new ErroHttp(404, "Categoria não encontrada.");
            }

            responderJson(resposta, 200, { movidas: repositorio.removerCategoria(nome) });
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/transacoes$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.listarTransacoes(mesDaUrl(requisicao)));
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/financas\/transacoes$/,
        async acao(requisicao, resposta) {
            const apagadas = repositorio.removerTransacoesDoMes(mesDaUrl(requisicao));

            responderJson(resposta, 200, { apagadas });
        },
    },
    {
        metodo: "POST",
        padrao: /^\/api\/financas\/importacoes$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);

            if (!Array.isArray(corpo.transacoes) || corpo.transacoes.length === 0) {
                throw new ErroHttp(400, 'O campo "transacoes" deve ser uma lista com pelo menos um item.');
            }

            if (corpo.transacoes.length > TRANSACOES_POR_ENVIO) {
                throw new ErroHttp(400, `Envie no máximo ${TRANSACOES_POR_ENVIO} transações por vez.`);
            }

            // Tudo é conferido antes de gravar: um item inválido recusa o envio inteiro.
            const transacoes = corpo.transacoes.map((item, i) => lerTransacao(item, i + 1));
            const { aGravar, daSincronizacao } = separarPeriodoSincronizado(transacoes);
            const resultado =
                aGravar.length === 0 ? { importadas: 0, repetidas: 0 } : repositorio.importarTransacoes(aGravar);

            responderJson(resposta, 201, { ...resultado, daSincronizacao });
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/financas\/transacoes\/([^/]+)\/apelido$/,
        // "O que foi?": nome escrito pelo usuário. Vazio ou null apaga.
        async acao(requisicao, resposta, [id]) {
            const corpo = await lerCorpo(requisicao);
            const apelido = textoOuNulo(corpo.apelido, "apelido", repositorio.TAMANHO_DO_APELIDO);
            const lembrar = corpo.lembrar === undefined ? false : booleano(corpo.lembrar, "lembrar");
            const resultado = repositorio.definirApelido(id, apelido?.replace(/\s+/g, " ") ?? null, lembrar);

            if (resultado === null) {
                throw new ErroHttp(404, "Transação não encontrada.");
            }

            responderJson(resposta, 200, resultado);
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/financas\/transacoes\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            const corpo = await lerCorpo(requisicao);
            const categoria = textoObrigatorio(corpo.categoria, "categoria", TAMANHO_DO_NOME);

            if (!repositorio.existeCategoria(categoria)) {
                throw new ErroHttp(400, `A categoria "${categoria}" não existe.`);
            }

            const lembrar = corpo.lembrar === undefined ? false : booleano(corpo.lembrar, "lembrar");
            const resultado = repositorio.mudarCategoria(id, categoria, lembrar);

            if (resultado === null) {
                throw new ErroHttp(404, "Transação não encontrada.");
            }

            responderJson(resposta, 200, resultado);
        },
    },
    {
        metodo: "DELETE",
        padrao: /^\/api\/financas\/transacoes\/([^/]+)$/,
        async acao(requisicao, resposta, [id]) {
            if (!repositorio.removerTransacao(id)) {
                throw new ErroHttp(404, "Transação não encontrada.");
            }

            responderSemConteudo(resposta);
        },
    },
    {
        metodo: "GET",
        padrao: /^\/api\/financas\/renda$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, repositorio.obterRenda());
        },
    },
    {
        metodo: "PUT",
        padrao: /^\/api\/financas\/renda$/,
        async acao(requisicao, resposta) {
            const corpo = await lerCorpo(requisicao);

            responderJson(resposta, 200, repositorio.salvarRenda(lerRenda(corpo)));
        },
    },
];
