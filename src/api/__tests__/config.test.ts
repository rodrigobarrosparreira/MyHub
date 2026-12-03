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

describe("API_URL", () => {
    const original = process.env.EXPO_PUBLIC_API_URL;

    afterEach(() => {
        process.env.EXPO_PUBLIC_API_URL = original;
    });

    test("é avaliada pela regra de segurança na carga do módulo", () => {
        process.env.EXPO_PUBLIC_API_URL = "http://servidor-publico.com";

        jest.isolateModules(() => {
            const { API_URL, SEGURANCA_DA_API } = require("../config");

            expect(API_URL).toBe("http://servidor-publico.com");
            expect(SEGURANCA_DA_API.permitida).toBe(false);
        });
    });
});
