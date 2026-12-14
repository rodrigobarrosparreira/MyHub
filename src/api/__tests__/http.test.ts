import { ErroDeApi, descreverErro, ficouSemConexao, requisitar } from "../http";
import { listarExercicios, criarExercicio, renomearExercicio, definirDiasDaSemana, removerExercicio, obterExercicio, criarRegistro, atualizarRegistro, removerRegistro } from "../exercicios";
import { listarLembretes, criarLembrete, atualizarLembrete, removerLembrete } from "../lembretes";
import { buscarResumo } from "../resumo";

// O módulo de configuração é trocado por um dublê: o teste decide o endereço
// e se ele passou (ou não) na checagem de segurança.
const mockSeguranca = { permitida: true, motivo: null as string | null };

jest.mock("../config", () => ({
    urlDaApi: () => "http://192.168.0.10:3333",
    segurancaDaApi: () => mockSeguranca,
}));

function respostaFalsa(status: number, corpo?: unknown) {
    return {
        status,
        ok: status >= 200 && status < 300,
        text: async () => (corpo === undefined ? "" : typeof corpo === "string" ? corpo : JSON.stringify(corpo)),
    };
}

const fetchFalso = jest.fn();

beforeEach(() => {
    fetchFalso.mockReset();
    global.fetch = fetchFalso as unknown as typeof fetch;
    mockSeguranca.permitida = true;
    mockSeguranca.motivo = null;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
});

describe("requisitar", () => {
    test("faz GET e devolve o JSON", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(200, [{ id: "1" }]));

        const dados = await requisitar("/api/exercicios");

        expect(dados).toEqual([{ id: "1" }]);
        const [url, opcoes] = fetchFalso.mock.calls[0];
        expect(url).toBe("http://192.168.0.10:3333/api/exercicios");
        expect(opcoes.method).toBe("GET");
        expect(opcoes.headers).toEqual({ Accept: "application/json" });
    });

    test("envia corpo JSON e o token no cabeçalho (nunca na URL)", async () => {
        process.env.EXPO_PUBLIC_API_TOKEN = "token-de-teste";
        fetchFalso.mockResolvedValueOnce(respostaFalsa(201, { id: "9" }));

        await requisitar("/api/exercicios", { metodo: "POST", corpo: { nome: "Supino" } });

        const [url, opcoes] = fetchFalso.mock.calls[0];
        expect(url).not.toContain("token-de-teste");
        expect(opcoes.headers).toEqual({
            Accept: "application/json",
            Authorization: "Bearer token-de-teste",
            "Content-Type": "application/json",
        });
        expect(opcoes.body).toBe(JSON.stringify({ nome: "Supino" }));
    });

    test("204 devolve undefined", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(204));

        await expect(requisitar("/api/x", { metodo: "DELETE" })).resolves.toBeUndefined();
    });

    test("erro do servidor usa a mensagem { erro }", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(400, { erro: "Nome obrigatório." }));

        await expect(requisitar("/api/x")).rejects.toMatchObject({
            message: "Nome obrigatório.",
            status: 400,
            semConexao: false,
        });
    });

    test("erro sem corpo JSON usa mensagem genérica", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(500, "<html>"));

        await expect(requisitar("/api/x")).rejects.toThrow("O servidor respondeu com o erro 500.");
    });

    test("401 explica o problema de token", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(401, { erro: "x" }));

        await expect(requisitar("/api/x")).rejects.toMatchObject({ status: 401 });
    });

    test("falha de rede vira ErroDeApi com semConexao", async () => {
        fetchFalso.mockRejectedValueOnce(new TypeError("Network request failed"));

        const erro = await requisitar("/api/x").catch((e) => e);

        expect(erro).toBeInstanceOf(ErroDeApi);
        expect(ficouSemConexao(erro)).toBe(true);
    });

    test("endereço recusado pela regra de segurança nem chama o fetch", async () => {
        mockSeguranca.permitida = false;
        mockSeguranca.motivo = "Conexão recusada: sem HTTPS.";

        await expect(requisitar("/api/x")).rejects.toThrow("Conexão recusada: sem HTTPS.");
        expect(fetchFalso).not.toHaveBeenCalled();
    });

    test("resposta vazia com 200 vira null", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(200));

        await expect(requisitar("/api/x")).resolves.toBeNull();
    });

    test("corpo 200 que não é JSON vira null", async () => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(200, "não é json"));

        await expect(requisitar("/api/x")).resolves.toBeNull();
    });
});

describe("descreverErro e ficouSemConexao", () => {
    test("descreve qualquer tipo de erro", () => {
        expect(descreverErro(new ErroDeApi("Falhou", 400, false))).toBe("Falhou");
        expect(descreverErro(new Error("Outro"))).toBe("Outro");
        expect(descreverErro("texto solto")).toBe("Algo deu errado. Tente novamente.");
        expect(ficouSemConexao(new Error("x"))).toBe(false);
    });
});

describe("módulos de recurso montam método e caminho corretos", () => {
    test.each([
        ["listarExercicios", () => listarExercicios(), "GET", "/api/exercicios"],
        ["obterExercicio", () => obterExercicio("a/b"), "GET", "/api/exercicios/a%2Fb"],
        ["criarExercicio", () => criarExercicio("Supino"), "POST", "/api/exercicios"],
        ["renomearExercicio", () => renomearExercicio("1", "X"), "PUT", "/api/exercicios/1"],
        ["removerExercicio", () => removerExercicio("1"), "DELETE", "/api/exercicios/1"],
        ["definirDiasDaSemana", () => definirDiasDaSemana("1", [1, 3]), "PUT", "/api/exercicios/1/dias"],
        ["criarRegistro", () => criarRegistro("1", { peso: 1, series: 1, repeticoes: 1 }), "POST", "/api/exercicios/1/registros"],
        ["atualizarRegistro", () => atualizarRegistro("1", "2", { peso: 1, series: 1, repeticoes: 1 }), "PUT", "/api/exercicios/1/registros/2"],
        ["removerRegistro", () => removerRegistro("1", "2"), "DELETE", "/api/exercicios/1/registros/2"],
        ["listarLembretes", () => listarLembretes(), "GET", "/api/lembretes"],
        ["criarLembrete", () => criarLembrete({ titulo: "a", texto: "", quando: "x", notificacaoId: null }), "POST", "/api/lembretes"],
        ["atualizarLembrete", () => atualizarLembrete("7", { concluido: true }), "PUT", "/api/lembretes/7"],
        ["removerLembrete", () => removerLembrete("7"), "DELETE", "/api/lembretes/7"],
        ["buscarResumo", () => buscarResumo(), "GET", "/api/resumo"],
    ])("%s", async (_nome, chamada, metodo, caminho) => {
        fetchFalso.mockResolvedValueOnce(respostaFalsa(200, {}));

        await chamada();

        const [url, opcoes] = fetchFalso.mock.calls[0];
        expect(opcoes.method).toBe(metodo);
        expect(url).toBe(`http://192.168.0.10:3333${caminho}`);
    });
});
