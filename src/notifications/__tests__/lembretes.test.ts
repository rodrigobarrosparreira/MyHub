// Testes do agendamento de notificações, com expo-notifications simulado.

const mockNotificacoes = {
    setNotificationHandler: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn(),
    cancelScheduledNotificationAsync: jest.fn(),
    SchedulableTriggerInputTypes: { DATE: "date" },
};

jest.mock("expo-notifications", () => mockNotificacoes);

function carregar(ambiente: { expoGo: boolean; plataforma: "android" | "ios" }) {
    let modulo: typeof import("../lembretes") | undefined;

    jest.isolateModules(() => {
        jest.doMock("expo-constants", () => ({
            __esModule: true,
            default: { executionEnvironment: ambiente.expoGo ? "storeClient" : "standalone" },
            ExecutionEnvironment: { StoreClient: "storeClient" },
        }));
        require("react-native").Platform.OS = ambiente.plataforma;
        modulo = require("../lembretes");
    });

    return modulo!;
}

beforeEach(() => jest.clearAllMocks());

describe("com notificações disponíveis", () => {
    test("pede permissão, agenda e cancela", async () => {
        const notificacoes = carregar({ expoGo: false, plataforma: "ios" });
        mockNotificacoes.requestPermissionsAsync.mockResolvedValue({ status: "granted" });
        mockNotificacoes.scheduleNotificationAsync.mockResolvedValue("id-123");
        const quando = new Date(2030, 0, 1, 9);

        expect(notificacoes.notificacoesDisponiveis).toBe(true);
        await expect(notificacoes.pedirPermissao()).resolves.toBe(true);
        await expect(notificacoes.agendarNotificacao("Título", "Texto", quando)).resolves.toBe("id-123");
        await notificacoes.cancelarNotificacao("id-123");

        expect(mockNotificacoes.setNotificationHandler).toHaveBeenCalledTimes(1);
        expect(mockNotificacoes.scheduleNotificationAsync).toHaveBeenCalledWith({
            content: { title: "Título", body: "Texto", data: { tela: "Reminders", params: "{}" } },
            trigger: { type: "date", date: quando },
        });
        expect(mockNotificacoes.cancelScheduledNotificationAsync).toHaveBeenCalledWith("id-123");

        // O comportamento configurado mostra o aviso na tela.
        const { handleNotification } = mockNotificacoes.setNotificationHandler.mock.calls[0][0];
        await expect(handleNotification()).resolves.toMatchObject({ shouldShowBanner: true });
    });

    test("permissão negada", async () => {
        const notificacoes = carregar({ expoGo: false, plataforma: "ios" });
        mockNotificacoes.requestPermissionsAsync.mockResolvedValue({ status: "denied" });

        await expect(notificacoes.pedirPermissao()).resolves.toBe(false);
    });
});

describe("Expo Go no Android (sem notificações)", () => {
    test("nada é agendado e nada quebra", async () => {
        const notificacoes = carregar({ expoGo: true, plataforma: "android" });

        expect(notificacoes.notificacoesDisponiveis).toBe(false);
        await expect(notificacoes.pedirPermissao()).resolves.toBe(false);
        await expect(notificacoes.agendarNotificacao("a", "b", new Date())).resolves.toBeNull();
        await expect(notificacoes.cancelarNotificacao("x")).resolves.toBeUndefined();
        expect(mockNotificacoes.scheduleNotificationAsync).not.toHaveBeenCalled();
    });
});
