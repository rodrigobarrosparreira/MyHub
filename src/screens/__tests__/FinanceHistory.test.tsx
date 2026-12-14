import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import FinanceHistory from "../FinanceHistory";
import { buscarHistorico } from "../../api/financas";
import { ErroDeApi } from "../../api/http";
import { MesDoHistorico } from "../../types/financas";

jest.mock("../../api/financas");
const buscarMock = jest.mocked(buscarHistorico);
const navegacao = { navigate: jest.fn() };

function mes(nome: string, categorias: Record<string, number>, temDados = true): MesDoHistorico {
    const lista = Object.entries(categorias).map(([categoria, total]) => ({ categoria, total }));

    return { mes: nome, temDados, gastos: lista.reduce((s, c) => s + c.total, 0), entradas: 0, categorias: lista };
}

const HISTORICO = [
    mes("2026-06", {}, false),
    mes("2026-07", {}, false),
    mes("2026-08", { Alimentação: 400, Transporte: 100, Lazer: 60 }),
    mes("2026-09", {}, false),
    mes("2026-10", { Alimentação: 600, Transporte: 100, Lazer: 40 }),
    mes("2026-11", { Alimentação: 700, Transporte: 95, Pets: 80 }),
];

async function renderizar(mesInicial = "2026-11") {
    await render(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        <FinanceHistory navigation={navegacao as any} route={{ key: "h", name: "FinanceHistory", params: { mes: mesInicial } } as any} />
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    buscarMock.mockReset();
    buscarMock.mockResolvedValue(HISTORICO);
});

describe("<FinanceHistory />", () => {
    test("mostra o total, a comparação com a média e as categorias", async () => {
        await renderizar();

        // No destaque do topo e na tabela mês a mês.
        expect(await screen.findAllByText("R$ 875,00")).toHaveLength(2);
        expect(buscarMock).toHaveBeenCalledWith("2026-11", 6);
        // No seletor e na tabela mês a mês.
        expect(screen.getAllByText("Novembro de 2026")).toHaveLength(2);
        expect(screen.getByText("R$ 225,00 acima da média dos 2 meses anteriores.")).toBeOnTheScreen();

        // Linha da média e valor só na barra do mês escolhido.
        expect(screen.getByText("média R$ 650,00")).toBeOnTheScreen();
        expect(screen.getByText("R$ 875")).toBeOnTheScreen();

        expect(screen.getByText("+R$ 200,00 (+40%)")).toBeOnTheScreen();
        expect(screen.getByText("R$ 700,00 · média R$ 500,00")).toBeOnTheScreen();
        expect(screen.getByText("não tinha antes")).toBeOnTheScreen();
        // "na média" e "abaixo da média" aparecem nas categorias e na tabela mês a mês.
        expect(screen.getAllByText("na média").length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText("-R$ 50,00 (-100%)")).toBeOnTheScreen();
        expect(screen.getAllByText("abaixo da média").length).toBeGreaterThanOrEqual(2);
    });

    test("tocar numa barra mostra o valor; mês sem dados avisa", async () => {
        await renderizar();
        await screen.findByText("Por categoria");

        expect(screen.getByText("Toque numa barra para ver o valor.")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Outubro de 2026: R$ 740,00"));
        expect(screen.getByText("Outubro de 2026: R$ 740,00")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Setembro de 2026: sem dados"));
        expect(screen.getByText("Setembro de 2026: nenhum extrato importado")).toBeOnTheScreen();

        // Tocar de novo na mesma barra esconde o valor.
        await fireEvent.press(screen.getByLabelText("Setembro de 2026: sem dados"));
        expect(screen.getByText("Toque numa barra para ver o valor.")).toBeOnTheScreen();
    });

    test("escolher uma categoria mostra ela mês a mês, com o peso no total", async () => {
        await renderizar();
        await screen.findByText("Por categoria");

        expect(screen.getByText("Todos os gastos · últimos 6 meses")).toBeOnTheScreen();
        expect(screen.queryByText(/Ver transações de/)).toBeNull();

        // Chip "Transporte" no seletor do gráfico.
        await fireEvent.press(screen.getAllByText("Transporte")[0]);

        expect(screen.getByText("Transporte · últimos 6 meses")).toBeOnTheScreen();
        // Média dos outros meses com dados: agosto e outubro (100 e 100).
        expect(screen.getByText("média R$ 100,00")).toBeOnTheScreen();
        expect(screen.getByText("R$ 95")).toBeOnTheScreen();
        expect(screen.getByText("Transporte foi 11% dos gastos de novembro (nos outros meses, 16%).")).toBeOnTheScreen();
        expect(screen.getByText("R$ 100,00 · 18% do mês")).toBeOnTheScreen();
        expect(screen.getAllByText("sem dados").length).toBe(3);

        await fireEvent.press(screen.getByText("Ver transações de Transporte em novembro"));
        expect(navegacao.navigate).toHaveBeenCalledWith("Finances", { mes: "2026-11", categoria: "Transporte" });

        await fireEvent.press(screen.getByText("Todas"));
        expect(screen.getByText("Todos os gastos · últimos 6 meses")).toBeOnTheScreen();
    });

    test("tocar numa linha de Por categoria leva a categoria para o gráfico", async () => {
        await renderizar();
        await screen.findByText("Por categoria");

        await fireEvent.press(screen.getByText("R$ 80,00 · média R$ 0,00"));

        expect(screen.getByText("Pets · últimos 6 meses")).toBeOnTheScreen();
        expect(screen.getByText("Pets foi 9% dos gastos de novembro (nos outros meses, 0%).")).toBeOnTheScreen();
    });

    test("troca de mês busca outra janela", async () => {
        await renderizar();
        await screen.findByText("Por categoria");

        await fireEvent.press(screen.getByLabelText("Mês anterior"));
        await waitFor(() => expect(buscarMock).toHaveBeenLastCalledWith("2026-10", 6));

        await fireEvent.press(screen.getByLabelText("Próximo mês"));
        await waitFor(() => expect(buscarMock).toHaveBeenLastCalledWith("2026-11", 6));
    });

    test("sem meses anteriores pede para importar", async () => {
        buscarMock.mockResolvedValue([mes("2026-10", {}, false), mes("2026-11", { Lazer: 30 })]);

        await renderizar();

        expect(await screen.findByText("Importe os meses anteriores para comparar com a média.")).toBeOnTheScreen();
        expect(screen.queryByText("Por categoria")).toBeNull();
        expect(screen.queryByText(/^média/)).toBeNull();
    });

    test("erro do servidor com opção de tentar de novo", async () => {
        buscarMock.mockRejectedValueOnce(new ErroDeApi("Servidor desligado", null, true));

        await renderizar();

        expect(await screen.findByText("Servidor desligado")).toBeOnTheScreen();
        await fireEvent.press(screen.getByText("Tentar novamente"));
        expect(await screen.findByText("Por categoria")).toBeOnTheScreen();
    });
});
