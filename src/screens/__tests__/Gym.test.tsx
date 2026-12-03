import { Alert } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Gym from "../Gym";
import * as api from "../../api/exercicios";
import { ErroDeApi } from "../../api/http";
import { Exercicio } from "../../types/gym";

jest.mock("../../api/exercicios");
const apiMock = jest.mocked(api);
const navegacao = { navigate: jest.fn() };

const supino: Exercicio = {
    id: "1",
    nome: "Supino",
    registros: [{ id: "r", data: "2026-01-01", peso: 40, series: 3, repeticoes: 10 }],
};

async function renderizar() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Gym navigation={navegacao as any} route={{ key: "g", name: "Gym" } as any} />);
}

let alerta: jest.SpyInstance;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("<Gym />", () => {
    test("lista os exercícios do servidor e grava o cache", async () => {
        apiMock.listarExercicios.mockResolvedValue([supino, { id: "2", nome: "Remada", registros: [] }]);

        await renderizar();

        expect(await screen.findByText("Supino")).toBeOnTheScreen();
        expect(screen.getByText("Último: 40 kg · 3x10")).toBeOnTheScreen();
        expect(screen.getByText("Sem registros")).toBeOnTheScreen();
        expect(JSON.parse((await AsyncStorage.getItem("exercicios")) ?? "[]")).toHaveLength(2);
    });

    test("sem servidor mostra o cache e a faixa amarela", async () => {
        await AsyncStorage.setItem("exercicios", JSON.stringify([supino]));
        apiMock.listarExercicios.mockRejectedValue(new ErroDeApi("off", null, true));

        await renderizar();

        expect(await screen.findByText("Supino")).toBeOnTheScreen();
        expect(screen.getByText(/Mostrando os dados salvos no aparelho/)).toBeOnTheScreen();
    });

    test("valida o nome antes de chamar o servidor", async () => {
        apiMock.listarExercicios.mockResolvedValue([]);
        await renderizar();
        await screen.findByText("Nenhum exercício cadastrado ainda.");

        await fireEvent.press(screen.getByText("Adicionar"));

        expect(alerta).toHaveBeenCalledWith("Atenção", "Escreva o nome do exercício.");
        expect(apiMock.criarExercicio).not.toHaveBeenCalled();
    });

    test("cria um exercício", async () => {
        apiMock.listarExercicios.mockResolvedValue([]);
        apiMock.criarExercicio.mockResolvedValue({ id: "9", nome: "Agachamento", registros: [] });
        await renderizar();
        await screen.findByText("Nenhum exercício cadastrado ainda.");

        await fireEvent.changeText(screen.getByPlaceholderText("Novo exercício (ex.: Supino)"), " Agachamento ");
        await fireEvent.press(screen.getByText("Adicionar"));

        expect(await screen.findByText('"Agachamento" adicionado.')).toBeOnTheScreen();
        expect(apiMock.criarExercicio).toHaveBeenCalledWith("Agachamento");
    });

    test("renomeia, cancela edição, abre o detalhe e apaga", async () => {
        apiMock.listarExercicios.mockResolvedValue([supino]);
        apiMock.renomearExercicio.mockResolvedValue({ ...supino, nome: "Supino reto" });
        apiMock.removerExercicio.mockResolvedValue();
        await renderizar();
        await screen.findByText("Supino");

        await fireEvent.press(screen.getByLabelText("Renomear Supino"));
        await fireEvent.press(screen.getByLabelText("Cancelar edição"));
        expect(screen.getByText("Adicionar")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Renomear Supino"));
        await fireEvent.changeText(screen.getByPlaceholderText("Novo exercício (ex.: Supino)"), "Supino reto");
        await fireEvent.press(screen.getByText("Salvar"));
        expect(await screen.findByText("Exercício renomeado.")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Supino reto"));
        expect(navegacao.navigate).toHaveBeenCalledWith("Exercise", { id: "1", nome: "Supino reto" });

        await fireEvent.press(screen.getByLabelText("Apagar Supino reto"));
        await act(async () => {
            await alerta.mock.calls[0][2][1].onPress();
        });
        await waitFor(() => expect(screen.getByText("Exercício apagado.")).toBeOnTheScreen());
    });

    test("erros ao salvar e ao apagar viram alerta", async () => {
        apiMock.listarExercicios.mockResolvedValue([supino]);
        apiMock.criarExercicio.mockRejectedValue(new Error("nome repetido"));
        apiMock.removerExercicio.mockRejectedValue(new Error("não deu"));
        await renderizar();
        await screen.findByText("Supino");

        await fireEvent.changeText(screen.getByPlaceholderText("Novo exercício (ex.: Supino)"), "Supino");
        await fireEvent.press(screen.getByText("Adicionar"));
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível salvar", "nome repetido"));

        await fireEvent.press(screen.getByLabelText("Apagar Supino"));
        await act(async () => {
            await alerta.mock.calls[1][2][1].onPress();
        });
        expect(alerta).toHaveBeenCalledWith("Não foi possível apagar", "não deu");
    });
});
