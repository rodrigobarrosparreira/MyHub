import {
    avisoDaSincronizacao,
    descreverQuando,
    descreverResultadoDaImportacao,
    descreverSincronizacao,
    categorizar,
    filtrarPorDia,
    limparApelido,
    nomeDaTransacao,
    validarConta,
    categoriasDoHistorico,
    descreverFatia,
    serieMensal,
    compararMeses,
    descreverComparacao,
    descreverDiferenca,
    chaveDaDescricao,
    descreverImportacao,
    descreverUsoDaRenda,
    filtrarPorCategoria,
    detectarFormato,
    formatarData,
    formatarMoeda,
    importarCsv,
    interpretarDescricaoDoExtrato,
    lerCsv,
    lerData,
    lerValor,
    mesDe,
    nomeDoMes,
    resumirMes,
    somarMeses,
    validarNomeDaCategoria,
    validarRenda,
} from "../financas";
import { MesDoHistorico, Sincronizacao, Transacao } from "../../types/financas";

// Arquivos de exemplo com dados INVENTADOS, no mesmo formato que o Nubank
// exporta. Nunca use um extrato real nos testes: ele iria para o repositório.

const EXTRATO = [
    "Data,Valor,Identificador,Descrição",
    "01/11/2026,-4.50,id-1,Compra no débito - MP *PADARIA DO BAIRRO",
    "01/11/2026,-29.90,id-2,Compra no débito via NuPay - EBW*NETFLIX",
    "03/11/2026,-21.50,id-3,Transferência enviada pelo Pix - EMPRESA DE ONIBUS LTDA - 00.000.000/0001-00 - BANCO EXEMPLO (0000) Agência: 1 Conta: 1-1",
    "05/11/2026,2500.00,id-4,Transferência recebida pelo Pix - EMPRESA FICTICIA - 00.000.000/0001-00 - BANCO EXEMPLO (0000) Agência: 1 Conta: 2-2",
    "07/11/2026,-99.99,id-5,Compra no débito - 039 - LOJA QUALQUER",
    "10/11/2026,-800.00,id-6,Pagamento de fatura",
    "11/11/2026,-200.00,id-7,Aplicação RDB",
].join("\n");

const FATURA = [
    "date,title,amount",
    "2026-11-02,iFood,45.90",
    "2026-11-02,Uber *Trip,18.30",
    "2026-11-02,Uber *Trip,18.30",
    "2026-11-04,Loja de Roupas - Parcela 2/5,120.00",
    "2026-11-06,Estorno de compra,-18.30",
    "2026-11-10,Pagamento recebido,-800.00",
].join("\r\n");

describe("lerCsv", () => {
    test("separa colunas, respeita aspas e descarta linhas vazias", () => {
        expect(lerCsv('﻿a,b\r\n"x, y","diz ""oi"""\n\n')).toEqual([
            ["a", "b"],
            ["x, y", 'diz "oi"'],
        ]);
    });

    test("aceita outro separador", () => {
        expect(lerCsv("a;b\n1;2", ";")).toEqual([
            ["a", "b"],
            ["1", "2"],
        ]);
    });
});

describe("lerValor", () => {
    test.each([
        ["-4.50", -4.5],
        ["45,90", 45.9],
        ["- 1.234,56", -1234.56],
        ["R$ 1,234.56", 1234.56],
        ["1234", 1234],
        ["+10", 10],
    ])("%s -> %d", (texto, esperado) => {
        expect(lerValor(texto)).toBe(esperado);
    });

    test.each(["", "abc", "1.2.3,4,5", "R$"])("%s não é valor", (texto) => {
        expect(lerValor(texto)).toBeNaN();
    });
});

describe("lerData", () => {
    test("aceita os dois formatos do Nubank", () => {
        expect(lerData("01/11/2026")).toBe("2026-11-01");
        expect(lerData("2026-11-03")).toBe("2026-11-03");
    });

    test("recusa datas que não existem ou em outro formato", () => {
        expect(lerData("31/02/2026")).toBeNull();
        expect(lerData("1/11/2026")).toBeNull();
        expect(lerData("ontem")).toBeNull();
    });
});

describe("detectarFormato", () => {
    test("reconhece pelo cabeçalho, sem ligar para acento ou maiúscula", () => {
        expect(detectarFormato(["date", "title", "amount"])).toBe("fatura");
        expect(detectarFormato(["Data", "Valor", "Identificador", "Descricao"])).toBe("extrato");
        expect(detectarFormato(["nome", "valor"])).toBeNull();
    });
});

