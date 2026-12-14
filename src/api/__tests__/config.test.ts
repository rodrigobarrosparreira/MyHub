import { hostDoMetro, resolverUrlDaApi } from "../config";

describe("hostDoMetro", () => {
    test("usa o hostUri do expoConfig", () => {
        expect(hostDoMetro({ expoConfig: { hostUri: "192.168.0.10:8081" } })).toBe("192.168.0.10");
    });

    test("cai para o Expo Go (hostUri ou debuggerHost)", () => {
        expect(hostDoMetro({ expoConfig: null, expoGoConfig: { hostUri: "10.0.0.5:8081" } })).toBe("10.0.0.5");
        expect(hostDoMetro({ expoGoConfig: { debuggerHost: "10.0.0.6:8081" } })).toBe("10.0.0.6");
    });

    test("devolve null sem informação", () => {
        expect(hostDoMetro({})).toBeNull();
        expect(hostDoMetro({ expoConfig: { hostUri: ":8081" } })).toBeNull();
    });
});

describe("resolverUrlDaApi", () => {
    test("prefere a URL configurada, sem barra no final", () => {
        expect(resolverUrlDaApi(" https://api.exemplo.com/// ", "192.168.0.10")).toBe("https://api.exemplo.com");
    });

    test("sem configuração usa o IP do Metro na porta 3333", () => {
        expect(resolverUrlDaApi(undefined, "192.168.0.10")).toBe("http://192.168.0.10:3333");
        expect(resolverUrlDaApi("   ", null)).toBe("http://localhost:3333");
    });
});

describe("endereço em uso", () => {
    const original = process.env.EXPO_PUBLIC_API_URL;

    afterEach(() => {
        process.env.EXPO_PUBLIC_API_URL = original;
    });

    test("o padrão da build é avaliado pela regra de segurança", () => {
        process.env.EXPO_PUBLIC_API_URL = "http://servidor-publico.com";

        jest.isolateModules(() => {
            const { URL_PADRAO, urlDaApi, segurancaDaApi } = require("../config");

            expect(URL_PADRAO).toBe("http://servidor-publico.com");
            expect(urlDaApi()).toBe("http://servidor-publico.com");
            expect(segurancaDaApi().permitida).toBe(false);
        });
    });

    test("trocar o endereço refaz a checagem; null volta ao padrão", () => {
        process.env.EXPO_PUBLIC_API_URL = "http://192.168.0.5:3333";

        jest.isolateModules(() => {
            const { urlDaApi, segurancaDaApi, usarUrlDaApi } = require("../config");

            usarUrlDaApi("https://api.exemplo.com");
            expect(urlDaApi()).toBe("https://api.exemplo.com");
            expect(segurancaDaApi().segura).toBe(true);

            usarUrlDaApi(null);
            expect(urlDaApi()).toBe("http://192.168.0.5:3333");
        });
    });
});

describe("normalizarEnderecoDoServidor", () => {
    const { normalizarEnderecoDoServidor } = require("../config");

    test.each([
        ["192.168.0.10", "http://192.168.0.10:3333"],
        ["  http://10.0.0.2:4000/ ", "http://10.0.0.2:4000"],
        ["https://api.exemplo.com", "https://api.exemplo.com"],
        ["meu-pc.local", "http://meu-pc.local:3333"],
    ])("%s vira %s", (digitado, esperado) => {
        expect(normalizarEnderecoDoServidor(digitado)).toEqual({ ok: true, valor: esperado });
    });

    test("vazio e HTTP público são recusados com explicação", () => {
        expect(normalizarEnderecoDoServidor(" ")).toEqual({
            ok: false,
            mensagem: "Digite o endereço do servidor, por exemplo 192.168.0.10.",
        });
        expect(normalizarEnderecoDoServidor("servidor-publico.com").ok).toBe(false);
    });
});
