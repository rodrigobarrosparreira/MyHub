/**
 * Feriado nacional, no formato devolvido pela BrasilAPI.
 *
 * Os nomes dos campos são os da API (em inglês) de propósito: assim fica
 * evidente, lendo o código, o que veio de fora e o que é do aplicativo.
 *
 * Exemplo de item da resposta:
 *
 * ```json
 * { "date": "2026-12-25", "name": "Natal", "type": "national" }
 * ```
 */
export type Feriado = {
    /** Data no formato AAAA-MM-DD. */
    date: string;
    /** Nome do feriado. */
    name: string;
    /** Abrangência. Hoje a API só devolve "national" neste endpoint. */
    type: string;
};
