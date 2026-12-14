import { Alert } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import ConfigurarNotificacoes, { descreverEstadoDoPush } from "../ConfigurarNotificacoes";
import { enviarAvisosDeHoje, enviarNotificacaoDeTeste, estadoDoPush } from "../../api/notificacoes";
import { ativarPush, motivoDePushIndisponivel } from "../../notifications/push";
import { ErroDeApi } from "../../api/http";

jest.mock("../../api/notificacoes");
jest.mock("../../notifications/push", () => ({ ativarPush: jest.fn(), motivoDePushIndisponivel: jest.fn() }));

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(motivoDePushIndisponivel).mockReturnValue(null);
    jest.mocked(estadoDoPush).mockResolvedValue({ configurado: true, dispositivos: 1 });
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

test("descreve o estado do push no servidor", () => {
    expect(descreverEstadoDoPush(null)).toBe("Consultando o servidor...");
    expect(descreverEstadoDoPush({ configurado: false, dispositivos: 0 })).toMatch(/sem o Firebase/);
    expect(descreverEstadoDoPush({ configurado: true, dispositivos: 2 })).toBe(
        "Push ligado no servidor · 2 aparelhos registrados."
    );
});

test("ativa, envia o teste e os avisos de hoje", async () => {
    jest.mocked(ativarPush).mockResolvedValue({ ok: true, valor: "t" });
    jest.mocked(enviarNotificacaoDeTeste).mockResolvedValue({ enviados: 1, falhas: 0 });
    jest.mocked(enviarAvisosDeHoje).mockResolvedValueOnce({ avisos: 2, enviados: 2, falhas: 0 }).mockResolvedValueOnce({ avisos: 0, enviados: 0, falhas: 0 });

    await render(<ConfigurarNotificacoes />);
    expect(await screen.findByText("Push ligado no servidor · 1 aparelho registrado.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Ativar notificações"));
    expect(await screen.findByText("Notificações ativadas neste aparelho.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Enviar notificação de teste"));
    expect(await screen.findByText("Enviada. Ela chega em alguns segundos.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Enviar avisos de hoje"));
    expect(await screen.findByText("2 aviso(s) de hoje enviado(s).")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Enviar avisos de hoje"));
    expect(await screen.findByText("Nada para avisar hoje.")).toBeOnTheScreen();
});

test("falhas viram alerta ou aviso, e sem push no ambiente só explica", async () => {
    jest.mocked(ativarPush).mockResolvedValue({ ok: false, mensagem: "Sem permissão." });
    jest.mocked(enviarNotificacaoDeTeste).mockRejectedValue(new ErroDeApi("Push desligado no servidor.", 503, false));

    await render(<ConfigurarNotificacoes />);
    await screen.findByText("Push ligado no servidor · 1 aparelho registrado.");

    await fireEvent.press(screen.getByText("Ativar notificações"));
    expect(alerta).toHaveBeenCalledWith("Notificações", "Sem permissão.");

    await fireEvent.press(screen.getByText("Enviar notificação de teste"));
    expect(alerta).toHaveBeenLastCalledWith("Não foi possível enviar", "Push desligado no servidor.");
});

test("servidor fora do ar mostra aviso; Expo Go só mostra o motivo", async () => {
    jest.mocked(estadoDoPush).mockRejectedValue(new ErroDeApi("Servidor fora.", null, true));
    const { unmount } = await render(<ConfigurarNotificacoes />);

    expect(await screen.findByText("Servidor fora.")).toBeOnTheScreen();
    expect(screen.getByText("Servidor fora do ar.")).toBeOnTheScreen();
    await unmount();

    jest.mocked(motivoDePushIndisponivel).mockReturnValue("No Expo Go do Android não há notificações push.");
    await render(<ConfigurarNotificacoes />);

    expect(screen.getByText("No Expo Go do Android não há notificações push.")).toBeOnTheScreen();
    expect(screen.queryByText("Ativar notificações")).toBeNull();
});
