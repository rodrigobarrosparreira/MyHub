import AsyncStorage from "@react-native-async-storage/async-storage";
import * as cacheDeExercicios from "../exercicios";
import * as cacheDeLembretes from "../lembretes";
import { gravarPerfil, lerPerfil } from "../perfil";

// AsyncStorage é o dublê em memória configurado em jest.setup.js.

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe.each([
    ["exercicios", cacheDeExercicios],
    ["lembretes", cacheDeLembretes],
])("cache de %s", (chave, modulo) => {
    test("vazio quando nada foi gravado", async () => {
        await expect(modulo.lerCache()).resolves.toEqual([]);
    });

    test("grava e lê de volta", async () => {
        const lista = [{ id: "1" }] as never[];

        await modulo.gravarCache(lista);

        expect(await AsyncStorage.getItem(chave)).toBe(JSON.stringify(lista));
        await expect(modulo.lerCache()).resolves.toEqual(lista);
    });

    test("conteúdo corrompido ou que não é lista vira lista vazia", async () => {
        await AsyncStorage.setItem(chave, "{quebrado");
        await expect(modulo.lerCache()).resolves.toEqual([]);

        await AsyncStorage.setItem(chave, JSON.stringify({ a: 1 }));
        await expect(modulo.lerCache()).resolves.toEqual([]);
    });
});

describe("perfil", () => {
    test("perfil vazio por padrão", async () => {
        await expect(lerPerfil()).resolves.toEqual({ nome: "", fotoUri: null });
    });

    test("grava e lê", async () => {
        await gravarPerfil({ nome: "Ana", fotoUri: "file://foto.jpg" });

        await expect(lerPerfil()).resolves.toEqual({ nome: "Ana", fotoUri: "file://foto.jpg" });
    });

    test("campos com tipo errado são descartados e JSON quebrado vira perfil vazio", async () => {
        await AsyncStorage.setItem("perfil", JSON.stringify({ nome: 1, fotoUri: 2 }));
        await expect(lerPerfil()).resolves.toEqual({ nome: "", fotoUri: null });

        await AsyncStorage.setItem("perfil", "{x");
        await expect(lerPerfil()).resolves.toEqual({ nome: "", fotoUri: null });
    });
});
