// Ambiente sem câmera/galeria (navegador, build sem o módulo nativo): o
// require dos módulos falha e o app precisa continuar funcionando.

jest.mock("expo-image-picker", () => {
    throw new Error("módulo nativo ausente");
});
jest.mock("expo-file-system", () => {
    throw new Error("módulo nativo ausente");
});

import { apagarFotoGuardada, escolherFoto, fotoAindaExiste, recursoDeFotosDisponivel } from "../fotos";

test("tudo degrada sem lançar exceção", async () => {
    expect(recursoDeFotosDisponivel()).toBe(false);
    await expect(escolherFoto("camera")).resolves.toEqual({ situacao: "indisponivel" });
    // Sem como verificar, a foto salva não é descartada.
    expect(fotoAindaExiste("file:///qualquer")).toBe(true);
    await expect(apagarFotoGuardada("file:///docs/perfil/x.jpg")).resolves.toBeUndefined();
});
