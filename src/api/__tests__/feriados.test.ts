import {
    BRASIL_API_URL,
    ErroDoServicoExterno,
    buscarFeriados,
    descreverErroDoServico,
    servicoForaDeAlcance,
} from "../feriados";

const fetchFalso = jest.fn();

function resposta(status: number, corpo: unknown) {
    return { status, ok: status >= 200 && status < 300, text: async () => (typeof corpo === "string" ? corpo : JSON.stringify(corpo)) };
}

beforeEach(() => {
    fetchFalso.mockReset();
    global.fetch = fetchFalso as unknown as typeof fetch;
});

describe("buscarFeriados (BrasilAPI simulada)", () => {
    test("usa HTTPS e devolve só os itens no formato esperado", async () => {
        fetchFalso.mockResolvedValueOnce(
            resposta(200, [
                { date: "2026-12-25", name: "Natal", type: "national" },
                { lixo: true },
                null,
            ])
        );

        const feriados = await buscarFeriados(2026);

        expect(BRASIL_API_URL.startsWith("https://")).toBe(true);
        expect(fetchFalso.mock.calls[0][0]).toBe("https://brasilapi.com.br/api/feriados/v1/2026");
        expect(feriados).toEqual([{ date: "2026-12-25", name: "Natal", type: "national" }]);
    });

    test("recusa ano fora da faixa sem chamar a rede", async () => {
        await expect(buscarFeriados(1800)).rejects.toThrow("Ano inválido");
        await expect(buscarFeriados(2026.5)).rejects.toBeInstanceOf(ErroDoServicoExterno);
        expect(fetchFalso).not.toHaveBeenCalled();
    });

    test("erro da API usa a mensagem dela", async () => {
        fetchFalso.mockResolvedValueOnce(resposta(404, { message: "Ano não suportado" }));

        await expect(buscarFeriados(2026)).rejects.toMatchObject({ message: "Ano não suportado", status: 404 });
    });

    test("erro sem mensagem usa texto genérico", async () => {
        fetchFalso.mockResolvedValueOnce(resposta(503, "indisponível"));

        await expect(buscarFeriados(2026)).rejects.toThrow("A BrasilAPI respondeu com o erro 503.");
    });

    test("resposta que não é lista é recusada", async () => {
        fetchFalso.mockResolvedValueOnce(resposta(200, { message: "estranho" }));

        await expect(buscarFeriados(2026)).rejects.toThrow("formato inesperado");
    });

    test("sem internet", async () => {
        fetchFalso.mockRejectedValueOnce(new TypeError("Network request failed"));

        const erro = await buscarFeriados(2026).catch((e) => e);

        expect(servicoForaDeAlcance(erro)).toBe(true);
        expect(descreverErroDoServico(erro)).toContain("Verifique a conexão");
    });

    test("descreverErroDoServico com outros erros", () => {
        expect(descreverErroDoServico(new Error("x"))).toBe("x");
        expect(descreverErroDoServico(42)).toBe("Não foi possível consultar os feriados.");
        expect(servicoForaDeAlcance(new Error("x"))).toBe(false);
    });
});
