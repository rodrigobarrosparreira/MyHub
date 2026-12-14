// Ambiente sem o seletor de arquivos nativo: a função responde "indisponivel".

jest.mock("expo-document-picker", () => {
    throw new Error("módulo nativo ausente");
});

import { escolherCsv } from "../arquivos";

test("sem o módulo nativo não lança exceção", async () => {
    await expect(escolherCsv()).resolves.toEqual({ situacao: "indisponivel" });
});
