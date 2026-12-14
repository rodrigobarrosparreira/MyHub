import { requisitar } from "../http";
import { enviarAvisosDeHoje, enviarNotificacaoDeTeste, estadoDoPush, registrarDispositivo, removerDispositivo } from "../notificacoes";
import { servidorResponde } from "../servidor";

jest.mock("../http", () => ({ requisitar: jest.fn(() => Promise.resolve({})) }));

beforeEach(() => jest.clearAllMocks());

test("cada função chama o endpoint certo; o token vai no corpo, nunca na URL", async () => {
    await registrarDispositivo("tok", "android");
    await removerDispositivo("tok");
    await estadoDoPush();
    await enviarNotificacaoDeTeste();
    await enviarAvisosDeHoje();

    expect(jest.mocked(requisitar).mock.calls).toEqual([
        ["/api/dispositivos", { metodo: "POST", corpo: { token: "tok", plataforma: "android" } }],
        ["/api/dispositivos", { metodo: "DELETE", corpo: { token: "tok" } }],
        ["/api/notificacoes"],
        ["/api/notificacoes/teste", { metodo: "POST" }],
        ["/api/notificacoes/avisos-do-dia", { metodo: "POST" }],
    ]);
});

describe("servidorResponde", () => {
    const fetchFalso = jest.fn();

    beforeEach(() => {
        global.fetch = fetchFalso as unknown as typeof fetch;
    });

    test("true só quando /api/health diz ok", async () => {
        fetchFalso.mockResolvedValueOnce({ ok: true, json: async () => ({ status: "ok" }) });
        fetchFalso.mockResolvedValueOnce({ ok: true, json: async () => ({ status: "outro" }) });
        fetchFalso.mockResolvedValueOnce({ ok: false });
        fetchFalso.mockRejectedValueOnce(new Error("rede"));

        expect(await servidorResponde("http://10.0.0.1:3333")).toBe(true);
        expect(fetchFalso).toHaveBeenCalledWith("http://10.0.0.1:3333/api/health", expect.any(Object));
        expect(await servidorResponde("x")).toBe(false);
        expect(await servidorResponde("x")).toBe(false);
        expect(await servidorResponde("x")).toBe(false);
    });
});
