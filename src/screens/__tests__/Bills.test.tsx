import { Alert, AlertButton } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Bills from "../Bills";
import * as api from "../../api/financas";
import { ErroDeApi } from "../../api/http";
import { ContaFixa } from "../../types/financas";

jest.mock("../../api/financas");
const apiMock = jest.mocked(api);

const aluguel: ContaFixa = { id: "c1", nome: "Aluguel", valor: 1200, dia: 5, categoria: "Moradia" };
const internet: ContaFixa = { id: "c2", nome: "Internet", valor: 99.9, dia: 15, categoria: "Moradia" };

let alerta: jest.SpyInstance;

async function renderizar(destaque?: string) {
    await render(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        <Bills navigation={{} as any} route={{ key: "b", name: "Bills", params: destaque && { destaque } } as any} />
    );
}

async function apertarNoAlerta(texto: string) {
    const botoes = alerta.mock.calls[alerta.mock.calls.length - 1][2] as AlertButton[];

    await act(async () => {
        await botoes.find((b) => b.text === texto)?.onPress?.();
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    apiMock.listarContas.mockResolvedValue([aluguel, internet]);
    apiMock.listarCategorias.mockResolvedValue([
        { nome: "Moradia", fixa: false },
        { nome: "Assinaturas", fixa: false },
        { nome: "Receitas", fixa: true },
        { nome: "Outros", fixa: true },
    ]);
});

describe("<Bills />", () => {
    test("lista as contas com o total do mês; categorias de entrada ficam de fora", async () => {
        await renderizar("c2");

        expect(await screen.findByText("Aluguel")).toBeOnTheScreen();
        expect(screen.getByText("R$ 1.299,90")).toBeOnTheScreen();
        expect(screen.getByText("R$ 99,90 · Moradia")).toBeOnTheScreen();
        expect(screen.getByText("Assinaturas")).toBeOnTheScreen();
        expect(screen.queryByText("Receitas")).toBeNull();
    });

    test("cria uma conta, validando antes", async () => {
        const nova: ContaFixa = { id: "c3", nome: "Academia", valor: 110, dia: 10, categoria: "Assinaturas" };
        apiMock.criarConta.mockResolvedValue(nova);
        await renderizar();
        await screen.findByText("Aluguel");

        await fireEvent.press(screen.getByText("Adicionar conta"));
        expect(alerta).toHaveBeenCalledWith("Atenção", "Escreva o nome da conta (ex.: Aluguel).");

        await fireEvent.changeText(screen.getByLabelText("Nome da conta"), "Academia");
        await fireEvent.changeText(screen.getByLabelText("Valor da conta"), "110");
        await fireEvent.changeText(screen.getByLabelText("Dia do vencimento"), "10");
        await fireEvent.press(screen.getByText("Adicionar conta"));
        expect(alerta).toHaveBeenLastCalledWith("Atenção", "Escolha uma categoria.");

        await fireEvent.press(screen.getByText("Assinaturas"));
        await fireEvent.press(screen.getByText("Adicionar conta"));

        expect(apiMock.criarConta).toHaveBeenCalledWith({ nome: "Academia", valor: 110, dia: 10, categoria: "Assinaturas" });
        expect(await screen.findByText("Academia vai aparecer no calendário todo dia 10.")).toBeOnTheScreen();
        expect(screen.getByText("R$ 1.409,90")).toBeOnTheScreen();
    });

    test("toca na conta para alterar; Cancelar limpa", async () => {
        apiMock.atualizarConta.mockResolvedValue({ ...aluguel, valor: 1300 });
        await renderizar();

        await fireEvent.press(await screen.findByLabelText(/^Aluguel, R\$ 1\.200,00, vence dia 5/));
        expect(screen.getByText("Alterar conta")).toBeOnTheScreen();
        expect(screen.getByLabelText("Valor da conta").props.value).toBe("1.200,00");

        await fireEvent.press(screen.getByText("Cancelar"));
        expect(screen.getByText("Nova conta")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText(/^Aluguel, R\$ 1\.200,00/));
        await fireEvent.changeText(screen.getByLabelText("Valor da conta"), "1300");
        await fireEvent.press(screen.getByText("Salvar alteração"));

        expect(apiMock.atualizarConta).toHaveBeenCalledWith("c1", { nome: "Aluguel", valor: 1300, dia: 5, categoria: "Moradia" });
        expect(await screen.findByText("R$ 1.300,00 · Moradia")).toBeOnTheScreen();
    });

    test("exclui com confirmação; erro do servidor vira alerta", async () => {
        apiMock.removerConta.mockResolvedValueOnce(undefined);
        await renderizar();

        await fireEvent.press(await screen.findByLabelText("Excluir Aluguel"));
        expect(alerta).toHaveBeenCalledWith("Excluir conta", 'Excluir "Aluguel"? Ela some do calendário.', expect.any(Array));
        await apertarNoAlerta("Excluir");

        expect(apiMock.removerConta).toHaveBeenCalledWith("c1");
        await waitFor(() => expect(screen.queryByText("Aluguel")).toBeNull());

        apiMock.removerConta.mockRejectedValueOnce(new ErroDeApi("Conta não encontrada.", 404, false));
        await fireEvent.press(screen.getByLabelText("Excluir Internet"));
        await apertarNoAlerta("Excluir");
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível excluir", "Conta não encontrada.");
    });

    test("erro ao salvar e falha ao carregar", async () => {
        apiMock.listarContas.mockRejectedValueOnce(new ErroDeApi("off", null, true));
        await renderizar();

        expect(await screen.findByText("Sem conexão com o servidor.")).toBeOnTheScreen();
        expect(screen.getByText("Nenhuma conta fixa ainda.")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Tentar novamente"));
        expect(await screen.findByText("Aluguel")).toBeOnTheScreen();

        apiMock.criarConta.mockRejectedValueOnce(new ErroDeApi("A categoria não existe.", 400, false));
        await fireEvent.changeText(screen.getByLabelText("Nome da conta"), "Luz");
        await fireEvent.changeText(screen.getByLabelText("Valor da conta"), "150");
        await fireEvent.changeText(screen.getByLabelText("Dia do vencimento"), "20");
        await fireEvent.press(screen.getAllByText("Moradia")[0]);
        await fireEvent.press(screen.getByText("Adicionar conta"));

        expect(alerta).toHaveBeenLastCalledWith("Não foi possível salvar", "A categoria não existe.");
    });
});