describe("interpretarDescricaoDoExtrato", () => {
    test("Pix guarda só o nome, sem documento nem conta", () => {
        const resultado = interpretarDescricaoDoExtrato(
            "Transferência enviada pelo Pix - FULANO DE TAL - •••.000.000-•• - BANCO (0000) Agência: 1 Conta: 1-1"
        );

        expect(resultado).toEqual({ forma: "Pix", descricao: "FULANO DE TAL", tipo: null });
    });

    test.each([
        ["Compra no débito - 039 - LOJA", "Débito", "039 - LOJA", null],
        ["Pagamento de fatura", "Fatura", "Pagamento da fatura", "interno"],
        ["Resgate RDB", "Caixinha", "Resgate RDB", "interno"],
        ["Dinheiro guardado", "Caixinha", "Dinheiro guardado", "interno"],
        ["Transferência Recebida - FULANO - BANCO", "Transferência", "FULANO", null],
        ["Pagamento de boleto efetuado - CONTA DE LUZ", "Boleto", "CONTA DE LUZ", null],
        ["Estorno - LOJA", "Estorno", "LOJA", "gasto"],
        ["Algo novo do banco", "Conta", "Algo novo do banco", null],
    ])("%s", (texto, forma, descricao, tipo) => {
        expect(interpretarDescricaoDoExtrato(texto)).toEqual({ forma, descricao, tipo });
    });
});

describe("categorizar", () => {
    test("usa as palavras conhecidas, da mais específica para a mais geral", () => {
        expect(categorizar("MP *EMPORIO1018", "gasto", "Débito")).toBe("Alimentação");
        expect(categorizar("Mercado Livre", "gasto", "Cartão")).toBe("Compras");
        expect(categorizar("Amazon Prime", "gasto", "Cartão")).toBe("Assinaturas");
        expect(categorizar("IOF de compra internacional", "gasto", "Cartão")).toBe("Taxas");
        expect(categorizar("Farmácia São João", "gasto", "Cartão")).toBe("Saúde");
    });

    test("sem palavra conhecida, decide pelo tipo e pela forma", () => {
        expect(categorizar("Pagamento da fatura", "interno", "Fatura")).toBe("Movimentação interna");
        expect(categorizar("FULANO", "entrada", "Pix")).toBe("Receitas");
        expect(categorizar("FULANO", "gasto", "Pix")).toBe("Transferências");
        expect(categorizar("LOJA X", "gasto", "Débito")).toBe("Outros");
    });

    test("chave da descrição ignora parcela, acento e caixa", () => {
        expect(chaveDaDescricao("Loja Ação - Parcela 2/5")).toBe("loja acao");
    });
});

