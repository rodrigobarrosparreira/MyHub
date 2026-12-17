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
export type Transacao = TransacaoImportada & {
    id: string;
    /** "O que foi?": nome escrito pela pessoa. Servidor antigo não manda (undefined). */
    apelido?: string | null;
};

export type Renda = {
    /** Quanto a pessoa ganha por mês, em reais. 0 = não informado. */
    valorMensal: number;
    /** Dia do mês em que o dinheiro cai (1 a 31), ou null. */
    diaDoPagamento: number | null;
};

export type ResultadoDaImportacao = {
    importadas: number;
    repetidas: number;
    /**
     * Transações do arquivo que caem no período que já vem do banco pelo Open
     * Finance: não são gravadas, para o mesmo gasto não contar duas vezes.
     */
    daSincronizacao: number;
};

/**
 * Situação de um banco conectado pelo Open Finance.
 *
 * - "ok": sincronizou.
 * - "atualizando": o Pluggy está buscando os dados novos no banco agora.
 * - "reconectar": a autorização venceu; é preciso refazer no Meu Pluggy.
 * - "erro": a última tentativa falhou (veja `erro`).
 * - "pendente": ainda não sincronizou nenhuma vez.
 */
export type SituacaoDoBanco = "ok" | "atualizando" | "reconectar" | "erro" | "pendente";

/** O que GET /api/financas/sincronizacao devolve. */
export type Sincronizacao = {
    /** false = o servidor não tem as credenciais do Pluggy (só importação por CSV). */
    configurada: boolean;
    emAndamento: boolean;
    /** Data e hora ISO. */
    ultimaTentativa: string | null;
    ultimoSucesso: string | null;
    /** Transações novas na última rodada. */
    importadas: number;
    erro: string | null;
    /** A partir de quando cada origem vem do banco ("AAAA-MM-DD"); null antes da primeira vez. */
    inicio: { cartao: string; conta: string } | null;
    bancos: {
        nome: string;
        situacao: SituacaoDoBanco;
        /** Quando o Pluggy buscou os dados no banco pela última vez (ISO). */
        atualizadoNoBanco: string | null;
        erro: string | null;
    }[];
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
