import { Feriado } from "../types/feriado";
import { exigirHttps } from "./seguranca";

// Integração com a BrasilAPI — serviço externo, público e sem autenticação.
//
// Documentação: https://brasilapi.com.br/docs
// Endpoint usado: GET /api/feriados/v1/{ano}
//
// Este módulo é separado de src/api/http.ts de propósito: aquele cliente fala
// com o backend do próprio projeto, e este fala com um serviço de terceiros,
// que tem outro endereço, outro formato de erro e outro tempo de resposta.

// Endereço fixo de um serviço público: não é segredo, então pode ficar no
// código. `exigirHttps` garante que ninguém troque por HTTP sem perceber.
export const BRASIL_API_URL = exigirHttps("https://brasilapi.com.br/api");

// Faixa de anos aceita pela BrasilAPI neste endpoint.
const ANO_MINIMO = 1900;
const ANO_MAXIMO = 2199;

const TEMPO_LIMITE = 10000;

export class ErroDoServicoExterno extends Error {
    /** Código HTTP devolvido pela BrasilAPI, ou null quando nem chegou lá. */
    readonly status: number | null;

    /** true quando o celular não conseguiu alcançar o serviço. */
    readonly semConexao: boolean;

    constructor(mensagem: string, status: number | null, semConexao: boolean) {
        super(mensagem);
        this.name = "ErroDoServicoExterno";
        this.status = status;
        this.semConexao = semConexao;
    }
}

// A API é pública: qualquer resposta pode vir diferente do esperado, então o
// formato é conferido antes de virar dado do aplicativo.
function pareceFeriado(valor: unknown): valor is Feriado {
    if (typeof valor !== "object" || valor === null) {
        return false;
    }

    const item = valor as Record<string, unknown>;

    return typeof item.date === "string" && typeof item.name === "string";
}

/**
 * Consulta os feriados nacionais de um ano.
 *
 * `GET https://brasilapi.com.br/api/feriados/v1/2026`
 *
 * Sucesso (200): array de `{ date, name, type }`.
 * Erro (404): `{ "message": "...", "type": "...", "name": "NotFoundError" }`.
 */
export async function buscarFeriados(ano: number): Promise<Feriado[]> {
    // O ano vai para a URL: só passa se for um inteiro dentro da faixa.
    if (!Number.isInteger(ano) || ano < ANO_MINIMO || ano > ANO_MAXIMO) {
        throw new ErroDoServicoExterno(
            `Ano inválido. Escolha um ano entre ${ANO_MINIMO} e ${ANO_MAXIMO}.`,
            null,
            false
        );
    }

    const controlador = new AbortController();
    const relogio = setTimeout(() => controlador.abort(), TEMPO_LIMITE);

    let resposta: Response;

    try {
        resposta = await fetch(`${BRASIL_API_URL}/feriados/v1/${ano}`, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controlador.signal,
        });
    } catch {
        throw new ErroDoServicoExterno(
            "Não foi possível consultar a BrasilAPI. Verifique a conexão do aparelho com a internet.",
            null,
            true
        );
    } finally {
        clearTimeout(relogio);
    }

    const texto = await resposta.text();
    let corpo: unknown = null;

    try {
        corpo = JSON.parse(texto);
    } catch {
        corpo = null;
    }

    if (!resposta.ok) {
        const mensagem =
            typeof corpo === "object" &&
            corpo !== null &&
            typeof (corpo as { message?: unknown }).message === "string"
                ? (corpo as { message: string }).message
                : `A BrasilAPI respondeu com o erro ${resposta.status}.`;

        throw new ErroDoServicoExterno(mensagem, resposta.status, false);
    }

    if (!Array.isArray(corpo)) {
        throw new ErroDoServicoExterno(
            "A BrasilAPI devolveu uma resposta em formato inesperado.",
            resposta.status,
            false
        );
    }

    return corpo.filter(pareceFeriado);
}

/** Transforma o erro capturado em um texto que pode ir para a tela. */
export function descreverErroDoServico(erro: unknown): string {
    if (erro instanceof ErroDoServicoExterno) {
        return erro.message;
    }

    if (erro instanceof Error && erro.message !== "") {
        return erro.message;
    }

    return "Não foi possível consultar os feriados.";
}

export function servicoForaDeAlcance(erro: unknown): boolean {
    return erro instanceof ErroDoServicoExterno && erro.semConexao;
}
