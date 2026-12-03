// Testes do único módulo que fala com câmera, galeria e arquivos.
// O hardware é substituído por dublês (mocks): nenhum teste abre câmera de verdade.

const mockImagens = {
    requestCameraPermissionsAsync: jest.fn(),
    requestMediaLibraryPermissionsAsync: jest.fn(),
    launchCameraAsync: jest.fn(),
    launchImageLibraryAsync: jest.fn(),
};

const mockArquivos = {
    existentes: new Set<string>(),
    copias: [] as [string, string][],
    apagados: [] as string[],
    falharCopia: false,
};

jest.mock("expo-image-picker", () => mockImagens);

jest.mock("expo-file-system", () => {
    class Directory {
        uri: string;
        constructor(base: string, nome: string) {
            this.uri = `${base}/${nome}`;
        }
        get exists() {
            return mockArquivos.existentes.has(this.uri);
        }
        create() {
            mockArquivos.existentes.add(this.uri);
        }
    }

    class File {
        uri: string;
        constructor(base: string | Directory, nome?: string) {
            this.uri = nome === undefined ? String(base) : `${typeof base === "string" ? base : base.uri}/${nome}`;
        }
        get exists() {
            return mockArquivos.existentes.has(this.uri);
        }
        async copy(destino: File) {
            if (mockArquivos.falharCopia) {
                throw new Error("disco cheio");
            }
            mockArquivos.copias.push([this.uri, destino.uri]);
            mockArquivos.existentes.add(destino.uri);
        }
        delete() {
            mockArquivos.apagados.push(this.uri);
            mockArquivos.existentes.delete(this.uri);
        }
    }

    return { File, Directory, Paths: { document: "file:///docs" } };
});

import { apagarFotoGuardada, escolherFoto, fotoAindaExiste, recursoDeFotosDisponivel } from "../fotos";

beforeEach(() => {
    jest.clearAllMocks();
    mockArquivos.existentes.clear();
    mockArquivos.copias = [];
    mockArquivos.apagados = [];
    mockArquivos.falharCopia = false;
    mockImagens.requestCameraPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
    mockImagens.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
});

describe("escolherFoto", () => {
    test("câmera: pede permissão, tira a foto e guarda na pasta do app", async () => {
        mockImagens.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///tmp/abc.PNG?x=1" }] });

        const resultado = await escolherFoto("camera");

        expect(mockImagens.requestCameraPermissionsAsync).toHaveBeenCalled();
        expect(resultado).toMatchObject({ situacao: "ok", guardadaNoApp: true });
        if (resultado.situacao === "ok") {
            expect(resultado.uri).toMatch(/^file:\/\/\/docs\/perfil\/foto-\d+\.png$/);
        }
        expect(mockArquivos.copias).toHaveLength(1);
    });

    test("galeria usa a permissão de fotos", async () => {
        mockImagens.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///tmp/sem-extensao" }] });

        const resultado = await escolherFoto("galeria");

        expect(mockImagens.requestMediaLibraryPermissionsAsync).toHaveBeenCalled();
        expect(resultado.situacao === "ok" && resultado.uri.endsWith(".jpg")).toBe(true);
    });

    test("permissão negada", async () => {
        mockImagens.requestCameraPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });

        await expect(escolherFoto("camera")).resolves.toEqual({
            situacao: "sem-permissao",
            origem: "camera",
            podePedirDeNovo: false,
        });
        expect(mockImagens.launchCameraAsync).not.toHaveBeenCalled();
    });

    test("usuário cancelou", async () => {
        mockImagens.launchCameraAsync.mockResolvedValue({ canceled: true, assets: [] });

        await expect(escolherFoto("camera")).resolves.toEqual({ situacao: "cancelado" });
    });

    test("aparelho não devolveu imagem", async () => {
        mockImagens.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [] });

        await expect(escolherFoto("camera")).resolves.toMatchObject({ situacao: "erro" });
    });

    test("cópia falhou: usa a URI temporária e avisa", async () => {
        mockArquivos.falharCopia = true;
        mockImagens.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///tmp/a.jpg" }] });

        await expect(escolherFoto("camera")).resolves.toEqual({
            situacao: "ok",
            uri: "file:///tmp/a.jpg",
            guardadaNoApp: false,
        });
    });

    test("exceção do sistema vira situação de erro (nunca lança)", async () => {
        mockImagens.launchCameraAsync.mockRejectedValue(new Error("Câmera ocupada"));

        await expect(escolherFoto("camera")).resolves.toEqual({ situacao: "erro", mensagem: "Câmera ocupada" });

        mockImagens.launchCameraAsync.mockRejectedValue("sem detalhes");
        await expect(escolherFoto("camera")).resolves.toMatchObject({ situacao: "erro" });
    });
});

describe("arquivos guardados", () => {
    test("recursoDeFotosDisponivel", () => {
        expect(recursoDeFotosDisponivel()).toBe(true);
    });

    test("fotoAindaExiste consulta o sistema de arquivos", () => {
        mockArquivos.existentes.add("file:///docs/perfil/foto-1.jpg");

        expect(fotoAindaExiste("file:///docs/perfil/foto-1.jpg")).toBe(true);
        expect(fotoAindaExiste("file:///docs/perfil/foto-2.jpg")).toBe(false);
    });

    test("apagarFotoGuardada só apaga o que é do app", async () => {
        mockArquivos.existentes.add("file:///docs/perfil/foto-1.jpg");

        await apagarFotoGuardada("file:///tmp/da-galeria.jpg");
        await apagarFotoGuardada(null);
        await apagarFotoGuardada("file:///docs/perfil/nao-existe.jpg");
        await apagarFotoGuardada("file:///docs/perfil/foto-1.jpg");

        expect(mockArquivos.apagados).toEqual(["file:///docs/perfil/foto-1.jpg"]);
    });
});
