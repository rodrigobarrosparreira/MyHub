// Testes do seletor de arquivo (CSV). O sistema de arquivos é um dublê.

const mockSeletor = { getDocumentAsync: jest.fn() };
const mockConteudos = new Map<string, string>();

jest.mock("expo-document-picker", () => mockSeletor);

jest.mock("expo-file-system", () => ({
    File: class {
        uri: string;
        constructor(uri: string) {
            this.uri = uri;
        }
        async text() {
            const conteudo = mockConteudos.get(this.uri);
            if (conteudo === undefined) {
                throw new Error("");
            }
            return conteudo;
        }
    },
}));

import { escolherCsv } from "../arquivos";

beforeEach(() => {
    jest.clearAllMocks();
    mockConteudos.clear();
});

describe("escolherCsv", () => {
    test("devolve nome e conteúdo do arquivo escolhido", async () => {
        mockConteudos.set("file:///cache/fatura.csv", "date,title,amount");
        mockSeletor.getDocumentAsync.mockResolvedValue({
            canceled: false,
            assets: [{ uri: "file:///cache/fatura.csv", name: "fatura.csv", size: 17 }],
        });

        await expect(escolherCsv()).resolves.toEqual({
            situacao: "ok",
            nome: "fatura.csv",
            texto: "date,title,amount",
        });
        expect(mockSeletor.getDocumentAsync).toHaveBeenCalledWith(
            expect.objectContaining({ copyToCacheDirectory: false, multiple: false })
        );
    });

    test("cancelado, sem arquivo, grande demais e erro de leitura", async () => {
        mockSeletor.getDocumentAsync.mockResolvedValueOnce({ canceled: true, assets: null });
        await expect(escolherCsv()).resolves.toEqual({ situacao: "cancelado" });

        mockSeletor.getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [] });
        await expect(escolherCsv()).resolves.toMatchObject({ situacao: "erro" });

        mockSeletor.getDocumentAsync.mockResolvedValueOnce({
            canceled: false,
            assets: [{ uri: "file:///x.csv", name: "x.csv", size: 10 * 1024 * 1024 }],
        });
        await expect(escolherCsv()).resolves.toEqual({
            situacao: "erro",
            mensagem: "O arquivo é grande demais (máximo de 2 MB).",
        });

        mockSeletor.getDocumentAsync.mockResolvedValueOnce({
            canceled: false,
            assets: [{ uri: "file:///sumiu.csv", name: "sumiu.csv" }],
        });
        await expect(escolherCsv()).resolves.toEqual({
            situacao: "erro",
            mensagem: "Não foi possível abrir o arquivo.",
        });

        mockSeletor.getDocumentAsync.mockRejectedValueOnce(new Error("sem permissão"));
        await expect(escolherCsv()).resolves.toEqual({ situacao: "erro", mensagem: "sem permissão" });
    });
});
