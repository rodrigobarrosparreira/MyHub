import AsyncStorage from "@react-native-async-storage/async-storage";
import { usarUrlDaApi } from "../api/config";

// Endereço do servidor escolhido na tela Perfil. Fica salvo no aparelho para
// o APK continuar achando o computador depois de fechado e aberto de novo.

const CHAVE = "servidor";

/** Lê o endereço salvo e passa a usá-lo. Chamado uma vez, na abertura do app. */
export async function carregarServidorSalvo(): Promise<void> {
    try {
        const salvo = await AsyncStorage.getItem(CHAVE);

        usarUrlDaApi(salvo === null || salvo.trim() === "" ? null : salvo);
    } catch {
        usarUrlDaApi(null);
    }
}

/** Salva e já usa o endereço (null = volta ao padrão da build). */
export async function salvarServidor(url: string | null): Promise<void> {
    if (url === null) {
        await AsyncStorage.removeItem(CHAVE);
    } else {
        await AsyncStorage.setItem(CHAVE, url);
    }

    usarUrlDaApi(url);
}
