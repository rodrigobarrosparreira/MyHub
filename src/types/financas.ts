/** De onde veio a transação: fatura do cartão de crédito ou extrato da conta. */
export type Origem = "cartao" | "conta";

/**
 * Como a transação entra nas contas do mês.
 *
 * - "gasto": saída de dinheiro (um estorno é um gasto com valor positivo, que abate o total).
 * - "entrada": dinheiro que chegou (salário, Pix recebido).
 * - "interno": movimento entre contas da própria pessoa (pagar a fatura, guardar
 *   dinheiro em caixinha). Não é gasto nem entrada: contar o pagamento da fatura
 *   como gasto somaria duas vezes as compras que já vieram da fatura.
 */
export type TipoDeTransacao = "gasto" | "entrada" | "interno";

/** Transação lida do CSV, ainda não salva no servidor. */
export type TransacaoImportada = {
    origem: Origem;
    /** Chave usada para não importar a mesma transação duas vezes. */
    identificador: string;
    /** Data no formato "AAAA-MM-DD". */
    data: string;
    /** Nome limpo do estabelecimento ou da pessoa (sem CPF, agência ou conta). */
    descricao: string;
    /** "Cartão", "Débito", "Pix", "Boleto" etc. */
    forma: string;
    /** Negativo = saiu dinheiro; positivo = entrou. */
    valor: number;
    tipo: TipoDeTransacao;
    categoria: string;
};

/** Transação salva no servidor. */
export type Transacao = TransacaoImportada & { id: string };

export type Renda = {
    /** Quanto a pessoa ganha por mês, em reais. 0 = não informado. */
    valorMensal: number;
    /** Dia do mês em que o dinheiro cai (1 a 31), ou null. */
    diaDoPagamento: number | null;
};

export type ResultadoDaImportacao = {
    importadas: number;
    repetidas: number;
};

export type Categoria = {
    nome: string;
    /** true = usada pelo app (Outros, Receitas...) e não pode ser excluída. */
    fixa: boolean;
};

/** Totais de um mês, como o servidor devolve em /api/financas/historico. */
export type MesDoHistorico = {
    /** "AAAA-MM". */
    mes: string;
    /** false = nenhuma transação importada nesse mês (não é o mesmo que "não gastou"). */
    temDados: boolean;
    gastos: number;
    entradas: number;
    categorias: { categoria: string; total: number }[];
};

/** Conta fixa (despesa esperada) que vence todo mês no mesmo dia. */
export type ContaFixa = {
    id: string;
    nome: string;
    valor: number;
    /** Dia do vencimento (1 a 31). Em meses mais curtos, cai no último dia. */
    dia: number;
    categoria: string;
};
