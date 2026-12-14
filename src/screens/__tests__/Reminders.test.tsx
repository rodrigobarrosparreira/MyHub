import { Alert } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Reminders from "../Reminders";
import { useLembretes } from "../../state";
import { ErroDeApi } from "../../api/http";
import { Lembrete } from "../../types/lembrete";

jest.mock("../../state", () => ({ useLembretes: jest.fn() }));
jest.mock("../../notifications/lembretes", () => ({
    pedirPermissao: jest.fn(),
    notificacoesDisponiveis: false,
}));

const useLembretesMock = jest.mocked(useLembretes);
const navegacao = { navigate: jest.fn() };
const amanha = new Date(Date.now() + 86400000).toISOString();

function lembrete(id: string, extra: Partial<Lembrete> = {}): Lembrete {
    return { id, titulo: `Tarefa ${id}`, texto: "", quando: amanha, concluido: false, notificacaoId: null, ...extra };
}

function estado(extra: Partial<ReturnType<typeof useLembretes>> = {}) {
    const valor = {
        lembretes: [],
        carregando: false,
        erro: null,
        semConexao: false,
        pendentes: 0,
        proximo: null,
        recarregar: jest.fn().mockResolvedValue(undefined),
        adicionar: jest.fn().mockResolvedValue(lembrete("novo")),
        alternarConcluido: jest.fn().mockResolvedValue(true),
        apagar: jest.fn().mockResolvedValue(undefined),
        ...extra,
    };
    useLembretesMock.mockReturnValue(valor);
    return valor;
}

async function renderizar(destaque?: string) {
    await render(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        <Reminders navigation={navegacao as any} route={{ key: "r", name: "Reminders", params: destaque && { destaque } } as any} />
    );
}

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("<Reminders />", () => {
    test("lista vazia e aviso de ambiente sem notificações", async () => {
        const valor = estado();

        await renderizar();

        expect(screen.getByText("Nenhum lembrete ainda.")).toBeOnTheScreen();
        expect(screen.getByText(/os avisos não disparam/)).toBeOnTheScreen();
        expect(valor.recarregar).toHaveBeenCalledWith(false);
    });

    test("indicador de carregamento", async () => {
        estado({ carregando: true });

        await renderizar();

        expect(screen.getByText("Buscando lembretes no servidor...")).toBeOnTheScreen();
    });

    test("sem título não chama o estado global e avisa", async () => {
        const valor = estado();
        await renderizar();

        await fireEvent.press(screen.getByText("Adicionar lembrete"));

        expect(alerta).toHaveBeenCalledWith("Atenção", "O lembrete precisa de um título.");
        expect(valor.adicionar).not.toHaveBeenCalled();
    });

    test("cria o lembrete com os dados limpos e mostra sucesso", async () => {
        const valor = estado();
        await renderizar();

        await fireEvent.changeText(screen.getByPlaceholderText("Título (ex.: Tomar remédio)"), "  Remédio ");
        await fireEvent.changeText(screen.getByPlaceholderText("Detalhes (opcional)"), " 1 comprimido ");
        await fireEvent.press(screen.getByText("Adicionar lembrete"));

        await waitFor(() => expect(screen.getByText("Lembrete salvo no servidor.")).toBeOnTheScreen());
        expect(valor.adicionar).toHaveBeenCalledWith(
            expect.objectContaining({ titulo: "Remédio", texto: "1 comprimido" })
        );
    });

    test("erro ao salvar vira alerta", async () => {
        estado({ adicionar: jest.fn().mockRejectedValue(new ErroDeApi("Servidor recusou", 400, false)) });
        await renderizar();

        await fireEvent.changeText(screen.getByPlaceholderText("Título (ex.: Tomar remédio)"), "Algo");
        await fireEvent.press(screen.getByText("Adicionar lembrete"));

        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível salvar", "Servidor recusou"));
    });

    test("escolher data e hora pelo seletor", async () => {
        estado();
        await renderizar();
        const escolhida = new Date(2031, 4, 20, 14, 45);

        await fireEvent.press(screen.getByText(/\d{2}:\d{2}/));
        await fireEvent(screen.getByTestId("seletor-de-data"), "change", { type: "set" }, escolhida);

        expect(screen.getByText("14:45")).toBeOnTheScreen();
        expect(screen.getByText("20/05/2031")).toBeOnTheScreen();
        expect(screen.queryByTestId("seletor-de-data")).toBeNull();
    });

    test("concluir, apagar (com confirmação) e atalho para feriados", async () => {
        const valor = estado({ lembretes: [lembrete("1", { texto: "detalhe" })] });
        await renderizar();

        expect(screen.getByText("detalhe")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Concluir Tarefa 1"));
        await waitFor(() => expect(screen.getByText("Lembrete concluído.")).toBeOnTheScreen());
        expect(valor.alternarConcluido).toHaveBeenCalled();

        await fireEvent.press(screen.getByLabelText("Apagar Tarefa 1"));
        const botoes = alerta.mock.calls[0][2];
        await act(async () => {
            await botoes[1].onPress();
        });
        expect(valor.apagar).toHaveBeenCalled();

        await fireEvent.press(screen.getByText("Criar a partir de um feriado nacional"));
        expect(navegacao.navigate).toHaveBeenCalledWith("Holidays");
    });

    test("falhas ao concluir e apagar viram alerta", async () => {
        estado({
            lembretes: [lembrete("1", { concluido: true })],
            alternarConcluido: jest.fn().mockRejectedValue(new Error("falha 1")),
            apagar: jest.fn().mockRejectedValue(new Error("falha 2")),
        });
        await renderizar();

        await fireEvent.press(screen.getByLabelText("Reabrir Tarefa 1"));
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível atualizar", "falha 1"));

        await fireEvent.press(screen.getByLabelText("Apagar Tarefa 1"));
        await act(async () => {
            await alerta.mock.calls[1][2][1].onPress();
        });
        expect(alerta).toHaveBeenCalledWith("Não foi possível apagar", "falha 2");
    });

    test("faixa de sem conexão com botão para tentar de novo", async () => {
        const valor = estado({ erro: "x", semConexao: true });
        await renderizar();

        expect(screen.getByText(/Mostrando os lembretes salvos no aparelho/)).toBeOnTheScreen();
        await fireEvent.press(screen.getByText("Tentar novamente"));
        expect(valor.recarregar).toHaveBeenCalledWith();
    });

    test("vindo do calendário, o lembrete tocado fica destacado", async () => {
        estado({ lembretes: [lembrete("a"), lembrete("b")] });

        await renderizar("b");

        expect(screen.getByTestId("lembrete-b")).toHaveStyle({ borderColor: "#2563EB" });
        expect(screen.getByTestId("lembrete-a")).not.toHaveStyle({ borderColor: "#2563EB" });
    });
});
