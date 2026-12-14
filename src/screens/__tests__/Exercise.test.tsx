import { Alert } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Exercise from "../Exercise";
import * as api from "../../api/exercicios";
import { ErroDeApi } from "../../api/http";
import { Exercicio, Registro } from "../../types/gym";

jest.mock("../../api/exercicios");
const apiMock = jest.mocked(api);

const r1: Registro = { id: "r1", data: "2026-01-01T12:00:00.000Z", peso: 40, series: 3, repeticoes: 10 };
const r2: Registro = { id: "r2", data: "2026-01-08T12:00:00.000Z", peso: 42.5, series: 3, repeticoes: 8 };
const exercicio: Exercicio = { id: "1", nome: "Supino", registros: [r1, r2] };

async function renderizar() {
    await render(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        <Exercise navigation={{} as any} route={{ key: "e", name: "Exercise", params: { id: "1", nome: "Supino" } } as any} />
    );
}

let alerta: jest.SpyInstance;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("<Exercise />", () => {
    test("histórico do mais novo para o mais antigo, com a diferença de peso", async () => {
        apiMock.obterExercicio.mockResolvedValue(exercicio);

        await renderizar();

        expect(await screen.findByText(/42.5 kg · 3x8/)).toBeOnTheScreen();
        expect(screen.getByText(/\+2.5 kg/)).toBeOnTheScreen();
    });

    test("sem servidor usa o histórico do cache", async () => {
        await AsyncStorage.setItem("exercicios", JSON.stringify([exercicio]));
        apiMock.obterExercicio.mockRejectedValue(new ErroDeApi("off", null, true));

        await renderizar();

        expect(await screen.findByText(/Mostrando o histórico salvo no aparelho/)).toBeOnTheScreen();
        expect(screen.getByText(/40 kg · 3x10/)).toBeOnTheScreen();
    });

    test("sem servidor e sem cache: histórico vazio", async () => {
        apiMock.obterExercicio.mockRejectedValue(new ErroDeApi("Erro 500", 500, false));

        await renderizar();

        expect(await screen.findByText("Nenhum registro ainda.")).toBeOnTheScreen();
        expect(screen.getByText("Erro 500")).toBeOnTheScreen();
    });

    test("valida o formulário com as regras do domínio", async () => {
        apiMock.obterExercicio.mockResolvedValue({ ...exercicio, registros: [] });
        await renderizar();
        await screen.findByText("Nenhum registro ainda.");

        await fireEvent.changeText(screen.getByLabelText("Peso"), "40");
        await fireEvent.changeText(screen.getByLabelText("Séries"), "2.5");
        await fireEvent.changeText(screen.getByLabelText("Repetições"), "10");
        await fireEvent.press(screen.getByText("Registrar treino"));

        expect(alerta).toHaveBeenCalledWith("Atenção", "Séries e repetições precisam ser números inteiros.");
        expect(apiMock.criarRegistro).not.toHaveBeenCalled();
    });

    test("registra um treino e atualiza o cache", async () => {
        await AsyncStorage.setItem("exercicios", JSON.stringify([{ ...exercicio, registros: [] }]));
        apiMock.obterExercicio.mockResolvedValue({ ...exercicio, registros: [] });
        apiMock.criarRegistro.mockResolvedValue(r1);
        await renderizar();
        await screen.findByText("Nenhum registro ainda.");

        await fireEvent.changeText(screen.getByLabelText("Peso"), "40");
        await fireEvent.changeText(screen.getByLabelText("Séries"), "3");
        await fireEvent.changeText(screen.getByLabelText("Repetições"), "10");
        await fireEvent.press(screen.getByText("Registrar treino"));

        expect(await screen.findByText("Treino registrado.")).toBeOnTheScreen();
        expect(apiMock.criarRegistro).toHaveBeenCalledWith("1", { peso: 40, series: 3, repeticoes: 10 });
        const cache = JSON.parse((await AsyncStorage.getItem("exercicios")) ?? "[]");
        expect(cache[0].registros).toHaveLength(1);
    });

    test("edita, cancela e apaga registro", async () => {
        apiMock.obterExercicio.mockResolvedValue(exercicio);
        apiMock.atualizarRegistro.mockResolvedValue({ ...r2, peso: 45 });
        apiMock.removerRegistro.mockResolvedValue();
        await renderizar();
        await screen.findByText(/42.5 kg/);

        await fireEvent.press(screen.getAllByLabelText("Editar registro")[0]);
        expect(screen.getByLabelText("Peso").props.value).toBe("42.5");
        await fireEvent.press(screen.getByText("Cancelar"));
        expect(screen.getByLabelText("Peso").props.value).toBe("");

        await fireEvent.press(screen.getAllByLabelText("Editar registro")[0]);
        await fireEvent.changeText(screen.getByLabelText("Peso"), "45");
        await fireEvent.press(screen.getByText("Salvar alteração"));
        expect(await screen.findByText("Registro alterado.")).toBeOnTheScreen();
        expect(apiMock.atualizarRegistro).toHaveBeenCalledWith("1", "r2", { peso: 45, series: 3, repeticoes: 8 });

        await fireEvent.press(screen.getAllByLabelText("Editar registro")[0]);
        await fireEvent.press(screen.getAllByLabelText("Apagar registro")[0]);
        await act(async () => {
            await alerta.mock.calls[0][2][1].onPress();
        });
        await waitFor(() => expect(screen.getByText("Registro apagado.")).toBeOnTheScreen());
        expect(screen.getByText("Registrar treino")).toBeOnTheScreen();
    });

    test("erros do servidor viram alerta", async () => {
        apiMock.obterExercicio.mockResolvedValue(exercicio);
        apiMock.criarRegistro.mockRejectedValue(new Error("recusado"));
        apiMock.removerRegistro.mockRejectedValue(new Error("não apagou"));
        await renderizar();
        await screen.findByText(/42.5 kg/);

        await fireEvent.changeText(screen.getByLabelText("Peso"), "40");
        await fireEvent.changeText(screen.getByLabelText("Séries"), "3");
        await fireEvent.changeText(screen.getByLabelText("Repetições"), "10");
        await fireEvent.press(screen.getByText("Registrar treino"));
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível salvar", "recusado"));

        await fireEvent.press(screen.getAllByLabelText("Apagar registro")[0]);
        await act(async () => {
            await alerta.mock.calls[1][2][1].onPress();
        });
        expect(alerta).toHaveBeenCalledWith("Não foi possível apagar", "não apagou");
    });

    test("marca os dias do treino; erro do servidor desfaz", async () => {
        await AsyncStorage.setItem("exercicios", JSON.stringify([exercicio]));
        apiMock.obterExercicio.mockResolvedValue({ ...exercicio, diasDaSemana: [3] });
        apiMock.definirDiasDaSemana.mockResolvedValueOnce({ ...exercicio, diasDaSemana: [1, 3] });

        await renderizar();
        await screen.findByText(/42.5 kg · 3x8/);

        expect(screen.getByLabelText("Quarta").props.accessibilityState).toMatchObject({ checked: true });

        await fireEvent.press(screen.getByLabelText("Segunda"));
        expect(apiMock.definirDiasDaSemana).toHaveBeenCalledWith("1", [1, 3]);
        await waitFor(async () =>
            expect(JSON.parse((await AsyncStorage.getItem("exercicios")) ?? "[]")[0].diasDaSemana).toEqual([1, 3])
        );

        apiMock.definirDiasDaSemana.mockRejectedValueOnce(new ErroDeApi("Erro 500", 500, false));
        await fireEvent.press(screen.getByLabelText("Quarta"));

        expect(apiMock.definirDiasDaSemana).toHaveBeenLastCalledWith("1", [1]);
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não foi possível salvar os dias", "Erro 500"));
        expect(screen.getByLabelText("Quarta").props.accessibilityState).toMatchObject({ checked: true });
    });
});
