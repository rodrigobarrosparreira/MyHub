import { segurancaDaApi, urlDaApi } from "./config";
import { cabecalhosDeAutenticacao, lerTokenDaApi } from "./credenciais";

// Cliente HTTP do aplicativo. Todas as chamadas ao backend passam por aqui,
// então o tratamento de tempo limite, de erro de rede, de erro devolvido pelo
// servidor, de autenticação e a checagem de conexão segura ficam escritos em
// um lugar só.

const TEMPO_LIMITE = 8000;

export class ErroDeApi extends Error {
    /** Código HTTP devolvido pelo servidor, ou null quando nem chegou lá. */
    readonly status: number | null;

    /** true quando o servidor não respondeu (rede caiu, servidor desligado). */
    readonly semConexao: boolean;

    constructor(mensagem: string, status: number | null, semConexao: boolean) {
        super(mensagem);
        this.name = "ErroDeApi";
        this.status = status;
        this.semConexao = semConexao;
    }
}

type Opcoes = {
    metodo?: "GET" | "POST" | "PUT" | "DELETE";
    corpo?: unknown;
    /** Milissegundos até desistir. Padrão: 8 s. */
    tempoLimite?: number;
};

export async function requisitar<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
    // Endereço HTTP fora da rede local: a requisição nem sai do aparelho.
    const seguranca = segurancaDaApi();
    const base = urlDaApi();

    if (!seguranca.permitida) {
        throw new ErroDeApi(seguranca.motivo ?? "Endereço do servidor recusado.", null, false);
    }

    const metodo = opcoes.metodo ?? "GET";
    const temCorpo = opcoes.corpo !== undefined;

    const cabecalhos: Record<string, string> = {
        Accept: "application/json",
        ...cabecalhosDeAutenticacao(lerTokenDaApi()),
    };

    if (temCorpo) {
        cabecalhos["Content-Type"] = "application/json";
    }

    const controlador = new AbortController();
    const relogio = setTimeout(() => controlador.abort(), opcoes.tempoLimite ?? TEMPO_LIMITE);

    let resposta: Response;

    try {
        resposta = await fetch(base + caminho, {
            method: metodo,
            headers: cabecalhos,
            body: temCorpo ? JSON.stringify(opcoes.corpo) : undefined,
            signal: controlador.signal,
        });
    } catch {
        throw new ErroDeApi(
            `Não foi possível falar com o servidor em ${base}. Verifique se ele está rodando (npm run server) e o endereço em Perfil > Servidor.`,
            null,
            true
        );
    } finally {
        clearTimeout(relogio);
    }

    if (resposta.status === 204) {
        return undefined as T;
    }

    const texto = await resposta.text();
    let corpo: unknown = null;

    if (texto !== "") {
        try {
            corpo = JSON.parse(texto);
        } catch {
            corpo = null;
        }
    }

    if (resposta.status === 401) {
        throw new ErroDeApi(
            "O servidor recusou o acesso. Confira se EXPO_PUBLIC_API_TOKEN (app) e API_TOKEN (servidor) são iguais.",
            401,
            false
        );
    }

    if (!resposta.ok) {
        const mensagem =
            typeof corpo === "object" && corpo !== null && typeof (corpo as { erro?: unknown }).erro === "string"
                ? (corpo as { erro: string }).erro
                : `O servidor respondeu com o erro ${resposta.status}.`;

        throw new ErroDeApi(mensagem, resposta.status, false);
    }

    return corpo as T;
}

/** Transforma qualquer erro capturado em um texto que pode ir para a tela. */
export function descreverErro(erro: unknown): string {
    if (erro instanceof ErroDeApi) {
        return erro.message;
    }

    if (erro instanceof Error && erro.message !== "") {
        return erro.message;
    }

    return "Algo deu errado. Tente novamente.";
}

/** true quando o erro foi falta de conexão com o backend. */
export function ficouSemConexao(erro: unknown): boolean {
    return erro instanceof ErroDeApi && erro.semConexao;
}
