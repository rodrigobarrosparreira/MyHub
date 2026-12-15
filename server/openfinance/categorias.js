// Categorização das transações que chegam pelo Open Finance.
//
// As palavras e a regra de `categorizar` são as mesmas de src/dominio/financas.ts,
// usadas na importação do CSV: assim a mesma compra cai na mesma categoria,
// venha do arquivo ou do banco. Um teste (server/__tests__/openfinance.test.js)
// compara as duas listas e falha se uma for alterada sem a outra.
//
// Quando o nome não diz nada, entra a categoria que o próprio Pluggy dá à
// transação ("Groceries", "Gas stations"...). Os nomes do Pluggy não são
// conferidos um a um: procuramos palavras, em inglês e em português, para
// continuar funcionando se a lista deles mudar.

/** Minúsculas, sem acentos e sem espaços sobrando. Igual a `normalizar` do app. */
export function normalizar(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

/** Mesma lista de PALAVRAS_DAS_CATEGORIAS em src/dominio/financas.ts, na mesma ordem. */
export const PALAVRAS_DAS_CATEGORIAS = [
    ["iof", "Taxas"],
    ["juros", "Taxas"],
    ["multa", "Taxas"],
    ["tarifa", "Taxas"],
    ["anuidade", "Taxas"],

    ["mercado livre", "Compras"],
    ["mercadolivre", "Compras"],
    ["amazon prime", "Assinaturas"],
    ["prime video", "Assinaturas"],

    ["netflix", "Assinaturas"],
    ["spotify", "Assinaturas"],
    ["hbo", "Assinaturas"],
    ["disney", "Assinaturas"],
    ["globoplay", "Assinaturas"],
    ["youtube", "Assinaturas"],
    ["deezer", "Assinaturas"],
    ["paramount", "Assinaturas"],
    ["crunchyroll", "Assinaturas"],
    ["apple.com", "Assinaturas"],

    ["ifood", "Alimentação"],
    ["rappi", "Alimentação"],
    ["restaurante", "Alimentação"],
    ["lanchonete", "Alimentação"],
    ["padaria", "Alimentação"],
    ["supermercado", "Alimentação"],
    ["mercado", "Alimentação"],
    ["emporio", "Alimentação"],
    ["acougue", "Alimentação"],
    ["hortifruti", "Alimentação"],
    ["pizza", "Alimentação"],
    ["burger", "Alimentação"],
    ["mcdonald", "Alimentação"],
    ["atacadao", "Alimentação"],
    ["assai", "Alimentação"],
    ["carrefour", "Alimentação"],

    ["uber", "Transporte"],
    ["99app", "Transporte"],
    ["99 pop", "Transporte"],
    ["posto", "Transporte"],
    ["combustivel", "Transporte"],
    ["estacionamento", "Transporte"],
    ["pedagio", "Transporte"],
    ["sem parar", "Transporte"],
    ["redemob", "Transporte"],
    ["metro", "Transporte"],

    ["farmacia", "Saúde"],
    ["drogaria", "Saúde"],
    ["droga raia", "Saúde"],
    ["hospital", "Saúde"],
    ["clinica", "Saúde"],
    ["laboratorio", "Saúde"],
    ["academia", "Saúde"],
    ["smartfit", "Saúde"],

    ["aluguel", "Moradia"],
    ["condominio", "Moradia"],
    ["energia", "Moradia"],
    ["equatorial", "Moradia"],
    ["enel", "Moradia"],
    ["saneago", "Moradia"],
    ["sabesp", "Moradia"],
    ["internet", "Moradia"],

    ["faculdade", "Educação"],
    ["escola", "Educação"],
    ["curso", "Educação"],
    ["udemy", "Educação"],
    ["alura", "Educação"],
    ["livraria", "Educação"],

    ["amazon", "Compras"],
    ["shopee", "Compras"],
    ["magalu", "Compras"],
    ["americanas", "Compras"],
    ["shein", "Compras"],
    ["aliexpress", "Compras"],

    ["cinema", "Lazer"],
    ["ingresso", "Lazer"],
    ["steam", "Lazer"],
    ["playstation", "Lazer"],
];

/**
 * Palavras procuradas na categoria do Pluggy. A ordem importa: "taxi" vem
 * antes de "tax" (senão uma corrida de táxi viraria tarifa).
 */
const PALAVRAS_DO_PLUGGY = [
    ["taxi", "Transporte"],
    ["ride", "Transporte"],
    ["gas station", "Transporte"],
    ["fuel", "Transporte"],
    ["combustivel", "Transporte"],
    ["parking", "Transporte"],
    ["estacionamento", "Transporte"],
    ["toll", "Transporte"],
    ["pedagio", "Transporte"],
    ["transport", "Transporte"],
    ["mobility", "Transporte"],

    ["tax", "Taxas"],
    ["fee", "Taxas"],
    ["tarifa", "Taxas"],
    ["imposto", "Taxas"],
    ["interest", "Taxas"],
    ["juros", "Taxas"],
    ["iof", "Taxas"],

    ["streaming", "Assinaturas"],
    ["digital service", "Assinaturas"],
    ["subscription", "Assinaturas"],
    ["assinatura", "Assinaturas"],

    ["grocer", "Alimentação"],
    ["supermarket", "Alimentação"],
    ["supermercado", "Alimentação"],
    ["food", "Alimentação"],
    ["restaurant", "Alimentação"],
    ["eating", "Alimentação"],
    ["aliment", "Alimentação"],

    ["pharma", "Saúde"],
    ["farmacia", "Saúde"],
    ["health", "Saúde"],
    ["saude", "Saúde"],
    ["hospital", "Saúde"],
    ["dentist", "Saúde"],
    ["gym", "Saúde"],
    ["fitness", "Saúde"],

    ["housing", "Moradia"],
    ["moradia", "Moradia"],
    ["rent", "Moradia"],
    ["aluguel", "Moradia"],
    ["electricity", "Moradia"],
    ["energia", "Moradia"],
    ["water", "Moradia"],
    ["utilities", "Moradia"],
    ["internet", "Moradia"],
    ["telecom", "Moradia"],

    ["education", "Educação"],
    ["educacao", "Educação"],
    ["school", "Educação"],
    ["universit", "Educação"],
    ["book", "Educação"],

    ["shopping", "Compras"],
    ["compras", "Compras"],
    ["clothing", "Compras"],
    ["electronic", "Compras"],

    ["leisure", "Lazer"],
    ["lazer", "Lazer"],
    ["entertainment", "Lazer"],
    ["entretenimento", "Lazer"],
    ["travel", "Lazer"],
    ["viage", "Lazer"],
    ["gaming", "Lazer"],
    ["games", "Lazer"],

    ["transfer", "Transferências"],
    ["pix", "Transferências"],
];

/**
 * Categorias do Pluggy que indicam dinheiro mudando de lugar entre contas da
 * própria pessoa: não é gasto nem entrada (ver "interno" em src/types/financas.ts).
 */
const MOVIMENTOS_INTERNOS_DO_PLUGGY = [
    "credit card payment",
    "pagamento de cartao",
    "pagamento de fatura",
    "same person transfer",
    "mesma titularidade",
    "investment",
    "investimento",
];

/** true quando a categoria do Pluggy indica pagamento de fatura, transferência para si mesmo ou aplicação. */
export function categoriaDoPluggyEhInterna(categoriaDoPluggy) {
    const texto = normalizar(categoriaDoPluggy);

    return texto !== "" && MOVIMENTOS_INTERNOS_DO_PLUGGY.some((palavra) => texto.includes(palavra));
}

/** true quando a categoria do Pluggy é pagamento de fatura de cartão. */
export function categoriaDoPluggyEhPagamentoDeFatura(categoriaDoPluggy) {
    const texto = normalizar(categoriaDoPluggy);

    return ["credit card payment", "pagamento de cartao", "pagamento de fatura"].some((palavra) =>
        texto.includes(palavra)
    );
}

function categoriaPeloPluggy(categoriaDoPluggy) {
    const texto = normalizar(categoriaDoPluggy);

    if (texto === "") {
        return null;
    }

    return PALAVRAS_DO_PLUGGY.find(([palavra]) => texto.includes(palavra))?.[1] ?? null;
}

/**
 * Categoria sugerida para uma transação do Open Finance.
 *
 * Ordem: palavras do nome (iguais às do CSV), categoria do Pluggy e, por fim,
 * a mesma regra do app (entrada = Receitas, Pix = Transferências, resto = Outros).
 * A categoria que o usuário já escolheu para o estabelecimento ainda vale mais:
 * ela é aplicada na gravação (importarTransacoes).
 */
export function categorizar(descricao, tipo, forma, categoriaDoPluggy = null) {
    if (tipo === "interno") {
        return "Movimentação interna";
    }

    const texto = normalizar(descricao);
    const pelaDescricao = PALAVRAS_DAS_CATEGORIAS.find(([palavra]) => texto.includes(palavra));

    if (pelaDescricao !== undefined) {
        return pelaDescricao[1];
    }

    if (tipo === "entrada") {
        return "Receitas";
    }

    const peloPluggy = categoriaPeloPluggy(categoriaDoPluggy);

    if (peloPluggy !== null) {
        return peloPluggy;
    }

    if (forma === "Pix" || forma === "Transferência") {
        return "Transferências";
    }

    return "Outros";
}