describe("importarCsv", () => {
    test("lê o extrato da conta", () => {
        const resultado = importarCsv(EXTRATO);

        expect(resultado.ok).toBe(true);
        if (!resultado.ok) return;

        const { formato, transacoes, ignoradas } = resultado.valor;

        expect(formato).toBe("extrato");
        expect(ignoradas).toBe(0);
        expect(transacoes).toHaveLength(7);
        expect(transacoes[0]).toEqual({
            origem: "conta",
            identificador: "id-1",
            data: "2026-11-01",
            descricao: "MP *PADARIA DO BAIRRO",
            forma: "Débito",
            valor: -4.5,
            tipo: "gasto",
            categoria: "Alimentação",
        });
        expect(transacoes[1].categoria).toBe("Assinaturas");
        expect(transacoes[2]).toMatchObject({ descricao: "EMPRESA DE ONIBUS LTDA", forma: "Pix", categoria: "Transferências" });
        expect(transacoes[3]).toMatchObject({ tipo: "entrada", valor: 2500, categoria: "Receitas" });
        expect(transacoes[5]).toMatchObject({ tipo: "interno", descricao: "Pagamento da fatura" });
        expect(transacoes[6].tipo).toBe("interno");
    });

    test("lê a fatura: compra vira negativa, estorno abate e pagamento é interno", () => {
        const resultado = importarCsv(FATURA);

        expect(resultado.ok).toBe(true);
        if (!resultado.ok) return;

        const { formato, transacoes } = resultado.valor;

        expect(formato).toBe("fatura");
        expect(transacoes[0]).toMatchObject({
            origem: "cartao",
            valor: -45.9,
            tipo: "gasto",
            forma: "Cartão",
            categoria: "Alimentação",
        });
        // Duas corridas iguais no mesmo dia continuam sendo duas transações.
        expect(transacoes[1].identificador).toBe("2026-11-02|uber *trip|18.30|1");
        expect(transacoes[2].identificador).toBe("2026-11-02|uber *trip|18.30|2");
        expect(transacoes[4]).toMatchObject({ valor: 18.3, tipo: "gasto" });
        expect(transacoes[5]).toMatchObject({ tipo: "interno", descricao: "Pagamento da fatura" });
    });

    test("reimportar o mesmo arquivo gera os mesmos identificadores", () => {
        const primeira = importarCsv(FATURA);
        const segunda = importarCsv(FATURA);

        expect(primeira.ok && segunda.ok).toBe(true);
        if (!primeira.ok || !segunda.ok) return;

        expect(segunda.valor.transacoes.map((t) => t.identificador)).toEqual(
            primeira.valor.transacoes.map((t) => t.identificador)
        );
    });

    test("aceita ponto e vírgula e conta linhas inválidas", () => {
        const resultado = importarCsv("date;title;amount\n2026-11-02;Café;5,50\nontem;Erro;1\n2026-11-03;;2");

        expect(resultado.ok).toBe(true);
        if (!resultado.ok) return;

        expect(resultado.valor.transacoes).toHaveLength(1);
        expect(resultado.valor.transacoes[0].valor).toBe(-5.5);
        expect(resultado.valor.ignoradas).toBe(2);
    });

    test("linha do extrato sem identificador é ignorada", () => {
        const resultado = importarCsv("Data,Valor,Identificador,Descrição\n01/11/2026,-1.00,,Compra\n01/11/2026,-1.00,x,Compra");

        expect(resultado.ok && resultado.valor.ignoradas).toBe(1);
    });

    test.each([
        ["", "O arquivo está vazio."],
        ["nome,valor\nA,1", "Não reconheci o arquivo."],
        ["date,title,amount\n", "O arquivo não tem nenhuma transação."],
        ["date,title,amount\nx,y,z", "Nenhuma linha do arquivo pôde ser lida."],
    ])("recusa arquivo inválido (%#)", (texto, mensagem) => {
        const resultado = importarCsv(texto);

        expect(resultado.ok).toBe(false);
        if (resultado.ok) return;

        expect(resultado.mensagem).toContain(mensagem);
    });

    test("recusa arquivo grande ou com linhas demais", () => {
        const grande = importarCsv("x".repeat(2 * 1024 * 1024 + 1));
        const comprido = importarCsv("date,title,amount\n" + "2026-11-02,A,1\n".repeat(5001));

        expect(!grande.ok && grande.mensagem).toContain("grande demais");
        expect(!comprido.ok && comprido.mensagem).toContain("linhas demais");
    });

    test("descreve a importação para a confirmação", () => {
        const fatura = importarCsv(FATURA);
        const umaLinha = importarCsv("date,title,amount\n2026-11-02,Café,5\nerro,x,1\nerro,y,2");

        expect(fatura.ok && descreverImportacao(fatura.valor)).toBe(
            "Fatura do cartão: 6 transações de 02/11/2026 a 10/11/2026."
        );
        expect(umaLinha.ok && descreverImportacao(umaLinha.valor)).toBe(
            "Fatura do cartão: 1 transação de 02/11/2026 a 02/11/2026. 2 linhas foram ignoradas por estar incompleta."
        );

        const extrato = importarCsv("Data,Valor,Identificador,Descrição\n01/11/2026,-1.00,a,X\n01/11/2026,-1.00,,X");
        expect(extrato.ok && descreverImportacao(extrato.valor)).toContain("1 linha foi ignorada");
    });
});

