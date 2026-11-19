import AsyncStorage from "@react-native-async-storage/async-storage";
import { Perfil, PERFIL_VAZIO } from "../types/perfil";

// Persistência do perfil no aparelho.
//
// Diferente de exercicios.ts e lembretes.ts, aqui o AsyncStorage não é cache de
// nada: o perfil só existe no aparelho, então este arquivo é a fonte da verdade
// dele. O que fica gravado é o nome e o *caminho* da foto — a imagem em si é um
// arquivo na pasta do app (ver src/device/fotos.ts).

const CHAVE = "perfil";

export async function lerPerfil(): Promise<Perfil> {
    const texto = await AsyncStorage.getItem(CHAVE);

    if (texto === null) {
        return PERFIL_VAZIO;
    }

    try {
        const dados = JSON.parse(texto) as Partial<Perfil>;

        return {
            nome: typeof dados.nome === "string" ? dados.nome : "",
            fotoUri: typeof dados.fotoUri === "string" ? dados.fotoUri : null,
        };
    } catch {
        // Conteúdo corrompido: melhor começar limpo do que derrubar o app.
        return PERFIL_VAZIO;
    }
}

export async function gravarPerfil(perfil: Perfil): Promise<void> {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(perfil));
}
