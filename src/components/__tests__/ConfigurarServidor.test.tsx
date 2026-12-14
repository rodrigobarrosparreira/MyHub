import { Alert } from "react-native";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ConfigurarServidor from "../ConfigurarServidor";
import { servidorResponde } from "../../api/servidor";
import { urlDaApi, usarUrlDaApi } from "../../api/config";
import { ativarPush } from "../../notifications/push";
import { carregarServidorSalvo } from "../../storage/servidor";

jest.mock("../../api/servidor", () => ({ servidorResponde: jest.fn() }));
jest.mock("../../notifications/push", () => ({ ativarPush: jest.fn() }));

let alerta: jest.SpyInstance;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    usarUrlDaApi(null);
    jest.mocked(ativarPush).mockResolvedValue({ ok: true, valor: "t" });
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

async function digitarEUsar(texto: string) {
    await fireEvent.changeText(screen.getByLabelText("Endereço do servidor"), texto);
    await fireEvent.press(screen.getByText("Testar e usar"));
}

test("testa, salva no aparelho e passa a usar o endereço; voltar ao padrão desfaz", async () => {
    jest.mocked(servidorResponde).mockResolvedValue(true);
    const aoTrocar = jest.fn();
    await render(<ConfigurarServidor aoTrocar={aoTrocar} />);

    await digitarEUsar("192.168.1.50");

    expect(await screen.findByText("Usando http://192.168.1.50:3333.")).toBeOnTheScreen();
    expect(servidorResponde).toHaveBeenCalledWith("http://192.168.1.50:3333");
    expect(urlDaApi()).toBe("http://192.168.1.50:3333");
    expect(ativarPush).toHaveBeenCalledWith({ pedirPermissao: false });
    // Avisa a tela (para a seção Notificações consultar o servidor novo).
    expect(aoTrocar).toHaveBeenCalledTimes(1);

    // Reabrir o app: o endereço salvo volta a valer.
    usarUrlDaApi(null);
    await carregarServidorSalvo();
    expect(urlDaApi()).toBe("http://192.168.1.50:3333");

    await fireEvent.press(screen.getByText("Voltar ao padrão"));
    await waitFor(() => expect(screen.queryByText("Voltar ao padrão")).toBeNull());
    expect(await AsyncStorage.getItem("servidor")).toBeNull();
});

test("endereço inválido avisa; servidor que não responde pede confirmação", async () => {
    jest.mocked(servidorResponde).mockResolvedValue(false);
    await render(<ConfigurarServidor />);

    await digitarEUsar("servidor-publico.com");
    expect(alerta).toHaveBeenCalledWith("Atenção", expect.stringMatching(/não é um endereço local/));
    expect(servidorResponde).not.toHaveBeenCalled();

    await digitarEUsar("10.0.0.9");
    await waitFor(() => expect(alerta).toHaveBeenLastCalledWith("Servidor não respondeu", expect.any(String), expect.any(Array)));

    const botoes = alerta.mock.calls.at(-1)[2];
    await act(async () => botoes[1].onPress());

    expect(urlDaApi()).toBe("http://10.0.0.9:3333");
});
