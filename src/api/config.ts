import Constants from "expo-constants";

// Endereço do backend (server/).
//
// No celular, "localhost" seria o próprio aparelho, então não serve. Para não
// obrigar ninguém a editar código, o endereço é descoberto a partir do host do
// Metro (o mesmo IP que o Expo Go já usa para baixar o bundle), que é sempre o
// computador onde o servidor está rodando.
//
// Para apontar para outro lugar, basta definir a variável de ambiente
// EXPO_PUBLIC_API_URL antes de iniciar o Expo. Exemplo:
//
//     EXPO_PUBLIC_API_URL=http://192.168.0.10:3333 npx expo start

const PORTA_PADRAO = 3333;

function hostDoMetro(): string | null {
    const configuracao = Constants.expoConfig as { hostUri?: string } | null;
    const expoGo = Constants.expoGoConfig as
        | { hostUri?: string; debuggerHost?: string }
        | null;

    const endereco =
        configuracao?.hostUri ?? expoGo?.hostUri ?? expoGo?.debuggerHost ?? null;

    if (endereco === null) {
        return null;
    }

    const host = endereco.split(":")[0];

    return host === "" ? null : host;
}

function descobrirUrl(): string {
    const configurada = process.env.EXPO_PUBLIC_API_URL;

    if (configurada !== undefined && configurada.trim() !== "") {
        return configurada.trim().replace(/\/+$/, "");
    }

    return `http://${hostDoMetro() ?? "localhost"}:${PORTA_PADRAO}`;
}

export const API_URL = descobrirUrl();
