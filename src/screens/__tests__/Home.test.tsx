import { render, screen, fireEvent } from "@testing-library/react-native";
import Home from "../Home";
import { buscarResumo } from "../../api/resumo";
import { ErroDeApi } from "../../api/http";
import { useLembretes, usePerfil } from "../../state";
import { buscarFontesDoCalendario } from "../../api/calendario";
import { FONTES_VAZIAS } from "../../dominio/calendario";

jest.mock("../../api/resumo");
jest.mock("../../api/calendario");
jest.mock("../../state", () => ({ useLembretes: jest.fn(), usePerfil: jest.fn() }));

const navegacao = { navigate: jest.fn() };
const recarregar = jest.fn();

function configurar({ nome = "", pendentes = 0, proximo = null as null | object, lembretes = [] as object[] } = {}) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    jest.mocked(usePerfil).mockReturnValue({ perfil: { nome, fotoUri: null }, removerFoto: jest.fn() } as any);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    jest.mocked(useLembretes).mockReturnValue({ lembretes, pendentes, proximo, recarregar } as any);
}

async function renderizar() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Home navigation={navegacao as any} route={{ key: "h", name: "Home" } as any} />);
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(buscarFontesDoCalendario).mockResolvedValue({ fontes: FONTES_VAZIAS, falhas: [] });
});

describe("<Home />", () => {
    test("painel completo com resumo do servidor e estado global", async () => {
        configurar({
            nome: "Ana",
            pendentes: 2,
            proximo: { titulo: "Dentista", quando: new Date(2030, 0, 2, 15, 0).toISOString() },
        });
        jest.mocked(buscarResumo).mockResolvedValue({
            totalExercicios: 3,
            ultimoRegistro: { id: "r", data: "2026-01-01", peso: 40, series: 3, repeticoes: 10, exercicio: "Supino" },
            lembretesPendentes: 2,
            proximoLembrete: null,
            financas: { gastosDoMes: 1750, rendaMensal: 3500 },
        });

        await renderizar();

        expect(screen.getByText("Olá, Ana!")).toBeOnTheScreen();
        expect(screen.getByText("2 pendentes")).toBeOnTheScreen();
        expect(screen.getByText("Próximo: Dentista — 02/01/2030 às 15:00")).toBeOnTheScreen();
        expect(await screen.findByText("3 exercícios")).toBeOnTheScreen();
        expect(screen.getByText("Último: Supino — 40 kg · 3x10")).toBeOnTheScreen();
        expect(screen.getByText(/rede local \(HTTP\)/)).toBeOnTheScreen();
        expect(screen.getByText("R$ 1.750,00 gastos")).toBeOnTheScreen();
        expect(screen.getByText("50% da renda já foi gasto.")).toBeOnTheScreen();
    });

    test("estado inicial sem dados", async () => {
        configurar();
        jest.mocked(buscarResumo).mockResolvedValue({
            totalExercicios: 0,
            ultimoRegistro: null,
            lembretesPendentes: 0,
            proximoLembrete: null,
            financas: { gastosDoMes: 0, rendaMensal: 0 },
        });

        await renderizar();

        expect(screen.getByText("Seu dia a dia em um lugar só.")).toBeOnTheScreen();
        expect(screen.getByText("Nada pendente")).toBeOnTheScreen();
        expect(screen.getByText("Nenhum lembrete agendado.")).toBeOnTheScreen();
        expect(await screen.findByText("Nenhum exercício")).toBeOnTheScreen();
        expect(screen.getByText("Nenhum treino registrado ainda.")).toBeOnTheScreen();
        expect(screen.getByText(/Informe sua renda/)).toBeOnTheScreen();
    });

    test("erro do servidor e navegação pelos cartões", async () => {
        configurar();
        jest.mocked(buscarResumo).mockRejectedValue(new ErroDeApi("Servidor desligado", null, true));

        await renderizar();

        expect(await screen.findByText("Servidor desligado")).toBeOnTheScreen();
        await fireEvent.press(screen.getByText("Tentar novamente"));
        expect(buscarResumo).toHaveBeenCalledTimes(2);

        await fireEvent.press(screen.getByText("Lembretes"));
        await fireEvent.press(screen.getByText("MyHub"));
        expect(navegacao.navigate).toHaveBeenCalledWith("Reminders");
        expect(navegacao.navigate).toHaveBeenCalledWith("Profile");
    });

    test("cartão de treino leva à tela de Treino", async () => {
        configurar();
        jest.mocked(buscarResumo).mockResolvedValue({ totalExercicios: 1, ultimoRegistro: null, lembretesPendentes: 0, proximoLembrete: null, financas: { gastosDoMes: 10, rendaMensal: 0 } });

        await renderizar();
        await fireEvent.press(await screen.findByText("1 exercício"));
        await fireEvent.press(screen.getByText("Finanças do mês"));

        expect(navegacao.navigate).toHaveBeenCalledWith("Gym");
        expect(navegacao.navigate).toHaveBeenCalledWith("Finances");
    });

    test("cartão Hoje: eventos de hoje, '+N no calendário' e atalho", async () => {
        const agora = new Date();
        const em = (hora: number) =>
            new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), hora, 0).toISOString();
        const lembrete = (id: string, titulo: string, hora: number) => ({
            id,
            titulo,
            texto: "",
            quando: em(hora),
            concluido: false,
            notificacaoId: null,
        });

        configurar({ lembretes: [lembrete("1", "Dentista", 9), lembrete("2", "Mercado", 10)] });
        jest.mocked(buscarResumo).mockResolvedValue({
            totalExercicios: 0,
            ultimoRegistro: null,
            lembretesPendentes: 0,
            proximoLembrete: null,
            financas: { gastosDoMes: 0, rendaMensal: 0 },
        });
        jest.mocked(buscarFontesDoCalendario).mockResolvedValue({
            fontes: {
                ...FONTES_VAZIAS,
                contas: [{ id: "c", nome: "Aluguel", valor: 1200, dia: agora.getDate(), categoria: "Moradia" }],
                renda: { valorMensal: 3000, diaDoPagamento: agora.getDate() },
            },
            falhas: [],
        });

        await renderizar();

        // Ordem do calendário: pagamento, conta, lembretes. Três aparecem.
        expect(await screen.findByText("Dia do pagamento · R$ 3.000,00")).toBeOnTheScreen();
        expect(screen.getByText("Aluguel · R$ 1.200,00 · Moradia")).toBeOnTheScreen();
        expect(screen.getByText("09:00  Dentista")).toBeOnTheScreen();
        expect(screen.queryByText("10:00  Mercado")).toBeNull();
        expect(screen.getByText("+1 no calendário")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Hoje"));
        expect(navegacao.navigate).toHaveBeenCalledWith("Calendar");
    });

    test("cartão Hoje vazio", async () => {
        configurar();
        jest.mocked(buscarResumo).mockRejectedValue(new ErroDeApi("off", null, true));

        await renderizar();

        expect(await screen.findByText("Nada marcado para hoje.")).toBeOnTheScreen();
    });
});
