/**
 * Resultado de uma validação ou regra de negócio.
 *
 * As regras deste diretório não mostram Alert nem mexem em estado: elas só
 * respondem "deu certo, aqui está o valor" ou "não deu, esta é a mensagem".
 * Quem decide como avisar o usuário é a tela. Isso é o que permite testar as
 * regras sem renderizar nada.
 */
export type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

export function sucesso<T>(valor: T): Resultado<T> {
    return { ok: true, valor };
}

export function falha<T = never>(mensagem: string): Resultado<T> {
    return { ok: false, mensagem };
}
