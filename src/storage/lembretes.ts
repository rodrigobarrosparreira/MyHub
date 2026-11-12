import AsyncStorage from "@react-native-async-storage/async-storage";
import { Lembrete } from "../types/lembrete";

// Cache local dos lembretes. Mesma ideia de src/storage/exercicios.ts: a
// fonte da verdade é o backend, e isto aqui é a última cópia conhecida.

const CHAVE = "lembretes";

export async function lerCache(): Promise<Lembrete[]> {
    const texto = await AsyncStorage.getItem(CHAVE);

    if (texto === null) {
        return [];
    }

    try {
        const dados = JSON.parse(texto);
        return Array.isArray(dados) ? dados : [];
    } catch {
        return [];
    }
}

export async function gravarCache(lembretes: Lembrete[]): Promise<void> {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(lembretes));
}
