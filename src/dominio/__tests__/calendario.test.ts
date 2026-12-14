import {
    FONTES_VAZIAS,
    dataLocal,
    descreverDia,
    descreverDiasDaSemana,
    diaNoMes,
    diasNoMes,
    montarEventos,
    semanasDoMes,
    tiposDoDia,
    totalDasContas,
} from "../calendario";
import { Exercicio } from "../../types/gym";
import { Transacao } from "../../types/financas";

// Datas locais construídas com new Date(ano, mês, dia, hora): o teste vale em
// qualquer fuso, porque o calendário trabalha no fuso do aparelho.
const local = (ano: number, mes: number, dia: number, hora = 12, minuto = 0) =>
    new Date(ano, mes - 1, dia, hora, minuto).toISOString();

describe("datas do calendário", () => {
    test("dias no mês e vencimento no último dia", () => {
        expect(diasNoMes("2026-02")).toBe(28);
        expect(diasNoMes("2028-02")).toBe(29);
        expect(diasNoMes("2026-11")).toBe(30);
        expect(diaNoMes("2026-02", 31)).toBe("2026-02-28");
        expect(diaNoMes("2026-11", 5)).toBe("2026-11-05");
    });

    test("semanas começam no domingo e completam com dias vizinhos", () => {
        // Novembro de 2026 começa num domingo e tem 30 dias: 5 semanas.
        const novembro = semanasDoMes("2026-11");

        expect(novembro).toHaveLength(5);
        expect(novembro[0][0]).toEqual({ data: "2026-11-01", doMes: true });
        expect(novembro[4][1]).toEqual({ data: "2026-11-30", doMes: true });
        expect(novembro[4][2]).toEqual({ data: "2026-12-01", doMes: false });

        // Agosto de 2026 começa num sábado: precisa de 6 semanas.
        const agosto = semanasDoMes("2026-08");
        expect(agosto).toHaveLength(6);
        expect(agosto[0][0]).toEqual({ data: "2026-07-26", doMes: false });
        expect(agosto[0][6]).toEqual({ data: "2026-08-01", doMes: true });

        // Fevereiro de 2026 começa num domingo e tem 28 dias: 4 semanas exatas.
        expect(semanasDoMes("2026-02")).toHaveLength(4);
    });

    test("textos de data", () => {
        expect(dataLocal(new Date(2026, 11, 25))).toBe("2026-12-25");
        expect(descreverDia("2026-12-25")).toBe("sexta-feira, 25 de dezembro");
        expect(descreverDiasDaSemana([5, 1, 3])).toBe("seg, qua, sex");
        expect(descreverDiasDaSemana([])).toBe("Sem dia fixo");
        expect(descreverDiasDaSemana(undefined)).toBe("Sem dia fixo");
    });
});

