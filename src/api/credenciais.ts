// Credencial de acesso ao backend.
//
// O backend pode exigir um token de acesso (variável API_TOKEN do servidor).
// No aplicativo, o valor correspondente vem da variável de ambiente
// EXPO_PUBLIC_API_TOKEN, definida no arquivo .env (que NÃO vai para o Git; o
// repositório só tem o .env.example, sem valor nenhum).
//
// Regras seguidas aqui:
//   - o token nunca é escrito no código-fonte;
//   - o token só sai do aparelho no cabeçalho `Authorization`, nunca na URL
//     (URLs aparecem em logs de servidor e de proxy);
//   - o token nunca é mostrado na tela nem impresso no console.
//
// Limitação conhecida (documentada em docs/etapa-08.md): variáveis
// EXPO_PUBLIC_* são embutidas no bundle do app. Esse token protege o backend
// de acessos casuais na rede, mas não é um segredo de usuário. Um login por
// usuário, com o token guardado no expo-secure-store, seria o passo seguinte se
// o app passar a ter contas.

/** Lê o token configurado; texto vazio ou ausente vira null. */
export function lerTokenDaApi(valor: string | undefined = process.env.EXPO_PUBLIC_API_TOKEN): string | null {
    if (valor === undefined) {
        return null;
    }

    const limpo = valor.trim();

    return limpo === "" ? null : limpo;
}

/** Cabeçalhos HTTP de autenticação para o token informado (vazio se não houver). */
export function cabecalhosDeAutenticacao(token: string | null): Record<string, string> {
    return token === null ? {} : { Authorization: `Bearer ${token}` };
}
