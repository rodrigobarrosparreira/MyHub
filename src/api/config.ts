import Constants from "expo-constants";
import { avaliarUrl } from "./seguranca";

// Endereço do backend (server/).
//
// No celular, "localhost" seria o próprio aparelho, então não serve. Para não
// obrigar ninguém a editar código, o endereço é descoberto a partir do host do
// Metro (o mesmo IP que o Expo Go já usa para baixar o bundle), que é sempre o
// computador onde o servidor está rodando.
//
// Para apontar para outro lugar, defina EXPO_PUBLIC_API_URL no arquivo .env
// (veja .env.example). Em produção o endereço precisa ser HTTPS: HTTP só é
// aceito para a rede local (regras em ./seguranca.ts).

const PORTA_PADRAO = 3333;

type ConfiguracaoDoExpo = {
    expoConfig?: { hostUri?: string } | null;
    expoGoConfig?: { hostUri?: string; debuggerHost?: string } | null;
};

/** Extrai o IP do computador a partir da configuração do Metro. */
export function hostDoMetro(configuracao: ConfiguracaoDoExpo): string | null {
    const endereco =
        configuracao.expoConfig?.hostUri ??
        configuracao.expoGoConfig?.hostUri ??
        configuracao.expoGoConfig?.debuggerHost ??
        null;

    if (endereco === null) {
        return null;
    }

    const host = endereco.split(":")[0];

    return host === "" ? null : host;
}

/** URL configurada (sem barra no final) ou, na falta dela, a do Metro. */
export function resolverUrlDaApi(configurada: string | undefined, host: string | null): string {
    if (configurada !== undefined && configurada.trim() !== "") {
        return configurada.trim().replace(/\/+$/, "");
    }

    return `http://${host ?? "localhost"}:${PORTA_PADRAO}`;
}

export const API_URL = resolverUrlDaApi(
    process.env.EXPO_PUBLIC_API_URL,
    hostDoMetro(Constants as unknown as ConfiguracaoDoExpo)
);

/** Resultado da checagem de segurança do endereço, feita uma vez na abertura. */
export const SEGURANCA_DA_API = avaliarUrl(API_URL);