describe("montarEventos", () => {
    const supino: Exercicio = {
        id: "ex1",
        nome: "Supino",
        // Segunda (1) e quarta (3).
        diasDaSemana: [1, 3],
        registros: [
            { id: "r1", data: local(2026, 11, 2, 7), peso: 40, series: 3, repeticoes: 10 },
            // Sábado, fora do plano: aparece como feito.
            { id: "r2", data: local(2026, 11, 7, 7), peso: 42, series: 3, repeticoes: 8 },
            { id: "r3", data: local(2026, 10, 30, 7), peso: 38, series: 3, repeticoes: 10 },
        ],
    };

    const gasto = (id: string, data: string, valor: number, tipo: Transacao["tipo"] = "gasto"): Transacao => ({
        id,
        origem: "conta",
        identificador: id,
        data,
        descricao: id,
        forma: "Débito",
        valor,
        tipo,
        categoria: "Outros",
    });

    const fontes = {
        ...FONTES_VAZIAS,
        feriados: [
            { date: "2026-11-02", name: "Finados", type: "national" },
            { date: "2026-12-25", name: "Natal", type: "national" },
        ],
        lembretes: [
            { id: "l2", titulo: "Dentista", texto: "", quando: local(2026, 11, 2, 15, 30), concluido: false, notificacaoId: null },
            { id: "l1", titulo: "Remédio", texto: "Tomar com água", quando: local(2026, 11, 2, 8, 0), concluido: true, notificacaoId: null },
            { id: "l3", titulo: "Outro mês", texto: "", quando: local(2026, 12, 2), concluido: false, notificacaoId: null },
        ],
        exercicios: [supino, { id: "ex2", nome: "Remada", registros: [] }],
        transacoes: [
            gasto("a", "2026-11-02", -30),
            gasto("b", "2026-11-02", -20.5),
            gasto("estorno", "2026-11-03", 10),
            gasto("fatura", "2026-11-02", -800, "interno"),
            gasto("salario", "2026-11-02", 3000, "entrada"),
            gasto("outubro", "2026-10-02", -99),
        ],
        renda: { valorMensal: 3500, diaDoPagamento: 31 },
        contas: [{ id: "c1", nome: "Aluguel", valor: 1200, dia: 2, categoria: "Moradia" }],
    };

    test("junta todas as fontes no dia certo, em ordem", () => {
        const eventos = montarEventos(fontes, "2026-11");
        const dia2 = eventos.get("2026-11-02") ?? [];

        expect(dia2.map((e) => [e.tipo, e.titulo])).toEqual([
            ["feriado", "Finados"],
            ["conta", "Aluguel"],
            ["lembrete", "Remédio"],
            ["lembrete", "Dentista"],
            ["treino", "Supino"],
            ["gastos", "Gastos do dia"],
        ]);

        const [feriado, conta, remedio, dentista, treino, gastos] = dia2;

        expect(feriado.destino).toEqual({ tela: "Holidays", params: { ano: 2026, data: "2026-11-02" } });
        expect(conta).toMatchObject({ detalhe: "R$ 1.200,00 · Moradia", destino: { tela: "Bills", params: { destaque: "c1" } } });
        expect(remedio).toMatchObject({ hora: "08:00", feito: true, detalhe: "Tomar com água" });
        expect(dentista).toMatchObject({ hora: "15:30", feito: false, detalhe: null });
        expect(dentista.destino).toEqual({ tela: "Reminders", params: { destaque: "l2" } });
        expect(treino).toMatchObject({ feito: true, detalhe: "Feito: 40 kg · 3x10" });
        expect(treino.destino).toEqual({ tela: "Exercise", params: { id: "ex1", nome: "Supino" } });
        // Só gastos: a fatura paga (interno) e o salário (entrada) não entram.
        expect(gastos).toMatchObject({ detalhe: "R$ 50,50 · 2 transações" });
        expect(gastos.destino).toEqual({ tela: "Finances", params: { mes: "2026-11", dia: "2026-11-02" } });
    });

    test("treinos planejados em todas as segundas e quartas, e feitos fora do plano", () => {
        const eventos = montarEventos(fontes, "2026-11");
        const treinos = [...eventos.values()].flat().filter((e) => e.tipo === "treino");

        // Novembro de 2026: 5 segundas (2, 9, 16, 23, 30) + 4 quartas + o sábado 7.
        expect(treinos).toHaveLength(10);
        expect(treinos.find((e) => e.data === "2026-11-04")).toMatchObject({ feito: false, detalhe: "Treino planejado" });
        expect(treinos.find((e) => e.data === "2026-11-07")).toMatchObject({ feito: true, detalhe: "Feito: 42 kg · 3x8" });
        // Remada não tem dia nem registro: não aparece.
        expect(treinos.some((e) => e.titulo === "Remada")).toBe(false);
    });

    test("pagamento no dia 31 cai no último dia; estorno sozinho não vira gasto", () => {
        const eventos = montarEventos(fontes, "2026-11");

        expect(eventos.get("2026-11-30")?.find((e) => e.tipo === "pagamento")).toMatchObject({
            titulo: "Dia do pagamento",
            detalhe: "R$ 3.500,00",
            destino: { tela: "Finances", params: { mes: "2026-11" } },
        });
        expect(eventos.get("2026-11-03")).toBeUndefined();
    });

    test("só eventos do mês pedido", () => {
        const dezembro = montarEventos(fontes, "2026-12");

        expect(dezembro.get("2026-12-25")?.[0].titulo).toBe("Natal");
        // 2/12/2026 é quarta: o Supino planejado também aparece.
        expect(dezembro.get("2026-12-02")?.map((e) => e.titulo)).toEqual(["Aluguel", "Outro mês", "Supino"]);
        expect([...dezembro.values()].flat().some((e) => e.tipo === "gastos")).toBe(false);
    });

    test("renda sem dia de pagamento e sem valor", () => {
        const semDia = montarEventos({ ...FONTES_VAZIAS, renda: { valorMensal: 3000, diaDoPagamento: null } }, "2026-11");
        const semValor = montarEventos({ ...FONTES_VAZIAS, renda: { valorMensal: 0, diaDoPagamento: 5 } }, "2026-11");

        expect(semDia.size).toBe(0);
        expect(semValor.get("2026-11-05")?.[0].detalhe).toBeNull();
    });

    test("tipos do dia para os pontinhos e total das contas", () => {
        const eventos = montarEventos(fontes, "2026-11");

        expect(tiposDoDia(eventos.get("2026-11-02"))).toEqual(["feriado", "conta", "lembrete", "treino", "gastos"]);
        expect(tiposDoDia(undefined)).toEqual([]);
        expect(
            totalDasContas([
                { id: "1", nome: "A", valor: 10.1, dia: 1, categoria: "Outros" },
                { id: "2", nome: "B", valor: 20.2, dia: 1, categoria: "Outros" },
            ])
        ).toBe(30.3);
    });
});
