import { Alert, Linking } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Profile from "../Profile";
import { useLembretes, usePerfil } from "../../state";
import { recursoDeFotosDisponivel } from "../../device/fotos";

jest.mock("../../state", () => ({ useLembretes: jest.fn(), usePerfil: jest.fn() }));
jest.mock("../../device/fotos", () => ({ recursoDeFotosDisponivel: jest.fn() }));

const navegacao = { navigate: jest.fn() };
const acoes = { definirNome: jest.fn(), trocarFoto: jest.fn(), removerFoto: jest.fn() };

function configurar({ carregado = true, nome = "Ana", fotoUri = null as string | null, pendentes = 0 } = {}) {
    jest.mocked(usePerfil).mockReturnValue({ perfil: { nome, fotoUri }, carregado, ...acoes });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    jest.mocked(useLembretes).mockReturnValue({ pendentes, proximo: pendentes > 0 ? { titulo: "Dentista" } : null } as any);
}

async function renderizar() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Profile navigation={navegacao as any} route={{ key: "p", name: "Profile" } as any} />);
}

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(recursoDeFotosDisponivel).mockReturnValue(true);
    acoes.definirNome.mockResolvedValue(undefined);
    acoes.removerFoto.mockResolvedValue(undefined);
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("<Profile />", () => {
    test("enquanto o perfil não carregou mostra o indicador", async () => {
        configurar({ carregado: false });

        await renderizar();

        expect(screen.getByText("Carregando seu perfil...")).toBeOnTheScreen();
    });

    test("salvar nome só habilita quando o nome muda", async () => {
        configurar();
        await renderizar();

        expect(screen.getByRole("button", { name: "Salvar nome" })).toBeDisabled();

        await fireEvent.changeText(screen.getByLabelText("Seu nome"), "Ana Maria");
        await fireEvent.press(screen.getByText("Salvar nome"));

        expect(acoes.definirNome).toHaveBeenCalledWith("Ana Maria");
        expect(await screen.findByText("Nome salvo.")).toBeOnTheScreen();
    });

    test("apagar o nome", async () => {
        configurar();
        await renderizar();

        await fireEvent.changeText(screen.getByLabelText("Seu nome"), "  ");
        await fireEvent.press(screen.getByText("Salvar nome"));

        expect(await screen.findByText("Nome apagado.")).toBeOnTheScreen();
    });

    test("foto da câmera com sucesso", async () => {
        configurar();
        acoes.trocarFoto.mockResolvedValue({ situacao: "ok", uri: "file:///nova.jpg", guardadaNoApp: true });
        await renderizar();

        await fireEvent.press(screen.getByText("Tirar foto"));

        expect(acoes.trocarFoto).toHaveBeenCalledWith("camera");
        expect(await screen.findByText("Foto do perfil atualizada.")).toBeOnTheScreen();
    });

    test("permissão bloqueada oferece abrir os ajustes", async () => {
        configurar();
        acoes.trocarFoto.mockResolvedValue({ situacao: "sem-permissao", origem: "galeria", podePedirDeNovo: false });
        const abrirAjustes = jest.spyOn(Linking, "openSettings").mockResolvedValue();
        await renderizar();

        await fireEvent.press(screen.getByText("Escolher da galeria"));
        await fireEvent.press(await screen.findByText("Abrir ajustes"));

        expect(screen.getByText(/Sem permissão para ver suas fotos/)).toBeOnTheScreen();
        expect(abrirAjustes).toHaveBeenCalled();
    });

    test("cancelar a câmera não mostra nada", async () => {
        configurar();
        acoes.trocarFoto.mockResolvedValue({ situacao: "cancelado" });
        await renderizar();

        await fireEvent.press(screen.getByText("Tirar foto"));

        await waitFor(() => expect(screen.getByRole("button", { name: "Tirar foto" })).toBeEnabled());
        expect(screen.queryByText("Abrir ajustes")).toBeNull();
    });

    test("ambiente sem câmera mostra aviso", async () => {
        configurar();
        jest.mocked(recursoDeFotosDisponivel).mockReturnValue(false);

        await renderizar();

        expect(screen.getByText(/Câmera e galeria não estão disponíveis/)).toBeOnTheScreen();
    });

    test("remover foto com confirmação e foto que não abre", async () => {
        configurar({ fotoUri: "file:///foto.jpg", pendentes: 2 });
        await renderizar();

        expect(screen.getByText("2 pendentes")).toBeOnTheScreen();
        expect(screen.getByText("Próximo: Dentista")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Remover foto"));
        await act(async () => {
            await alerta.mock.calls[0][2][1].onPress();
        });
        expect(acoes.removerFoto).toHaveBeenCalled();
        expect(screen.getByText("Foto removida.")).toBeOnTheScreen();

        await fireEvent(screen.getByTestId("avatar-foto"), "error");
        expect(screen.getByText(/não pôde ser aberta/)).toBeOnTheScreen();
    });

    test("cartão de lembretes leva à tela de Lembretes", async () => {
        configurar();
        await renderizar();

        await fireEvent.press(screen.getByText("Nada pendente"));

        expect(navegacao.navigate).toHaveBeenCalledWith("Reminders");
    });
});
