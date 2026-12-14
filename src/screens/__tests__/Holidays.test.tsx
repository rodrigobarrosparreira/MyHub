import { Alert } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Holidays from "../Holidays";
import * as feriados from "../../api/feriados";
import { useLembretes } from "../../state";

// A BrasilAPI é substituída por um dublê: o teste não depende de internet.
jest.mock("../../api/feriados", () => {
    const real = jest.requireActual("../../api/feriados");
    return { ...real, buscarFeriados: jest.fn() };
});
jest.mock("../../state", () => ({ useLembretes: jest.fn() }));

const buscarFeriados = jest.mocked(feriados.buscarFeriados);
const adicionar = jest.fn();
const anoAtual = new Date().getFullYear();

const passado = { date: `${anoAtual - 1}-01-01`, name: "Confraternização", type: "national" };
const futuro = { date: `${anoAtual + 1}-12-25`, name: "Natal", type: "national" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const propriedades = (params?: { ano?: number; data?: string }): any => ({
    navigation: { navigate: jest.fn() },
    route: { key: "h", name: "Holidays", params },
});

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    jest.mocked(useLembretes).mockReturnValue({ adicionar } as any);
    adicionar.mockResolvedValue({});
});

describe("<Holidays {...propriedades()} />", () => {
    test("busca o ano atual e mostra só os próximos por padrão", async () => {
        buscarFeriados.mockResolvedValue([passado, futuro]);

        await render(<Holidays {...propriedades()} />);

        expect(await screen.findByText("Natal")).toBeOnTheScreen();
        expect(screen.queryByText("Confraternização")).toBeNull();
        expect(buscarFeriados).toHaveBeenCalledWith(anoAtual);
        expect(screen.getByText(`Fonte: https://brasilapi.com.br/api/feriados/v1/${anoAtual}`)).toBeOnTheScreen();
    });

    test("desmarcar o filtro mostra o ano inteiro", async () => {
        buscarFeriados.mockResolvedValue([passado, futuro]);
        await render(<Holidays {...propriedades()} />);
        await screen.findByText("Natal");

        await fireEvent.press(screen.getByText("Mostrar apenas os que ainda vão acontecer"));

        expect(screen.getByText("Confraternização")).toBeOnTheScreen();
    });

    test("trocar o ano faz nova consulta", async () => {
        buscarFeriados.mockResolvedValue([]);
        await render(<Holidays {...propriedades()} />);
        await screen.findByText(`Nenhum feriado ainda por vir em ${anoAtual}.`);

        await fireEvent.press(screen.getByLabelText("Próximo ano"));
        await waitFor(() => expect(buscarFeriados).toHaveBeenLastCalledWith(anoAtual + 1));

        await fireEvent.press(screen.getByLabelText("Ano anterior"));
        await waitFor(() => expect(buscarFeriados).toHaveBeenLastCalledWith(anoAtual));

        await fireEvent.press(screen.getByText("Mostrar apenas os que ainda vão acontecer"));
        expect(screen.getByText(`Nenhum feriado encontrado para ${anoAtual}.`)).toBeOnTheScreen();
    });

    test("erro de rede mostra a faixa e permite tentar de novo", async () => {
        buscarFeriados.mockRejectedValueOnce(new feriados.ErroDoServicoExterno("Sem internet", null, true));
        await render(<Holidays {...propriedades()} />);

        expect(await screen.findByText("Sem internet")).toBeOnTheScreen();

        buscarFeriados.mockResolvedValueOnce([futuro]);
        await fireEvent.press(screen.getByText("Tentar novamente"));

        expect(await screen.findByText("Natal")).toBeOnTheScreen();
    });

    test("cria lembrete a partir do feriado pelo estado global", async () => {
        buscarFeriados.mockResolvedValue([futuro]);
        await render(<Holidays {...propriedades()} />);
        await screen.findByText("Natal");

        await fireEvent.press(screen.getByText("Lembrete"));

        expect(await screen.findByText("Lembrete criado para Natal.")).toBeOnTheScreen();
        expect(adicionar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Feriado: Natal" }));
    });

    test("feriado que já passou e falha do servidor viram alerta", async () => {
        buscarFeriados.mockResolvedValue([passado, futuro]);
        adicionar.mockRejectedValue(new Error("servidor fora"));
        await render(<Holidays {...propriedades()} />);
        await screen.findByText("Natal");
        await fireEvent.press(screen.getByText("Mostrar apenas os que ainda vão acontecer"));

        const botoes = screen.getAllByText("Lembrete");
        await fireEvent.press(botoes[0]);
        expect(alerta).toHaveBeenCalledWith("Atenção", "Esse feriado já passou, não dá para criar um lembrete.");

        await fireEvent.press(botoes[1]);
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível criar o lembrete", "servidor fora"));
    });
});