describe("resumirMes", () => {
    function transacao(valor: number, tipo: Transacao["tipo"], categoria: string): Transacao {
        return {
            id: `${valor}-${categoria}`,
            origem: "conta",
            identificador: "x",
            data: "2026-11-01",
            descricao: "x",
            forma: "Pix",
            valor,
            tipo,
            categoria,
        };
    }

    test("soma entradas e gastos, ignora movimentação interna e agrupa por categoria", () => {
        const resumo = resumirMes(
            [
                transacao(3000, "entrada", "Receitas"),
                transacao(-100.1, "gasto", "Alimentação"),
                transacao(-50.2, "gasto", "Alimentação"),
                transacao(-300, "gasto", "Moradia"),
                transacao(20, "gasto", "Compras"),
                transacao(-800, "interno", "Movimentação interna"),
            ],
            { valorMensal: 1000, diaDoPagamento: 5 }
        );

        expect(resumo).toEqual({
            entradas: 3000,
            gastos: 430.3,
            saldo: 2569.7,
            porCategoria: [
                { categoria: "Moradia", total: 300, quantidade: 1 },
                { categoria: "Alimentação", total: 150.3, quantidade: 2 },
            ],
            fracaoDaRenda: 0.4303,
        });
    });

    test("filtra pela categoria escolhida, ou devolve todas", () => {
        const lista = [
            transacao(-10, "gasto", "Outros"),
            transacao(-20, "gasto", "Lazer"),
            transacao(-30, "gasto", "Outros"),
        ];

        expect(filtrarPorCategoria(lista, "Outros").map((t) => t.valor)).toEqual([-10, -30]);
        expect(filtrarPorCategoria(lista, null)).toBe(lista);
        expect(filtrarPorCategoria(lista, "Saúde")).toEqual([]);
    });

    test("sem renda informada não calcula a fração", () => {
        expect(resumirMes([], { valorMensal: 0, diaDoPagamento: null }).fracaoDaRenda).toBeNull();
    });
});

describe("descreverUsoDaRenda", () => {
    test("três situações", () => {
        expect(descreverUsoDaRenda(null)).toContain("Informe sua renda");
        expect(descreverUsoDaRenda(0.454)).toBe("45% da renda já foi gasto.");
        expect(descreverUsoDaRenda(1.2)).toBe("Os gastos passaram a renda em 20%.");
    });
});

describe("validarRenda", () => {
    test("aceita valor em reais e dia opcional", () => {
        expect(validarRenda("3.500,00", "5")).toEqual({ ok: true, valor: { valorMensal: 3500, diaDoPagamento: 5 } });
        expect(validarRenda("", "")).toEqual({ ok: true, valor: { valorMensal: 0, diaDoPagamento: null } });
    });

    test.each([
        ["abc", "", "Digite a renda"],
        ["-10", "", "Digite a renda"],
        ["99999999", "", "alto demais"],
        ["3000", "32", "de 1 a 31"],
        ["3000", "1.5", "de 1 a 31"],
    ])("recusa %s / %s", (valor, dia, mensagem) => {
        const resultado = validarRenda(valor, dia);

        expect(!resultado.ok && resultado.mensagem).toContain(mensagem);
    });
});

describe("meses e formatação", () => {
    test("mês atual, soma de meses e nome", () => {
        expect(mesDe(new Date(2026, 10, 15))).toBe("2026-11");
        expect(somarMeses("2026-12", 1)).toBe("2027-01");
        expect(somarMeses("2026-01", -1)).toBe("2025-12");
        expect(nomeDoMes("2026-03")).toBe("Março de 2026");
        expect(formatarData("2026-11-05")).toBe("05/11/2026");
    });

    test("formata dinheiro em reais", () => {
        expect(formatarMoeda(1234.5)).toBe("R$ 1.234,50");
        expect(formatarMoeda(-20)).toBe("-R$ 20,00");
        expect(formatarMoeda(0)).toBe("R$ 0,00");
        expect(formatarMoeda(1000000)).toBe("R$ 1.000.000,00");
    });
});

describe("validarNomeDaCategoria", () => {
    const existentes = ["Saúde", "Outros"];

    test("limpa espaços e aceita nome novo", () => {
        expect(validarNomeDaCategoria("  Pets   e vet ", existentes)).toEqual({ ok: true, valor: "Pets e vet" });
    });

    test.each([
        ["", "Escreva o nome"],
        ["x".repeat(31), "no máximo 30"],
        ["SAUDE", 'Já existe a categoria "Saúde"'],
    ])("recusa %s", (nome, mensagem) => {
        const resultado = validarNomeDaCategoria(nome, existentes);

        expect(!resultado.ok && resultado.mensagem).toContain(mensagem);
    });
});

