import { cabecalhosDeAutenticacao, lerTokenDaApi } from "../credenciais";

describe("credenciais", () => {
    test("lerTokenDaApi trata ausente e vazio como sem token", () => {
        expect(lerTokenDaApi(undefined)).toBeNull();
        expect(lerTokenDaApi("   ")).toBeNull();
        expect(lerTokenDaApi(" valor-de-teste ")).toBe("valor-de-teste");
    });

    test("lerTokenDaApi lê EXPO_PUBLIC_API_TOKEN por padrão", () => {
        const original = process.env.EXPO_PUBLIC_API_TOKEN;
        process.env.EXPO_PUBLIC_API_TOKEN = "valor-do-ambiente";

        try {
            expect(lerTokenDaApi()).toBe("valor-do-ambiente");
        } finally {
            process.env.EXPO_PUBLIC_API_TOKEN = original;
        }
    });

    test("cabecalhosDeAutenticacao monta o Bearer só quando há token", () => {
        expect(cabecalhosDeAutenticacao(null)).toEqual({});
        expect(cabecalhosDeAutenticacao("abc")).toEqual({ Authorization: "Bearer abc" });
    });
});
