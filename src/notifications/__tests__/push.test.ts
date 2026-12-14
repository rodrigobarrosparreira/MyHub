// Testes do push: leitura do destino da notificação, ativação (permissão,
// canal, token, registro no servidor) e toques nas notificações.

const mockNotificacoes = {
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    setNotificationChannelAsync: jest.fn(),
    getDevicePushTokenAsync: jest.fn(),
    getLastNotificationResponseAsync: jest.fn(),
    addNotificationResponseReceivedListener: jest.fn(),
    AndroidImportance: { HIGH: 4 },
};

const mockRegistrar = jest.fn();

jest.mock("expo-notifications", () => mockNotificacoes);
jest.mock("../../api/notificacoes", () => ({ registrarDispositivo: (...args: unknown[]) => mockRegistrar(...args) }));

function carregar(ambiente: { expoGo: boolean; plataforma: "android" | "ios" | "web" }) {
    let modulo: typeof import("../push") | undefined;

    jest.isolateModules(() => {
        jest.doMock("expo-constants", () => ({
            __esModule: true,
            default: { executionEnvironment: ambiente.expoGo ? "storeClient" : "standalone" },
            ExecutionEnvironment: { StoreClient: "storeClient" },
        }));
        require("react-native").Platform.OS = ambiente.plataforma;
        modulo = require("../push");
    });

    return modulo!;
}

const resposta = (data: unknown) => ({ notification: { request: { content: { data } } } });

beforeEach(() => {
    jest.clearAllMocks();
    mockNotificacoes.getPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockNotificacoes.getDevicePushTokenAsync.mockResolvedValue({ type: "android", data: "token-fcm" });
    mockRegistrar.mockResolvedValue({ registrado: true });
});

describe("destinoDaNotificacao", () => {
    const { destinoDaNotificacao } = carregar({ expoGo: false, plataforma: "android" });

    test("lê a tela e os parâmetros em JSON", () => {
        expect(destinoDaNotificacao({ tela: "Bills", params: '{"destaque":"c1"}' })).toEqual({
            tela: "Bills",
            params: { destaque: "c1" },
        });
        expect(destinoDaNotificacao({ tela: "Gym", params: "{}" })).toEqual({ tela: "Gym", params: undefined });
    });

    test("dados estranhos ou tela desconhecida abrem o Início", () => {
        const inicio = { tela: "Home", params: undefined };

        expect(destinoDaNotificacao(null)).toEqual(inicio);
        expect(destinoDaNotificacao({ tela: "Admin" })).toEqual(inicio);
        expect(destinoDaNotificacao({ tela: "Finances", params: "{quebrado" })).toEqual({ tela: "Finances", params: undefined });
    });
});

describe("ativarPush", () => {
    test("Android: cria o canal, pega o token e registra no servidor", async () => {
        const push = carregar({ expoGo: false, plataforma: "android" });

        await expect(push.ativarPush()).resolves.toEqual({ ok: true, valor: "token-fcm" });
        expect(mockNotificacoes.setNotificationChannelAsync).toHaveBeenCalledWith("avisos", expect.objectContaining({ importance: 4 }));
        expect(mockRegistrar).toHaveBeenCalledWith("token-fcm", "android");
        expect(mockNotificacoes.requestPermissionsAsync).not.toHaveBeenCalled();
    });

    test("pede permissão quando falta; sem permissão explica onde ativar", async () => {
        const push = carregar({ expoGo: false, plataforma: "android" });
        mockNotificacoes.getPermissionsAsync.mockResolvedValue({ status: "undetermined" });
        mockNotificacoes.requestPermissionsAsync.mockResolvedValue({ status: "denied" });

        const resultado = await push.ativarPush();

        expect(mockNotificacoes.requestPermissionsAsync).toHaveBeenCalled();
        expect(resultado).toEqual({ ok: false, mensagem: expect.stringMatching(/Configurações > Apps > MyHub/) });
    });

    test("na abertura do app não pede permissão", async () => {
        const push = carregar({ expoGo: false, plataforma: "android" });
        mockNotificacoes.getPermissionsAsync.mockResolvedValue({ status: "undetermined" });

        expect((await push.ativarPush({ pedirPermissao: false })).ok).toBe(false);
        expect(mockNotificacoes.requestPermissionsAsync).not.toHaveBeenCalled();
    });

    test("falha do Firebase e do servidor viram mensagem", async () => {
        const push = carregar({ expoGo: false, plataforma: "ios" });

        mockNotificacoes.getDevicePushTokenAsync.mockRejectedValueOnce(new Error("sem firebase"));
        expect(await push.ativarPush()).toEqual({ ok: false, mensagem: expect.stringMatching(/google-services.json/) });

        mockRegistrar.mockRejectedValueOnce(new Error("servidor fora"));
        expect(await push.ativarPush()).toEqual({ ok: false, mensagem: expect.stringMatching(/servidor fora/) });
        expect(mockNotificacoes.setNotificationChannelAsync).not.toHaveBeenCalled();
    });

    test("Expo Go no Android e web explicam por que não há push", async () => {
        const expoGo = carregar({ expoGo: true, plataforma: "android" });
        const web = carregar({ expoGo: false, plataforma: "web" });

        expect(expoGo.motivoDePushIndisponivel()).toMatch(/Expo Go/);
        expect((await expoGo.ativarPush()).ok).toBe(false);
        expect(web.motivoDePushIndisponivel()).toMatch(/só funcionam no celular/);
        expect(expoGo.ouvirToquesNasNotificacoes(jest.fn())).toEqual(expect.any(Function));
    });
});

describe("ouvirToquesNasNotificacoes", () => {
    test("abre a notificação que abriu o app e as tocadas depois; para ao sair", async () => {
        const push = carregar({ expoGo: false, plataforma: "android" });
        const remover = jest.fn();
        let ouvinte: (r: unknown) => void = () => undefined;

        mockNotificacoes.getLastNotificationResponseAsync.mockResolvedValue(resposta({ tela: "Gym", params: "{}" }));
        mockNotificacoes.addNotificationResponseReceivedListener.mockImplementation((funcao) => {
            ouvinte = funcao;
            return { remove: remover };
        });

        const abrir = jest.fn();
        const parar = push.ouvirToquesNasNotificacoes(abrir);

        await Promise.resolve();
        await Promise.resolve();
        ouvinte(resposta({ tela: "Bills", params: '{"destaque":"c1"}' }));

        expect(abrir).toHaveBeenNthCalledWith(1, { tela: "Gym", params: undefined });
        expect(abrir).toHaveBeenNthCalledWith(2, { tela: "Bills", params: { destaque: "c1" } });

        parar();
        expect(remover).toHaveBeenCalled();
    });
});
