// Teste de conexão com um endereço de servidor, antes de passar a usá-lo.
// Usa a rota pública /api/health, que não precisa de token nem devolve dados.

const TEMPO_LIMITE = 5000;

/** true se o servidor em `url` respondeu "ok". Nunca lança. */
export async function servidorResponde(url: string): Promise<boolean> {
    const controlador = new AbortController();
    const relogio = setTimeout(() => controlador.abort(), TEMPO_LIMITE);

    try {
        const resposta = await fetch(`${url}/api/health`, { signal: controlador.signal });

        if (!resposta.ok) {
            return false;
        }

        const corpo = (await resposta.json()) as { status?: unknown };

        return corpo.status === "ok";
    } catch {
        return false;
    } finally {
        clearTimeout(relogio);
    }
}