describe("compararMeses", () => {
    function mes(nome: string, categorias: Record<string, number>, temDados = true): MesDoHistorico {
        const lista = Object.entries(categorias).map(([categoria, total]) => ({ categoria, total }));

        return {
            mes: nome,
            temDados,
            gastos: lista.reduce((soma, c) => soma + c.total, 0),
            entradas: 0,
            categorias: lista,
        };
    }

    const historico = [
        mes("2026-08", { Alimentação: 400, Transporte: 100, Lazer: 60 }),
        mes("2026-09", {}, false), // não importado: não entra na média
        mes("2026-10", { Alimentação: 600, Transporte: 100, Lazer: 40 }),
        mes("2026-11", { Alimentação: 700, Transporte: 95, Pets: 80 }),
    ];

    test("compara cada categoria com a média dos meses que têm dados", () => {
        const comparacao = compararMeses(historico, "2026-11");

        expect(comparacao.mesesNaMedia).toBe(2);
        expect(comparacao.mediaDosGastos).toBe(650);
        expect(comparacao.gastos).toBe(875);
        expect(comparacao.diferenca).toBe(225);
        expect(comparacao.situacao).toBe("acima");

        expect(comparacao.categorias).toEqual([
            { categoria: "Alimentação", atual: 700, media: 500, diferenca: 200, fracao: 0.4, situacao: "acima" },
            { categoria: "Pets", atual: 80, media: 0, diferenca: 80, fracao: null, situacao: "nova" },
            // R$ 5 a menos (5%): dentro da média.
            { categoria: "Transporte", atual: 95, media: 100, diferenca: -5, fracao: -0.05, situacao: "na-media" },
            { categoria: "Lazer", atual: 0, media: 50, diferenca: -50, fracao: -1, situacao: "abaixo" },
        ]);
    });

    test("diferença pequena em reais não conta como fora da média", () => {
        const pequeno = compararMeses([mes("2026-10", { Café: 20 }), mes("2026-11", { Café: 28 })], "2026-11");

        // 40% a mais, mas só R$ 8: abaixo do limite de R$ 10.
        expect(pequeno.categorias[0].situacao).toBe("na-media");
    });

    test("sem meses anteriores com dados não há comparação", () => {
        const comparacao = compararMeses([mes("2026-10", {}, false), mes("2026-11", { Lazer: 10 })], "2026-11");

        expect(comparacao).toMatchObject({ mesesNaMedia: 0, mediaDosGastos: null, situacao: null, categorias: [] });
        expect(descreverComparacao(comparacao)).toContain("Importe os meses anteriores");
    });

    test("mês escolhido sem dados conta como zero", () => {
        const comparacao = compararMeses([mes("2026-10", { Lazer: 100 })], "2026-11");

        expect(comparacao.gastos).toBe(0);
        expect(comparacao.situacao).toBe("abaixo");
    });

    test("frases de resumo", () => {
        expect(descreverComparacao(compararMeses(historico, "2026-11"))).toBe(
            "R$ 225,00 acima da média dos 2 meses anteriores."
        );
        expect(descreverComparacao(compararMeses([mes("2026-10", { A: 100 }), mes("2026-11", { A: 50 })], "2026-11"))).toBe(
            "R$ 50,00 abaixo do mês anterior."
        );
        expect(descreverComparacao(compararMeses([mes("2026-10", { A: 100 }), mes("2026-11", { A: 102 })], "2026-11"))).toBe(
            "Parecido com o mês anterior (R$ 100,00)."
        );
        expect(descreverComparacao(compararMeses([mes("2026-10", {}), mes("2026-11", { A: 50 })], "2026-11"))).toBe(
            "Não havia gastos no mês anterior."
        );

        const tresMeses = [mes("2026-08", { A: 100 }), mes("2026-09", { A: 100 }), mes("2026-10", { A: 100 }), mes("2026-11", { A: 105 })];
        expect(descreverComparacao(compararMeses(tresMeses, "2026-11"))).toBe(
            "Dentro da média dos 3 meses anteriores (R$ 100,00)."
        );
        const semGastoAntes = [mes("2026-09", {}), mes("2026-10", {}), mes("2026-11", { A: 50 })];
        expect(descreverComparacao(compararMeses(semGastoAntes, "2026-11"))).toBe("Não havia gastos nos meses anteriores.");
    });

    test("descreve a diferença com sinal e porcentagem", () => {
        expect(descreverDiferenca(120, 0.35)).toBe("+R$ 120,00 (+35%)");
        expect(descreverDiferenca(-40, -0.2)).toBe("-R$ 40,00 (-20%)");
        expect(descreverDiferenca(80, null)).toBe("+R$ 80,00");
        expect(descreverDiferenca(0, 0)).toBe("R$ 0,00 (0%)");
    });
});

