// Cliente da API do Pluggy (https://api.pluggy.ai), usado pela sincronização
// com o Open Finance.
//
// Só usa o que funciona no plano pessoal gratuito (Meu Pluggy):
//   POST /auth                    -> apiKey (vale por 2 horas), enviada em X-API-KEY
//   GET  /items/{id}              -> situação da conexão com o banco
//   GET  /accounts?itemId=        -> contas do banco (corrente, cartão...)
//   GET  /v2/transactions?accountId=&dateFrom=&dateTo=
//        Paginação por cursor: a resposta traz `next`, uma query string pronta
//        ("?accountId=...&after=..."); dateFrom e dateTo precisam ser repetidos.
//        O v1 (/transactions) responde 410 e parâmetros como pageSize dão 400.
//
// O `fetch` é recebido por parâmetro para os testes trocarem por um falso.
// O Client Secret nunca entra em mensagem de erro nem em log.

export const ENDERECO_DO_PLUGGY = "https://api.pluggy.ai";

/** A apiKey vale 2 horas; renovamos antes, com folga. */
const VALIDADE_DA_CHAVE_MS = 100 * 60 * 1000;
const TEMPO_LIMITE_MS = 30 * 1000;
const MAXIMO_DE_PAGINAS = 100;

export class ErroDoPluggy extends Error {
    /**
     * @param {string} mensagem  texto para o usuário, sem dados sensíveis
     * @param {{ status?: number, codigo?: string | null }} detalhes
     */
    constructor(mensagem, { status = 0, codigo = null } = {}) {
        super(mensagem);
        this.name = "ErroDoPluggy";
        this.status = status;
        this.codigo = codigo;
    }
}

async function lerJson(resposta) {
    const texto = await resposta.text();

    try {
        return texto === "" ? null : JSON.parse(texto);
    } catch {
        return null;
    }
}

function explicar(status, corpo, caminho) {
    const codigo = typeof corpo?.code === "string" ? corpo.code : null;

    if (status === 401 || status === 403) {
        return new ErroDoPluggy("O Pluggy recusou o acesso. Confira PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET.", {
            status,
            codigo,
        });
    }

    if (status === 404) {
        return new ErroDoPluggy(
            "O Pluggy não encontrou a conexão. Confira os IDs em PLUGGY_ITEM_IDS (copiados do Dashboard).",
            { status, codigo }
        );
    }

    if (status === 429) {
        return new ErroDoPluggy("Muitas consultas ao Pluggy em pouco tempo. Tente de novo mais tarde.", {
            status,
            codigo,
        });
    }

    // Só o caminho (sem query string) entra na mensagem.
    const onde = caminho.split("?")[0];

    return new ErroDoPluggy(`O Pluggy respondeu ${status} em ${onde}.`, { status, codigo });
}

/**
 * @param {{ clientId: string, clientSecret: string, fetch?: typeof fetch, endereco?: string, agora?: () => number }} opcoes
 */
export function criarClientePluggy({
    clientId,
    clientSecret,
    fetch: buscar = globalThis.fetch,
    endereco = ENDERECO_DO_PLUGGY,
    agora = () => Date.now(),
}) {
    let chave = null;
    let chaveValeAte = 0;

    async function chamar(caminho, opcoes = {}) {
        try {
            return await buscar(endereco + caminho, { ...opcoes, signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
        } catch {
            throw new ErroDoPluggy("Não foi possível falar com o Pluggy (sem internet ou serviço fora do ar).");
        }
    }

    async function autenticar() {
        const resposta = await chamar("/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ clientId, clientSecret }),
        });
        const corpo = await lerJson(resposta);

        if (!resposta.ok || typeof corpo?.apiKey !== "string") {
            throw explicar(resposta.ok ? 401 : resposta.status, corpo, "/auth");
        }

        chave = corpo.apiKey;
        chaveValeAte = agora() + VALIDADE_DA_CHAVE_MS;
    }

    async function obter(caminho, tentarDeNovo = true) {
        if (chave === null || agora() >= chaveValeAte) {
            await autenticar();
        }

        const resposta = await chamar(caminho, { headers: { "X-API-KEY": chave } });

        // Chave vencida antes da hora: pede outra uma vez.
        if (resposta.status === 401 && tentarDeNovo) {
            chave = null;

            return obter(caminho, false);
        }

        const corpo = await lerJson(resposta);

        if (!resposta.ok) {
            throw explicar(resposta.status, corpo, caminho);
        }

        return corpo ?? {};
    }

    return {
        /** Dados da conexão com o banco: status, lastUpdatedAt... */
        item(itemId) {
            return obter(`/items/${encodeURIComponent(itemId)}`);
        },

        async contas(itemId) {
            const corpo = await obter(`/accounts?itemId=${encodeURIComponent(itemId)}`);

            return Array.isArray(corpo.results) ? corpo.results : [];
        },

        /**
         * Todas as transações da conta entre as datas ("AAAA-MM-DD"), seguindo
         * a paginação até o fim.
         */
        async transacoes(contaId, { de, ate }) {
            const periodo = `&dateFrom=${encodeURIComponent(de)}&dateTo=${encodeURIComponent(ate)}`;
            const todas = [];
            let proxima = null;
            let paginas = 0;

            do {
                const caminho =
                    proxima === null
                        ? `/v2/transactions?accountId=${encodeURIComponent(contaId)}${periodo}`
                        : `/v2/transactions${proxima}${periodo}`;
                const pagina = await obter(caminho);

                if (Array.isArray(pagina.results)) {
                    todas.push(...pagina.results);
                }

                // `next` deve ser só uma query string; qualquer outra coisa encerra.
                proxima = typeof pagina.next === "string" && /^\?[^\s#]*$/.test(pagina.next) ? pagina.next : null;
                paginas += 1;
            } while (proxima !== null && paginas < MAXIMO_DE_PAGINAS);

            return todas;
        },
    };
}
