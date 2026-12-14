import Constants from "expo-constants";
import { AvaliacaoDaUrl, avaliarUrl } from "./seguranca";
import { Resultado, falha, sucesso } from "../dominio/resultado";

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

/** Endereço de fábrica: o do .env na build ou, sem ele, o do Metro. */
export const URL_PADRAO = resolverUrlDaApi(
    process.env.EXPO_PUBLIC_API_URL,
    hostDoMetro(Constants as unknown as ConfiguracaoDoExpo)
);

// Endereço em uso. Começa no padrão e pode ser trocado na tela Perfil
// (usarUrlDaApi), o que é essencial no APK: lá não existe Metro, e o IP do
// computador muda de uma rede Wi-Fi para outra. Trocar o endereço não exige
// gerar outro APK.
let urlAtual = URL_PADRAO;
let segurancaAtual = avaliarUrl(URL_PADRAO);

export function urlDaApi(): string {
    return urlAtual;
}

/** Checagem de segurança do endereço em uso (refeita a cada troca). */
export function segurancaDaApi(): AvaliacaoDaUrl {
    return segurancaAtual;
}

/** Passa a usar `url` (null = voltar ao padrão). */
export function usarUrlDaApi(url: string | null): void {
    urlAtual = url === null ? URL_PADRAO : url;
    segurancaAtual = avaliarUrl(urlAtual);
}

/**
 * Lê o endereço digitado pela pessoa. Aceita formas curtas, para facilitar na
 * hora: "192.168.0.10" vira "http://192.168.0.10:3333".
 */
export function normalizarEnderecoDoServidor(texto: string): Resultado<string> {
    let endereco = texto.trim().replace(/\/+$/, "");

    if (endereco === "") {
        return falha("Digite o endereço do servidor, por exemplo 192.168.0.10.");
    }

    if (!/^https?:\/\//i.test(endereco)) {
        endereco = `http://${endereco}`;
    }

    // Sem porta no HTTP: usa a do backend. (HTTPS fica com a padrão, 443.)
    if (/^http:\/\/[^/:]+$/i.test(endereco)) {
        endereco = `${endereco}:${PORTA_PADRAO}`;
    }

    const avaliacao = avaliarUrl(endereco);

    if (!avaliacao.permitida) {
        return falha(avaliacao.motivo ?? "Endereço recusado.");
    }

    return sucesso(endereco);
}