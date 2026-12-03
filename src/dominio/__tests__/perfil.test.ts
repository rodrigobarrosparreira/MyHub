import { avisoDoResultadoDaFoto, iniciaisDoNome, saudacao } from "../perfil";

describe("iniciaisDoNome", () => {
    test.each([
        ["Rodrigo Barros Parreira", "RP"],
        ["  ana  ", "A"],
        ["maria clara", "MC"],
        ["", "?"],
        ["   ", "?"],
    ])("%p -> %p", (nome, esperado) => {
        expect(iniciaisDoNome(nome)).toBe(esperado);
    });
});

test("saudacao", () => {
    expect(saudacao("")).toBe("Seu dia a dia em um lugar só.");
    expect(saudacao("Ana")).toBe("Olá, Ana!");
});

describe("avisoDoResultadoDaFoto", () => {
    test("foto guardada no app vira mensagem de sucesso", () => {
        expect(avisoDoResultadoDaFoto({ situacao: "ok", uri: "file://x.jpg", guardadaNoApp: true }, "camera")).toEqual({
            sucesso: "Foto do perfil atualizada.",
        });
    });

    test("foto que ficou em área temporária vira aviso", () => {
        const retorno = avisoDoResultadoDaFoto({ situacao: "ok", uri: "file://tmp.jpg", guardadaNoApp: false }, "galeria");

        expect(retorno).toMatchObject({ aviso: { tipo: "atencao", ajustes: false } });
    });

    test("cancelar não gera aviso", () => {
        expect(avisoDoResultadoDaFoto({ situacao: "cancelado" }, "camera")).toBeNull();
    });

    test("sem permissão: texto depende da origem e oferece ajustes quando bloqueado", () => {
        const camera = avisoDoResultadoDaFoto({ situacao: "sem-permissao", origem: "camera", podePedirDeNovo: false }, "camera");
        const galeria = avisoDoResultadoDaFoto({ situacao: "sem-permissao", origem: "galeria", podePedirDeNovo: true }, "galeria");

        expect(camera).toMatchObject({ aviso: { ajustes: true } });
        expect(JSON.stringify(camera)).toContain("câmera");
        expect(galeria).toMatchObject({ aviso: { ajustes: false } });
        expect(JSON.stringify(galeria)).toContain("fotos");
    });

    test("indisponível e erro", () => {
        expect(avisoDoResultadoDaFoto({ situacao: "indisponivel" }, "camera")).toMatchObject({ aviso: { tipo: "atencao" } });
        expect(avisoDoResultadoDaFoto({ situacao: "erro", mensagem: "Câmera ocupada" }, "camera")).toEqual({
            aviso: { tipo: "erro", texto: "Câmera ocupada", ajustes: false },
        });
    });
});
