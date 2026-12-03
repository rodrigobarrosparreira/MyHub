import { avaliarUrl, exigirHttps, hostEhLocal } from "../seguranca";

describe("hostEhLocal", () => {
    test.each(["localhost", "127.0.0.1", "10.0.2.2", "192.168.0.10", "172.16.5.4", "172.31.255.1", "meu-pc.local", "[::1]"])(
        "%s é local",
        (host) => expect(hostEhLocal(host)).toBe(true)
    );

    test.each(["brasilapi.com.br", "8.8.8.8", "172.32.0.1", "192.169.0.1", "300.1.1.1", "exemplo.com"])(
        "%s não é local",
        (host) => expect(hostEhLocal(host)).toBe(false)
    );
});

describe("avaliarUrl", () => {
    test("HTTPS é sempre permitido e seguro", () => {
        expect(avaliarUrl("https://api.exemplo.com/api")).toMatchObject({
            protocolo: "https",
            host: "api.exemplo.com",
            segura: true,
            permitida: true,
            motivo: null,
        });
    });

    test("HTTP na rede local é permitido, mas não é seguro", () => {
        expect(avaliarUrl("http://192.168.0.10:3333")).toMatchObject({ segura: false, permitida: true });
    });

    test("HTTP para a internet é recusado", () => {
        const avaliacao = avaliarUrl("http://api.exemplo.com");

        expect(avaliacao.permitida).toBe(false);
        expect(avaliacao.motivo).toContain("não usa HTTPS");
    });

    test("URL malformada ou com outro protocolo é recusada", () => {
        for (const url of ["ftp://exemplo.com", "exemplo.com", ""]) {
            expect(avaliarUrl(url)).toMatchObject({ permitida: false, protocolo: null });
        }
    });

    test("exigirHttps devolve a URL ou lança erro", () => {
        expect(exigirHttps("https://brasilapi.com.br/api")).toBe("https://brasilapi.com.br/api");
        expect(() => exigirHttps("http://localhost:3333")).toThrow("HTTPS");
    });
});
