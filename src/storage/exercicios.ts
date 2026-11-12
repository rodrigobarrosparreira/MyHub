import AsyncStorage from "@react-native-async-storage/async-storage";
import { Exercicio } from "../types/gym";

// Cache local dos exercícios.
//
// A partir da Etapa 5 o dono dos dados é o backend. O AsyncStorage passou a ser
// uma cópia do que veio da última resposta bem-sucedida, usada só para a tela
// continuar mostrando alguma coisa quando o servidor não responde.

const CHAVE = "exercicios";

export async function lerCache(): Promise<Exercicio[]> {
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

export async function gravarCache(exercicios: Exercicio[]): Promise<void> {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(exercicios));
}
