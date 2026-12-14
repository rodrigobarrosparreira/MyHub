import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Calendar from "../Calendar";
import { buscarFeriados } from "../../api/feriados";
import { listarExercicios } from "../../api/exercicios";
import { listarContas, listarTransacoes, obterRenda } from "../../api/financas";
import { useLembretes } from "../../state";
import { mesDe, somarMeses } from "../../dominio/financas";
import { ErroDeApi } from "../../api/http";
import { esquecerFeriadosGuardados } from "../../api/calendario";

jest.mock("../../api/feriados", () => ({ buscarFeriados: jest.fn() }));
jest.mock("../../api/exercicios", () => ({ listarExercicios: jest.fn() }));
jest.mock("../../api/financas", () => ({
    listarContas: jest.fn(),
    listarTransacoes: jest.fn(),
    obterRenda: jest.fn(),
}));
jest.mock("../../state", () => ({ useLembretes: jest.fn() }));

// Os dados ficam no dia 10 do mês atual: o calendário abre no mês de hoje.
const mes = mesDe();
const [ano, numero] = mes.split("-").map(Number);
const dia10 = `${mes}-10`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const rotuloDoDia10 = new RegExp(`, 10 de ${MESES[numero - 1]}, (\\d+) eventos?$`);

const navegacao = { navigate: jest.fn() };
const recarregar = jest.fn();

async function renderizar() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Calendar navigation={navegacao as any} route={{ key: "c", name: "Calendar" } as any} />);
}

beforeEach(() => {
    jest.clearAllMocks();
    esquecerFeriadosGuardados();
    jest.mocked(buscarFeriados).mockResolvedValue([{ date: dia10, name: "Feriado de teste", type: "national" }]);
    jest.mocked(listarTransacoes).mockResolvedValue([
        {
            id: "t1",
            origem: "conta",
            identificador: "t1",
            data: dia10,
            descricao: "Padaria",
            forma: "Débito",
            valor: -30,
            tipo: "gasto",
            categoria: "Alimentação",
        },
    ]);
    jest.mocked(listarExercicios).mockResolvedValue([
        {
            id: "ex1",
            nome: "Supino",
            diasDaSemana: [],
            registros: [{ id: "r1", data: new Date(ano, numero - 1, 10, 7).toISOString(), peso: 40, series: 3, repeticoes: 10 }],
        },
    ]);
    jest.mocked(obterRenda).mockResolvedValue({ valorMensal: 3000, diaDoPagamento: 10 });
    jest.mocked(listarContas).mockResolvedValue([{ id: "c1", nome: "Aluguel", valor: 1200, dia: 10, categoria: "Moradia" }]);
    jest.mocked(useLembretes).mockReturnValue({
        lembretes: [
            {
                id: "l1",
                titulo: "Dentista",
                texto: "",
                quando: new Date(ano, numero - 1, 10, 15, 30).toISOString(),
                concluido: false,
                notificacaoId: null,
            },
        ],
        recarregar,
    } as unknown as ReturnType<typeof useLembretes>);
});

async function abrirDia10() {
    await renderizar();
    await waitFor(() => expect(screen.getByLabelText(rotuloDoDia10)).toBeOnTheScreen());
    await fireEvent.press(screen.getByLabelText(rotuloDoDia10));
}

describe("<Calendar />", () => {
    test("junta todas as fontes no dia, cada uma com o seu evento", async () => {
        await abrirDia10();

        expect(screen.getByLabelText(rotuloDoDia10).props.accessibilityLabel).toMatch(/6 eventos$/);
        expect(screen.getByText("Feriado de teste")).toBeOnTheScreen();
        expect(screen.getByText("Dia do pagamento")).toBeOnTheScreen();
        expect(screen.getByText("R$ 1.200,00 · Moradia")).toBeOnTheScreen();
        expect(screen.getByText("15:30  Dentista")).toBeOnTheScreen();
        expect(screen.getByText("Feito: 40 kg · 3x10")).toBeOnTheScreen();
        expect(screen.getByText("R$ 30,00 · 1 transação")).toBeOnTheScreen();
        expect(recarregar).toHaveBeenCalledWith(false);
    });

    test("tocar num evento abre a tela dele, já no item", async () => {
        await abrirDia10();

        const casos: [string, string, object][] = [
            ["Feriado de teste", "Holidays", { ano, data: dia10 }],
            ["Dia do pagamento", "Finances", { mes }],
            ["Aluguel", "Bills", { destaque: "c1" }],
            ["15:30  Dentista", "Reminders", { destaque: "l1" }],
            ["Supino", "Exercise", { id: "ex1", nome: "Supino" }],
            ["Gastos do dia", "Finances", { mes, dia: dia10 }],
        ];

        for (const [texto, tela, params] of casos) {
            await fireEvent.press(screen.getByText(texto));
            expect(navegacao.navigate).toHaveBeenLastCalledWith(tela, params);
        }
    });

    test("a legenda esconde e mostra um tipo de evento", async () => {
        await abrirDia10();

        await fireEvent.press(screen.getByLabelText("Mostrar gastos"));
        expect(screen.queryByText("Gastos do dia")).toBeNull();
        expect(screen.getByLabelText(rotuloDoDia10).props.accessibilityLabel).toMatch(/5 eventos$/);

        await fireEvent.press(screen.getByLabelText("Mostrar gastos"));
        expect(screen.getByText("Gastos do dia")).toBeOnTheScreen();
    });

    test("troca de mês busca os gastos do outro mês; Hoje volta", async () => {
        await renderizar();
        await waitFor(() => expect(listarTransacoes).toHaveBeenCalledWith(mes));

        await fireEvent.press(screen.getByLabelText("Próximo mês"));
        await waitFor(() => expect(listarTransacoes).toHaveBeenLastCalledWith(somarMeses(mes, 1)));
        expect(screen.queryByLabelText(rotuloDoDia10)).toBeNull();

        await fireEvent.press(screen.getByText("Hoje"));
        await waitFor(() => expect(listarTransacoes).toHaveBeenLastCalledWith(mes));
        expect(await screen.findByText(/^Hoje, /)).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Mês anterior"));
        await waitFor(() => expect(listarTransacoes).toHaveBeenLastCalledWith(somarMeses(mes, -1)));
    });

    test("se uma fonte falha, avisa e mostra o resto", async () => {
        jest.mocked(buscarFeriados).mockRejectedValue(new Error("sem internet"));
        jest.mocked(listarContas).mockRejectedValue(new ErroDeApi("off", null, true));

        await abrirDia10();

        expect(screen.getByText("Não foi possível carregar: feriados, pagamento e contas. O resto está na tela.")).toBeOnTheScreen();
        expect(screen.queryByText("Feriado de teste")).toBeNull();
        expect(screen.getByText("15:30  Dentista")).toBeOnTheScreen();

        jest.mocked(buscarFeriados).mockResolvedValue([{ date: dia10, name: "Feriado de teste", type: "national" }]);
        jest.mocked(listarContas).mockResolvedValue([]);
        await fireEvent.press(screen.getByText("Tentar novamente"));

        expect(await screen.findByText("Feriado de teste")).toBeOnTheScreen();
    });

    test("atalhos para contas fixas e dias de treino", async () => {
        await renderizar();

        await fireEvent.press(screen.getByText("Contas fixas"));
        expect(navegacao.navigate).toHaveBeenLastCalledWith("Bills");
        await fireEvent.press(screen.getByText("Dias de treino"));
        expect(navegacao.navigate).toHaveBeenLastCalledWith("Gym");
    });
});
