// Acesso ao banco para o módulo de Finanças: transações importadas dos CSVs,
// regras de categoria escolhidas pelo usuário e a renda mensal.

import { randomUUID } from "node:crypto";
import { banco, CATEGORIAS_PADRAO } from "../db.js";

/** Prefixo das transações do Open Finance (mesmo de openfinance/converter.js). */
const PREFIXO_DO_OPEN_FINANCE = "pluggy:";

/**
 * Categorias que o app usa por conta própria e por isso não podem ser
 * excluídas: "Outros" recebe as transações de uma categoria excluída, e as
 * demais são escolhidas automaticamente na importação (entrada, Pix, fatura).
 */
export const CATEGORIAS_FIXAS = ["Outros", "Receitas", "Transferências", "Movimentação interna"];

export const MAXIMO_DE_CATEGORIAS = 40;

/**
 * Chave de uma descrição para as regras de categoria: minúsculas, sem acento e
 * sem a parcela ("Loja - Parcela 2/5" -> "loja"). É a mesma regra de
 * chaveDaDescricao em src/dominio/financas.ts.
 */
export function chaveDaDescricao(descricao) {
    return descricao
        .replace(/\s*-\s*parcela\s+\d+\/\d+\s*$/i, "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function converterTransacao(linha) {
    return {
        id: linha.id,
        origem: linha.origem,
        identificador: linha.identificador,
        data: linha.data,
        descricao: linha.descricao,
        forma: linha.forma,
        valor: linha.valor,
        tipo: linha.tipo,
        categoria: linha.categoria,
        apelido: linha.apelido ?? null,
    };
}

const COLUNAS = "id, origem, identificador, data, descricao, forma, valor, tipo, categoria, apelido";

/** Transações do mês ("AAAA-MM"), da mais recente para a mais antiga. */
export function listarTransacoes(mes) {
    return banco
        .prepare(
            `SELECT ${COLUNAS} FROM transacoes
             WHERE data LIKE ?
             ORDER BY data DESC, importado_em DESC, rowid DESC`
        )
        .all(`${mes}-%`)
        .map(converterTransacao);
}

export function obterTransacao(id) {
    const linha = banco.prepare(`SELECT ${COLUNAS} FROM transacoes WHERE id = ?`).get(id);

    return linha === undefined ? null : converterTransacao(linha);
}

function regrasDeCategoria() {
    const linhas = banco.prepare("SELECT chave, categoria FROM regras_de_categoria").all();

    return new Map(linhas.map((linha) => [linha.chave, linha.categoria]));
}

function regrasDeApelido() {
    const linhas = banco.prepare("SELECT chave, apelido FROM regras_de_apelido").all();

    return new Map(linhas.map((linha) => [linha.chave, linha.apelido]));
}

/**
 * Grava as transações de uma importação, tudo ou nada.
 *
 * As que já existem (mesma origem e identificador) são ignoradas, então
 * importar o mesmo arquivo duas vezes não duplica nada. A categoria escolhida
 * antes pelo usuário para o mesmo estabelecimento vale mais que a sugerida pelo
 * app, e o apelido lembrado para ele já vem preenchido.
 *
 * Exceção: uma transação do Open Finance que volta numa revisão com outra
 * descrição (o servidor passou a ler melhor o que o banco manda) tem só a
 * descrição atualizada. Categoria e apelido, que o usuário pode ter mexido,
 * ficam como estão.
 */
export function importarTransacoes(transacoes) {
    const regras = regrasDeCategoria();
    const apelidos = regrasDeApelido();
    const existentes = new Set(nomesDasCategorias());
    const agora = new Date().toISOString();
    const inserir = banco.prepare(
        `INSERT OR IGNORE INTO transacoes
            (id, origem, identificador, data, descricao, forma, valor, tipo, categoria, apelido, importado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const atualizarDescricao = banco.prepare(
        `UPDATE transacoes SET descricao = ?
         WHERE origem = ? AND identificador = ? AND descricao != ?`
    );

    let importadas = 0;

    banco.exec("BEGIN");

    try {
        for (const t of transacoes) {
            const sugerida =
                t.tipo === "interno" ? t.categoria : regras.get(chaveDaDescricao(t.descricao)) ?? t.categoria;
            // A sugestão do app pode apontar para uma categoria que o usuário
            // excluiu (ex.: "Lazer"); nesse caso a transação vai para "Outros".
            const categoria = existentes.has(sugerida) ? sugerida : "Outros";
            const apelido = apelidos.get(chaveDaDescricao(t.descricao)) ?? null;

            const resultado = inserir.run(
                randomUUID(),
                t.origem,
                t.identificador,
                t.data,
                t.descricao,
                t.forma,
                t.valor,
                t.tipo,
                categoria,
                apelido,
                agora
            );

            importadas += Number(resultado.changes);

            if (Number(resultado.changes) === 0 && t.identificador.startsWith(PREFIXO_DO_OPEN_FINANCE)) {
                atualizarDescricao.run(t.descricao, t.origem, t.identificador, t.descricao);
            }
        }

        banco.exec("COMMIT");
    } catch (erro) {
        banco.exec("ROLLBACK");
        throw erro;
    }

    return { importadas, repetidas: transacoes.length - importadas };
}

/**
 * Troca a categoria de uma transação.
 *
 * Com `lembrar`, a escolha vira regra: as outras transações do mesmo
 * estabelecimento mudam também, e as próximas importações já chegam certas.
 * Devolve null quando a transação não existe.
 */
export function mudarCategoria(id, categoria, lembrar) {
    const transacao = obterTransacao(id);

    if (transacao === null) {
        return null;
    }

    if (!lembrar) {
        banco.prepare("UPDATE transacoes SET categoria = ? WHERE id = ?").run(categoria, id);

        return { transacao: obterTransacao(id), alteradas: 1 };
    }

    const chave = chaveDaDescricao(transacao.descricao);
    const atualizar = banco.prepare("UPDATE transacoes SET categoria = ? WHERE id = ?");

    // A chave tira acentos, o que o SQL do SQLite não faz; por isso a
    // comparação é feita aqui. São poucas linhas (transações de uma pessoa).
    const mesmas = banco
        .prepare("SELECT id, descricao FROM transacoes WHERE tipo != 'interno'")
        .all()
        .filter((linha) => chaveDaDescricao(linha.descricao) === chave);

    banco.exec("BEGIN");

    try {
        banco
            .prepare(
                `INSERT INTO regras_de_categoria (chave, categoria) VALUES (?, ?)
                 ON CONFLICT (chave) DO UPDATE SET categoria = excluded.categoria`
            )
            .run(chave, categoria);

        for (const linha of mesmas) {
            atualizar.run(categoria, linha.id);
        }

        banco.exec("COMMIT");
    } catch (erro) {
        banco.exec("ROLLBACK");
        throw erro;
    }

    return { transacao: obterTransacao(id), alteradas: mesmas.length };
}

/** Tamanho máximo do apelido de uma transação. */
export const TAMANHO_DO_APELIDO = 60;

/**
 * Dá um apelido à transação ("O que foi?"); null apaga.
 *
 * Com `lembrar`, o apelido vira regra para o estabelecimento: as outras
 * transações dele que ainda não têm apelido recebem o mesmo, e as próximas
 * importações já chegam com ele. Apagar com `lembrar` desfaz a regra e tira o
 * apelido das outras que estavam com ele. Devolve null quando a transação não existe.
 */
export function definirApelido(id, apelido, lembrar) {
    const transacao = obterTransacao(id);

    if (transacao === null) {
        return null;
    }

    const gravar = banco.prepare("UPDATE transacoes SET apelido = ? WHERE id = ?");

    if (!lembrar) {
        gravar.run(apelido, id);

        return { transacao: obterTransacao(id), alteradas: 1 };
    }

    const chave = chaveDaDescricao(transacao.descricao);
    const regraAnterior = regrasDeApelido().get(chave) ?? null;

    // Só mexe nas outras que estão sem apelido ou com o da regra anterior:
    // um apelido escrito à mão numa transação específica é preservado.
    const mesmas = banco
        .prepare("SELECT id, descricao, apelido FROM transacoes WHERE id != ?")
        .all(id)
        .filter(
            (linha) =>
                chaveDaDescricao(linha.descricao) === chave &&
                (linha.apelido === null || linha.apelido === regraAnterior || linha.apelido === transacao.apelido)
        );

    banco.exec("BEGIN");

    try {
        if (apelido === null) {
            banco.prepare("DELETE FROM regras_de_apelido WHERE chave = ?").run(chave);
        } else {
            banco
                .prepare(
                    `INSERT INTO regras_de_apelido (chave, apelido) VALUES (?, ?)
                     ON CONFLICT (chave) DO UPDATE SET apelido = excluded.apelido`
                )
                .run(chave, apelido);
        }

        gravar.run(apelido, id);

        for (const linha of mesmas) {
            gravar.run(apelido, linha.id);
        }

        banco.exec("COMMIT");
    } catch (erro) {
        banco.exec("ROLLBACK");
        throw erro;
    }

    return { transacao: obterTransacao(id), alteradas: mesmas.length + 1 };
}

export function removerTransacao(id) {
    return banco.prepare("DELETE FROM transacoes WHERE id = ?").run(id).changes > 0;
}

/** Apaga as transações de um mês inteiro (para refazer uma importação). */
export function removerTransacoesDoMes(mes) {
    return Number(banco.prepare("DELETE FROM transacoes WHERE data LIKE ?").run(`${mes}-%`).changes);
}

const RENDA_PADRAO = { valorMensal: 0, diaDoPagamento: null };

export function obterRenda() {
    const linha = banco.prepare("SELECT valor FROM configuracoes WHERE chave = 'renda'").get();

    if (linha === undefined) {
        return { ...RENDA_PADRAO };
    }

    try {
        return { ...RENDA_PADRAO, ...JSON.parse(linha.valor) };
    } catch {
        return { ...RENDA_PADRAO };
    }
}

export function salvarRenda(renda) {
    banco
        .prepare(
            `INSERT INTO configuracoes (chave, valor) VALUES ('renda', ?)
             ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`
        )
        .run(JSON.stringify(renda));

    return obterRenda();
}

/** Total gasto no mês, em número positivo (estornos descontados). */
export function gastosDoMes(mes) {
    const linha = banco
        .prepare("SELECT COALESCE(SUM(valor), 0) AS total FROM transacoes WHERE tipo = 'gasto' AND data LIKE ?")
        .get(`${mes}-%`);

    return Math.round(-linha.total * 100) / 100 || 0;
}

// ---------------------------------------------------------------- categorias

function ordemPadrao(nome) {
    const posicao = CATEGORIAS_PADRAO.indexOf(nome);

    return posicao === -1 ? CATEGORIAS_PADRAO.length : posicao;
}

/** Nomes das categorias: primeiro as padrão (na ordem original), depois as criadas, em ordem alfabética. */
export function nomesDasCategorias() {
    return banco
        .prepare("SELECT nome FROM categorias")
        .all()
        .map((linha) => linha.nome)
        .sort((a, b) => ordemPadrao(a) - ordemPadrao(b) || a.localeCompare(b, "pt-BR"));
}

export function listarCategorias() {
    return nomesDasCategorias().map((nome) => ({ nome, fixa: CATEGORIAS_FIXAS.includes(nome) }));
}

export function existeCategoria(nome) {
    return banco.prepare("SELECT 1 FROM categorias WHERE nome = ?").get(nome) !== undefined;
}

/** Nome já usado, ignorando acento e maiúscula ("saude" conflita com "Saúde"). Devolve o nome existente ou null. */
export function categoriaParecida(nome) {
    const chave = chaveDaDescricao(nome);

    return nomesDasCategorias().find((existente) => chaveDaDescricao(existente) === chave) ?? null;
}

export function contarCategorias() {
    return banco.prepare("SELECT COUNT(*) AS total FROM categorias").get().total;
}

export function criarCategoria(nome) {
    banco.prepare("INSERT INTO categorias (nome, criada_em) VALUES (?, ?)").run(nome, new Date().toISOString());

    return { nome, fixa: false };
}

/**
 * Exclui uma categoria. As transações dela vão para "Outros" e as regras que
 * apontavam para ela deixam de existir (a próxima importação usa a sugestão do app).
 * Devolve quantas transações foram movidas.
 */
export function removerCategoria(nome) {
    let movidas = 0;

    banco.exec("BEGIN");

    try {
        movidas = Number(
            banco.prepare("UPDATE transacoes SET categoria = 'Outros' WHERE categoria = ?").run(nome).changes
        );
        banco.prepare("UPDATE contas_fixas SET categoria = 'Outros' WHERE categoria = ?").run(nome);
        banco.prepare("DELETE FROM regras_de_categoria WHERE categoria = ?").run(nome);
        banco.prepare("DELETE FROM categorias WHERE nome = ?").run(nome);
        banco.exec("COMMIT");
    } catch (erro) {
        banco.exec("ROLLBACK");
        throw erro;
    }

    return movidas;
}

// ---------------------------------------------------------------- histórico

function somarMesesNoServidor(mes, quantidade) {
    const [ano, numero] = mes.split("-").map(Number);
    const total = ano * 12 + (numero - 1) + quantidade;

    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/**
 * Totais de cada um dos `quantidade` meses que terminam em `ate` ("AAAA-MM"),
 * do mais antigo para o mais recente. Meses sem nenhuma transação também vêm,
 * com `temDados: false`, para o app não confundir "não importei" com "não gastei".
 */
export function historicoMensal(ate, quantidade) {
    const meses = Array.from({ length: quantidade }, (_, i) => somarMesesNoServidor(ate, i - quantidade + 1));
    const porMes = new Map(
        meses.map((mes) => [mes, { mes, temDados: false, gastos: 0, entradas: 0, categorias: new Map() }])
    );

    const linhas = banco
        .prepare(
            `SELECT substr(data, 1, 7) AS mes, tipo, categoria, SUM(valor) AS total
             FROM transacoes
             WHERE data >= ? AND data < ?
             GROUP BY mes, tipo, categoria`
        )
        .all(`${meses[0]}-01`, `${somarMesesNoServidor(ate, 1)}-01`);

    for (const linha of linhas) {
        const mes = porMes.get(linha.mes);

        if (mes === undefined) {
            continue;
        }

        mes.temDados = true;

        if (linha.tipo === "entrada") {
            mes.entradas += linha.total;
        } else if (linha.tipo === "gasto") {
            mes.gastos -= linha.total;
            mes.categorias.set(linha.categoria, (mes.categorias.get(linha.categoria) ?? 0) - linha.total);
        }
    }

    const centavos = (valor) => Math.round(valor * 100) / 100 || 0;

    return [...porMes.values()].map((mes) => ({
        mes: mes.mes,
        temDados: mes.temDados,
        gastos: centavos(mes.gastos),
        entradas: centavos(mes.entradas),
        categorias: [...mes.categorias.entries()]
            .map(([categoria, total]) => ({ categoria, total: centavos(total) }))
            .sort((a, b) => b.total - a.total),
    }));
}

// ---------------------------------------------------------------- contas fixas

function converterConta(linha) {
    return { id: linha.id, nome: linha.nome, valor: linha.valor, dia: linha.dia, categoria: linha.categoria };
}

/** Contas fixas, na ordem do dia de vencimento. */
export function listarContas() {
    return banco
        .prepare("SELECT id, nome, valor, dia, categoria FROM contas_fixas ORDER BY dia, nome")
        .all()
        .map(converterConta);
}

export function obterConta(id) {
    const linha = banco.prepare("SELECT id, nome, valor, dia, categoria FROM contas_fixas WHERE id = ?").get(id);

    return linha === undefined ? null : converterConta(linha);
}

export function criarConta(dados) {
    const id = randomUUID();

    banco
        .prepare("INSERT INTO contas_fixas (id, nome, valor, dia, categoria, criada_em) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, dados.nome, dados.valor, dados.dia, dados.categoria, new Date().toISOString());

    return obterConta(id);
}

export function atualizarConta(id, dados) {
    const resultado = banco
        .prepare("UPDATE contas_fixas SET nome = ?, valor = ?, dia = ?, categoria = ? WHERE id = ?")
        .run(dados.nome, dados.valor, dados.dia, dados.categoria, id);

    return resultado.changes === 0 ? null : obterConta(id);
}

export function removerConta(id) {
    return banco.prepare("DELETE FROM contas_fixas WHERE id = ?").run(id).changes > 0;
}