describe("serieMensal", () => {
    function mes(nome: string, categorias: Record<string, number>, temDados = true): MesDoHistorico {
        const lista = Object.entries(categorias).map(([categoria, total]) => ({ categoria, total }));

        return { mes: nome, temDados, gastos: lista.reduce((s, c) => s + c.total, 0), entradas: 0, categorias: lista };
    }

    const historico = [
        mes("2026-08", { Transporte: 100, Alimentação: 900 }),
        mes("2026-09", {}, false),
        mes("2026-10", { Transporte: 100, Alimentação: 400 }),
        mes("2026-11", { Transporte: 400, Alimentação: 600 }),
    ];

    test("valores, fatia do mês e situação de cada mês contra os outros", () => {
        const serie = serieMensal(historico, "Transporte", "2026-11");

        expect(serie.media).toBe(100);
        expect(serie.fatiaMedia).toBeCloseTo((0.1 + 0.2) / 2);
        expect(serie.pontos).toEqual([
            { mes: "2026-08", temDados: true, valor: 100, fatia: 0.1, situacao: "abaixo" },
            { mes: "2026-09", temDados: false, valor: 0, fatia: null, situacao: null },
            { mes: "2026-10", temDados: true, valor: 100, fatia: 0.2, situacao: "abaixo" },
            { mes: "2026-11", temDados: true, valor: 400, fatia: 0.4, situacao: "acima" },
        ]);
        expect(descreverFatia(serie, "2026-11")).toBe("Transporte foi 40% dos gastos de novembro (nos outros meses, 15%).");
    });

    test("sem categoria usa o total e não tem fatia", () => {
        const serie = serieMensal(historico, null, "2026-11");

        expect(serie.pontos.map((p) => p.valor)).toEqual([1000, 0, 500, 1000]);
        expect(serie.media).toBe(750);
        expect(serie.fatiaMedia).toBeNull();
        expect(descreverFatia(serie, "2026-11")).toBeNull();
    });

    test("um mês só: sem base para comparar", () => {
        const serie = serieMensal([mes("2026-11", { Lazer: 50 })], "Lazer", "2026-11");

        expect(serie.media).toBeNull();
        expect(serie.pontos[0].situacao).toBeNull();
        expect(descreverFatia(serie, "2026-11")).toBe("Lazer foi 100% dos gastos de novembro.");
        expect(descreverFatia(serie, "2026-10")).toBeNull();
    });

    test("categorias do período, da maior para a menor", () => {
        expect(categoriasDoHistorico(historico)).toEqual(["Alimentação", "Transporte"]);
        expect(categoriasDoHistorico([mes("2026-11", { Estorno: -5 })])).toEqual([]);
    });
});

describe("contas fixas e filtro por dia", () => {
    test("valida o formulário da conta", () => {
        expect(validarConta("  Aluguel ", "1.200,00", "5", "Moradia")).toEqual({
            ok: true,
            valor: { nome: "Aluguel", valor: 1200, dia: 5, categoria: "Moradia" },
        });

        for (const [args, mensagem] of [
            [["", "10", "5", "Moradia"], "Escreva o nome"],
            [["x".repeat(61), "10", "5", "Moradia"], "no máximo 60"],
            [["A", "zero", "5", "Moradia"], "Digite o valor"],
            [["A", "0", "5", "Moradia"], "Digite o valor"],
            [["A", "10", "", "Moradia"], "de 1 a 31"],
            [["A", "10", "32", "Moradia"], "de 1 a 31"],
            [["A", "10", "5", null], "Escolha uma categoria"],
        ] as [[string, string, string, string | null], string][]) {
            const resultado = validarConta(...args);
            expect(!resultado.ok && resultado.mensagem).toContain(mensagem);
        }
    });

    test("filtra transações de um dia", () => {
        const base: Transacao = {
            id: "1",
            origem: "conta",
            identificador: "1",
            data: "2026-11-05",
            descricao: "x",
            forma: "Pix",
            valor: -1,
            tipo: "gasto",
            categoria: "Outros",
        };
        const lista = [base, { ...base, id: "2", data: "2026-11-06" }];

        expect(filtrarPorDia(lista, "2026-11-05").map((t) => t.id)).toEqual(["1"]);
        expect(filtrarPorDia(lista, null)).toBe(lista);
    });
});

