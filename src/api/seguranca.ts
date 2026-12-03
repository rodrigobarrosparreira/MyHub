// Regras de comunicação segura do aplicativo.
//
// Toda URL usada para falar com um servidor passa por `avaliarUrl` antes da
// requisição sair do aparelho:
//
//   - HTTPS é sempre aceito;
//   - HTTP só é aceito para endereços da rede local (localhost, 127.x, 10.x,
//     172.16-31.x, 192.168.x, *.local), que é o cenário de desenvolvimento com
//     o Expo Go e o backend rodando no computador;
//   - HTTP para qualquer outro endereço é RECUSADO: dados nunca trafegam em
//     texto puro pela internet.
//
// O parse é feito com expressão regular, e não com `new URL()`, porque a
// implementação de URL do React Native não oferece todos os campos em todas
// as versões.

export type AvaliacaoDaUrl = {
    url: string;
    protocolo: "http" | "https" | null;
    host: string | null;
    /** true quando a conexão é criptografada (HTTPS). */
    segura: boolean;
    /** true quando a requisição pode ser feita. */
    permitida: boolean;
    /** Explicação para o usuário quando `permitida` é false. */
    motivo: string | null;
};

const FORMATO_DE_URL = /^(https?):\/\/(\[[^\]]+\]|[^/:?#]+)(?::\d+)?(?:[/?#].*)?$/i;

function octetos(host: string): number[] | null {
    const partes = host.split(".");

    if (partes.length !== 4 || partes.some((parte) => !/^\d{1,3}$/.test(parte))) {
        return null;
    }

    const numeros = partes.map(Number);

    return numeros.every((numero) => numero <= 255) ? numeros : null;
}

/** true para endereços que só existem na rede local (desenvolvimento). */
export function hostEhLocal(host: string): boolean {
    const nome = host.toLowerCase().replace(/^\[|\]$/g, "");

    if (nome === "localhost" || nome === "::1" || nome.endsWith(".local")) {
        return true;
    }

    const ip = octetos(nome);

    if (ip === null) {
        return false;
    }

    const [a, b] = ip;

    return (
        a === 127 ||
        a === 10 ||
        (a === 192 && b === 168) ||
        (a === 172 && b >= 16 && b <= 31)
    );
}

export function avaliarUrl(url: string): AvaliacaoDaUrl {
    const encontrado = FORMATO_DE_URL.exec(url.trim());

    if (encontrado === null) {
        return {
            url,
            protocolo: null,
            host: null,
            segura: false,
            permitida: false,
            motivo: `Endereço de servidor inválido: "${url}". Use http(s)://host:porta.`,
        };
    }

    const protocolo = encontrado[1].toLowerCase() as "http" | "https";
    const host = encontrado[2];

    if (protocolo === "https") {
        return { url, protocolo, host, segura: true, permitida: true, motivo: null };
    }

    if (hostEhLocal(host)) {
        return { url, protocolo, host, segura: false, permitida: true, motivo: null };
    }

    return {
        url,
        protocolo,
        host,
        segura: false,
        permitida: false,
        motivo: `Conexão recusada: ${host} não é um endereço local e a URL não usa HTTPS.`,
    };
}

/** Lança erro se a URL não puder ser usada. Usado para serviços externos fixos. */
export function exigirHttps(url: string): string {
    const avaliacao = avaliarUrl(url);

    if (!avaliacao.segura) {
        throw new Error(`O serviço ${url} precisa ser acessado por HTTPS.`);
    }

    return url;
}