describe("Open Finance", () => {
    const base: Sincronizacao = {
        configurada: true,
        emAndamento: false,
        ultimaTentativa: null,
        ultimoSucesso: null,
        importadas: 0,
        erro: null,
        inicio: null,
        bancos: [],
    };

    test("resultado da importação do CSV", () => {
        expect(descreverResultadoDaImportacao({ importadas: 3, repetidas: 0, daSincronizacao: 0 })).toBe(
            "3 transações importadas."
        );
        expect(descreverResultadoDaImportacao({ importadas: 3, repetidas: 2, daSincronizacao: 0 })).toBe(
            "3 novas · 2 já estavam salvas."
        );
        expect(descreverResultadoDaImportacao({ importadas: 0, repetidas: 0, daSincronizacao: 4 })).toBe(
            "0 novas · 4 já vêm do banco (Open Finance)."
        );
    });

    test("quanto tempo atrás", () => {
        const agora = new Date(2026, 11, 15, 14, 30);
        const iso = (...partes: [number, number, number, number, number]) => new Date(...partes).toISOString();

        expect(descreverQuando(iso(2026, 11, 15, 14, 30), agora)).toBe("agora há pouco");
        expect(descreverQuando(iso(2026, 11, 15, 14, 5), agora)).toBe("há 25 min");
        expect(descreverQuando(iso(2026, 11, 15, 9, 0), agora)).toBe("há 5 h");
        expect(descreverQuando(iso(2026, 11, 14, 22, 7), agora)).toBe("ontem às 22:07");
        expect(descreverQuando(iso(2026, 11, 2, 9, 5), agora)).toBe("em 02/12 às 09:05");
    });

    test("linha da situação", () => {
        const agora = new Date(2026, 11, 15, 14, 30);
        const sucesso = new Date(2026, 11, 15, 14, 0).toISOString();

        expect(descreverSincronizacao(base, agora)).toBe("Ainda não sincronizou com o banco.");
        expect(descreverSincronizacao({ ...base, ultimaTentativa: sucesso }, agora)).toBe(
            "Não foi possível sincronizar com o banco."
        );
        expect(descreverSincronizacao({ ...base, emAndamento: true }, agora)).toBe("Sincronizando com o banco...");
        expect(descreverSincronizacao({ ...base, ultimoSucesso: sucesso }, agora)).toBe(
            "Sincronizado há 30 min · nenhuma transação nova."
        );
        expect(descreverSincronizacao({ ...base, ultimoSucesso: sucesso, importadas: 1 }, agora)).toContain(
            "1 transação nova."
        );
        expect(descreverSincronizacao({ ...base, ultimoSucesso: sucesso, importadas: 7 }, agora)).toContain(
            "7 transações novas."
        );
    });

    test("aviso: autorização vencida antes de erro genérico", () => {
        const banco = { nome: "Nubank", situacao: "ok" as const, atualizadoNoBanco: null, erro: null };

        expect(avisoDaSincronizacao({ ...base, bancos: [banco] })).toBeNull();
        expect(avisoDaSincronizacao({ ...base, erro: "Sem internet." })).toBe("Sem internet.");
        expect(
            avisoDaSincronizacao({ ...base, erro: "Sem internet.", bancos: [{ ...banco, situacao: "reconectar" }] })
        ).toBe("A autorização do Open Finance venceu (Nubank). Reconecte em meu.pluggy.ai.");
    });
});

describe("apelido da transação", () => {
    test("nome mostrado: apelido quando há, senão o do banco", () => {
        expect(nomeDaTransacao({ descricao: "PIX Marketplace", apelido: "Capinha" })).toBe("Capinha");
        expect(nomeDaTransacao({ descricao: "PIX Marketplace", apelido: null })).toBe("PIX Marketplace");
        expect(nomeDaTransacao({ descricao: "PIX Marketplace", apelido: "   " })).toBe("PIX Marketplace");
        expect(nomeDaTransacao({ descricao: "PIX Marketplace" })).toBe("PIX Marketplace");
    });

    test("limpa o texto digitado; vazio apaga", () => {
        expect(limparApelido("  Capinha   do   celular ")).toBe("Capinha do celular");
        expect(limparApelido("   ")).toBeNull();
        expect(limparApelido("x".repeat(80))).toHaveLength(60);
    });
});
