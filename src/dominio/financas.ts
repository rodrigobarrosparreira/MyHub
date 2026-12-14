import { Origem, Renda, TipoDeTransacao, Transacao, TransacaoImportada } from "../types/financas";
import { Resultado, falha, sucesso } from "./resultado";

// Regras do módulo de Finanças: leitura dos CSVs do Nubank, categorização
// automática e resumo do mês. Nada aqui acessa rede, arquivo ou tela.
//
// Formatos aceitos (exportados pelo app do Nubank):
//
//   Fatura do cartão          Extrato da conta
//   date,title,amount         Data,Valor,Identificador,Descrição
//   2026-11-03,iFood,45.90    01/11/2026,-4.50,<uuid>,Compra no débito - LOJA
//
// Na fatura, valor positivo é compra e negativo é pagamento ou estorno. No
// extrato, negativo é saída e positivo é entrada. Aqui tudo é convertido para a
// convenção do extrato: negativo = saiu dinheiro.

/**
 * Categorias com que o app começa (o servidor cria as mesmas). A lista em uso
 * vem do servidor, porque o usuário pode criar e excluir categorias.
 */
export const CATEGORIAS = [
    "Alimentação",
    "Transporte",
    "Moradia",
    "Saúde",
    "Educação",
    "Assinaturas",
    "Compras",
    "Lazer",
    "Taxas",
    "Transferências",
    "Receitas",
    "Movimentação interna",
    "Outros",
] as const;

export const TAMANHO_MAXIMO_DO_NOME_DA_CATEGORIA = 30;

/**
 * Confere o nome de uma categoria nova antes de mandar ao servidor.
 * "saude" é recusado se já existe "Saúde": acento e maiúscula não contam.
 */
export function validarNomeDaCategoria(nome: string, existentes: string[]): Resultado<string> {
    const limpo = nome.trim().replace(/\s+/g, " ");

    if (limpo === "") {
        return falha("Escreva o nome da categoria.");
    }

    if (limpo.length > TAMANHO_MAXIMO_DO_NOME_DA_CATEGORIA) {
        return falha(`O nome pode ter no máximo ${TAMANHO_MAXIMO_DO_NOME_DA_CATEGORIA} caracteres.`);
    }

    const igual = existentes.find((existente) => normalizar(existente) === normalizar(limpo));

    if (igual !== undefined) {
        return falha(`Já existe a categoria "${igual}".`);
    }

    return sucesso(limpo);
}

export const TAMANHO_MAXIMO_DO_ARQUIVO = 2 * 1024 * 1024; // 2 MB
const LINHAS_MAXIMAS = 5000;

// ---------------------------------------------------------------- CSV

/**
 * Separa o texto de um CSV em linhas e colunas.
 *
 * Aceita campos entre aspas (com vírgula ou aspas duplicadas dentro), quebra de
 * linha Windows (\r\n) e o BOM que alguns programas colocam no começo do arquivo.
 * Linhas em branco são descartadas.
 */
export function lerCsv(texto: string, separador = ","): string[][] {
    const linhas: string[][] = [];
    let linha: string[] = [];
    let campo = "";
    let entreAspas = false;

    const conteudo = texto.replace(/^﻿/, "");

    for (let i = 0; i < conteudo.length; i++) {
        const caractere = conteudo[i];

        if (entreAspas) {
            if (caractere === '"' && conteudo[i + 1] === '"') {
                campo += '"';
                i++;
            } else if (caractere === '"') {
                entreAspas = false;
            } else {
                campo += caractere;
            }
            continue;
        }

        if (caractere === '"') {
            entreAspas = true;
        } else if (caractere === separador) {
            linha.push(campo);
            campo = "";
        } else if (caractere === "\n" || caractere === "\r") {
            if (caractere === "\r" && conteudo[i + 1] === "\n") {
                i++;
            }
            linha.push(campo);
            linhas.push(linha);
            linha = [];
            campo = "";
        } else {
            campo += caractere;
        }
    }

    linha.push(campo);
    linhas.push(linha);

    return linhas.filter((colunas) => colunas.some((coluna) => coluna.trim() !== ""));
}

/** Minúsculas, sem acentos e sem espaços sobrando. */
export function normalizar(texto: string): string {
    return texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Converte o valor de uma célula em número.
 *
 * "-4.50", "45,90", "- 1.234,56", "R$ 1,234.56" e "1234" são todos aceitos.
 * Devolve NaN quando o texto não é um valor.
 */
export function lerValor(texto: string): number {
    let limpo = texto.replace(/R\$/gi, "").replace(/\s/g, "");

    if (limpo === "") {
        return Number.NaN;
    }

    const ultimaVirgula = limpo.lastIndexOf(",");
    const ultimoPonto = limpo.lastIndexOf(".");

    if (ultimaVirgula > ultimoPonto) {
        // Formato brasileiro: ponto separa milhar e vírgula separa os centavos.
        limpo = limpo.replace(/\./g, "").replace(",", ".");
    } else {
        limpo = limpo.replace(/,/g, "");
    }

    if (!/^[-+]?\d+(\.\d+)?$/.test(limpo)) {
        return Number.NaN;
    }

    return Number(limpo);
}

/** "01/11/2026" ou "2026-11-01" -> "2026-11-01". Devolve null se a data não existir. */
export function lerData(texto: string): string | null {
    const limpo = texto.trim();
    let ano: number;
    let mes: number;
    let dia: number;

    const brasileira = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpo);
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpo);

    if (brasileira !== null) {
        dia = Number(brasileira[1]);
        mes = Number(brasileira[2]);
        ano = Number(brasileira[3]);
    } else if (iso !== null) {
        ano = Number(iso[1]);
        mes = Number(iso[2]);
        dia = Number(iso[3]);
    } else {
        return null;
    }

    const data = new Date(Date.UTC(ano, mes - 1, dia));

    if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) {
        return null;
    }

    return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- formato

export type FormatoDoArquivo = "fatura" | "extrato";

const CABECALHO_DA_FATURA = ["date", "title", "amount"];
const CABECALHO_DO_EXTRATO = ["data", "valor", "identificador", "descricao"];

/** Descobre pelo cabeçalho se o arquivo é a fatura do cartão ou o extrato da conta. */
export function detectarFormato(cabecalho: string[]): FormatoDoArquivo | null {
    const colunas = cabecalho.map(normalizar);
    const comeca = (esperado: string[]) => esperado.every((nome, i) => colunas[i] === nome);

    if (comeca(CABECALHO_DA_FATURA)) {
        return "fatura";
    }

    if (comeca(CABECALHO_DO_EXTRATO)) {
        return "extrato";
    }

    return null;
}

// ---------------------------------------------------------------- descrições

type DescricaoDoExtrato = { forma: string; descricao: string; tipo: TipoDeTransacao | null };

/**
 * Entende a coluna "Descrição" do extrato.
 *
 * Exemplo: "Transferência enviada pelo Pix - FULANO - •••.123.456-•• - BANCO
 * (0001) Agência: 1 Conta: 2-3" vira { forma: "Pix", descricao: "FULANO" }.
 * CPF, CNPJ, banco, agência e conta de terceiros são descartados de propósito:
 * o app não precisa deles e não deve guardá-los.
 *
 * `tipo` null significa "decide pelo sinal do valor".
 */
export function interpretarDescricaoDoExtrato(texto: string): DescricaoDoExtrato {
    const partes = texto.split(" - ").map((parte) => parte.trim());
    const operacao = normalizar(partes[0]);
    const resto = partes.slice(1);
    const primeiroNome = resto[0] ?? partes[0];

    if (operacao.startsWith("pagamento de fatura")) {
        return { forma: "Fatura", descricao: "Pagamento da fatura", tipo: "interno" };
    }

    if (
        operacao.startsWith("aplicacao rdb") ||
        operacao.startsWith("resgate rdb") ||
        operacao.startsWith("dinheiro guardado") ||
        operacao.startsWith("dinheiro resgatado")
    ) {
        return { forma: "Caixinha", descricao: partes[0], tipo: "interno" };
    }

    if (operacao.startsWith("compra no debito")) {
        return { forma: "Débito", descricao: resto.join(" - ") || partes[0], tipo: null };
    }

    if (operacao.includes("pix")) {
        return { forma: "Pix", descricao: primeiroNome, tipo: null };
    }

    if (operacao.startsWith("transferencia")) {
        return { forma: "Transferência", descricao: primeiroNome, tipo: null };
    }

    if (operacao.startsWith("pagamento de boleto")) {
        return { forma: "Boleto", descricao: resto.join(" - ") || partes[0], tipo: null };
    }

    if (operacao.startsWith("estorno") || operacao.startsWith("reembolso")) {
        return { forma: "Estorno", descricao: resto.join(" - ") || partes[0], tipo: "gasto" };
    }

    return { forma: "Conta", descricao: texto.trim(), tipo: null };
}

// ---------------------------------------------------------------- categorias

/**
 * Palavras que indicam a categoria, conferidas em ordem: as mais específicas
 * vêm antes ("mercado livre" antes de "mercado", "amazon prime" antes de "amazon").
 */
const PALAVRAS_DAS_CATEGORIAS: [string, string][] = [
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
 * Chave usada para lembrar a categoria que o usuário escolheu.
 *
 * Tira a parcela ("Loja - Parcela 2/5" -> "loja") para que a escolha feita em
 * uma parcela valha para as próximas. O servidor usa a mesma regra
 * (server/repositorios/financas.js).
 */
export function chaveDaDescricao(descricao: string): string {
    return normalizar(descricao.replace(/\s*-\s*parcela\s+\d+\/\d+\s*$/i, ""));
}

/** Categoria sugerida a partir do nome. Quem não casa com nada fica em "Outros". */
export function categorizar(descricao: string, tipo: TipoDeTransacao, forma: string): string {
    if (tipo === "interno") {
        return "Movimentação interna";
    }

    const texto = normalizar(descricao);
    const encontrada = PALAVRAS_DAS_CATEGORIAS.find(([palavra]) => texto.includes(palavra));

    if (encontrada !== undefined) {
        return encontrada[1];
    }

    if (tipo === "entrada") {
        return "Receitas";
    }

    if (forma === "Pix" || forma === "Transferência") {
        return "Transferências";
    }

    return "Outros";
}

// ---------------------------------------------------------------- importação

export type ArquivoImportado = {
    formato: FormatoDoArquivo;
    transacoes: TransacaoImportada[];
    /** Linhas que não puderam ser lidas (data ou valor inválido). */
    ignoradas: number;
};

function montar(
    origem: Origem,
    identificador: string,
    data: string,
    descricao: string,
    forma: string,
    valor: number,
    tipo: TipoDeTransacao
): TransacaoImportada {
    return {
        origem,
        identificador,
        data,
        descricao,
        forma,
        valor,
        tipo,
        categoria: categorizar(descricao, tipo, forma),
    };
}

function lerLinhaDaFatura(colunas: string[], repeticoes: Map<string, number>): TransacaoImportada | null {
    const data = lerData(colunas[0] ?? "");
    const titulo = (colunas[1] ?? "").trim();
    const quantia = lerValor(colunas[2] ?? "");

    if (data === null || titulo === "" || Number.isNaN(quantia)) {
        return null;
    }

    // A fatura não traz identificador. Duas compras iguais no mesmo dia são
    // possíveis (dois cafés), então a ocorrência entra na chave: reimportar o
    // mesmo arquivo gera as mesmas chaves, e o servidor ignora as repetidas.
    const base = `${data}|${normalizar(titulo)}|${quantia.toFixed(2)}`;
    const ocorrencia = (repeticoes.get(base) ?? 0) + 1;
    repeticoes.set(base, ocorrencia);

    const pagamento = normalizar(titulo).startsWith("pagamento recebido");

    return montar(
        "cartao",
        `${base}|${ocorrencia}`,
        data,
        pagamento ? "Pagamento da fatura" : titulo,
        pagamento ? "Fatura" : "Cartão",
        // Na fatura a compra vem positiva; aqui saída é negativa. Um estorno
        // (negativo na fatura) vira positivo e abate os gastos.
        -quantia,
        pagamento ? "interno" : "gasto"
    );
}

function lerLinhaDoExtrato(colunas: string[]): TransacaoImportada | null {
    const data = lerData(colunas[0] ?? "");
    const valor = lerValor(colunas[1] ?? "");
    const identificador = (colunas[2] ?? "").trim();
    const textoDaDescricao = (colunas[3] ?? "").trim();

    if (data === null || Number.isNaN(valor) || identificador === "" || textoDaDescricao === "") {
        return null;
    }

    const { forma, descricao, tipo } = interpretarDescricaoDoExtrato(textoDaDescricao);

    return montar(
        "conta",
        identificador,
        data,
        descricao,
        forma,
        valor,
        tipo ?? (valor < 0 ? "gasto" : "entrada")
    );
}

/** Lê o conteúdo de um CSV do Nubank (fatura ou extrato). */
export function importarCsv(texto: string): Resultado<ArquivoImportado> {
    if (texto.length > TAMANHO_MAXIMO_DO_ARQUIVO) {
        return falha("O arquivo é grande demais (máximo de 2 MB).");
    }

    // O extrato e a fatura usam vírgula. Planilhas salvas em português às vezes
    // trocam por ponto e vírgula; o cabeçalho diz qual é.
    const primeiraLinha = texto.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
    const separador = primeiraLinha.includes(";") && !primeiraLinha.includes(",") ? ";" : ",";
    const linhas = lerCsv(texto, separador);

    if (linhas.length === 0) {
        return falha("O arquivo está vazio.");
    }

    const formato = detectarFormato(linhas[0]);

    if (formato === null) {
        return falha(
            "Não reconheci o arquivo. Use o CSV da fatura do cartão ou do extrato da conta exportado pelo Nubank."
        );
    }

    const corpo = linhas.slice(1);

    if (corpo.length === 0) {
        return falha("O arquivo não tem nenhuma transação.");
    }

    if (corpo.length > LINHAS_MAXIMAS) {
        return falha(`O arquivo tem linhas demais (máximo de ${LINHAS_MAXIMAS}).`);
    }

    const repeticoes = new Map<string, number>();
    const transacoes: TransacaoImportada[] = [];
    let ignoradas = 0;

    for (const colunas of corpo) {
        const transacao =
            formato === "fatura" ? lerLinhaDaFatura(colunas, repeticoes) : lerLinhaDoExtrato(colunas);

        if (transacao === null) {
            ignoradas++;
        } else {
            transacoes.push(transacao);
        }
    }

    if (transacoes.length === 0) {
        return falha("Nenhuma linha do arquivo pôde ser lida.");
    }

    return sucesso({ formato, transacoes, ignoradas });
}

/** Texto da confirmação antes de importar: "Extrato da conta: 9 transações de 01/11/2026 a 09/11/2026." */
export function descreverImportacao(arquivo: ArquivoImportado): string {
    const datas = arquivo.transacoes.map((t) => t.data).sort();
    const nome = arquivo.formato === "fatura" ? "Fatura do cartão" : "Extrato da conta";
    const quantidade = arquivo.transacoes.length === 1 ? "1 transação" : `${arquivo.transacoes.length} transações`;
    const ignoradas =
        arquivo.ignoradas === 0
            ? ""
            : ` ${arquivo.ignoradas} ${arquivo.ignoradas === 1 ? "linha foi ignorada" : "linhas foram ignoradas"} por estar incompleta.`;

    return `${nome}: ${quantidade} de ${formatarData(datas[0])} a ${formatarData(datas[datas.length - 1])}.${ignoradas}`;
}

// ---------------------------------------------------------------- resumo do mês

export type GastoPorCategoria = {
    categoria: string;
    total: number;
    /** Quantas transações de gasto caíram na categoria. */
    quantidade: number;
};

export type ResumoDoMes = {
    entradas: number;
    /** Total gasto, em número positivo (estornos já descontados). */
    gastos: number;
    saldo: number;
    porCategoria: GastoPorCategoria[];
    /** Fração da renda já gasta (0.5 = 50%), ou null se a renda não foi informada. */
    fracaoDaRenda: number | null;
};

function arredondar(valor: number): number {
    return Math.round(valor * 100) / 100;
}

export function resumirMes(transacoes: Transacao[], renda: Renda): ResumoDoMes {
    let entradas = 0;
    let gastos = 0;
    const porCategoria = new Map<string, { total: number; quantidade: number }>();

    for (const transacao of transacoes) {
        if (transacao.tipo === "entrada") {
            entradas += transacao.valor;
        } else if (transacao.tipo === "gasto") {
            gastos -= transacao.valor;
            const atual = porCategoria.get(transacao.categoria) ?? { total: 0, quantidade: 0 };

            porCategoria.set(transacao.categoria, {
                total: atual.total - transacao.valor,
                quantidade: atual.quantidade + 1,
            });
        }
    }

    gastos = arredondar(gastos);
    entradas = arredondar(entradas);

    return {
        entradas,
        gastos,
        saldo: arredondar(entradas - gastos),
        porCategoria: [...porCategoria.entries()]
            .map(([categoria, { total, quantidade }]) => ({ categoria, total: arredondar(total), quantidade }))
            .filter((item) => item.total > 0)
            .sort((a, b) => b.total - a.total),
        fracaoDaRenda: renda.valorMensal > 0 ? gastos / renda.valorMensal : null,
    };
}

/**
 * Transações que aparecem quando a pessoa toca numa categoria do resumo.
 * Sem categoria escolhida, mostra todas.
 */
export function filtrarPorCategoria(transacoes: Transacao[], categoria: string | null): Transacao[] {
    return categoria === null ? transacoes : transacoes.filter((t) => t.categoria === categoria);
}

/** "Você já gastou 45% da sua renda" e variações. */
export function descreverUsoDaRenda(fracao: number | null): string {
    if (fracao === null) {
        return "Informe sua renda para ver quanto dela já foi gasto.";
    }

    const porcentagem = Math.round(fracao * 100);

    if (porcentagem > 100) {
        return `Os gastos passaram a renda em ${porcentagem - 100}%.`;
    }

    return `${porcentagem}% da renda já foi gasto.`;
}

// ---------------------------------------------------------------- renda

export function validarRenda(valorDigitado: string, diaDigitado: string): Resultado<Renda> {
    const valor = valorDigitado.trim() === "" ? 0 : lerValor(valorDigitado);

    if (Number.isNaN(valor) || valor < 0) {
        return falha("Digite a renda como um valor em reais, por exemplo 3500 ou 3.500,00.");
    }

    if (valor > 10_000_000) {
        return falha("O valor da renda parece alto demais. Confira o que foi digitado.");
    }

    if (diaDigitado.trim() === "") {
        return sucesso({ valorMensal: arredondar(valor), diaDoPagamento: null });
    }

    const dia = Number(diaDigitado.trim());

    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
        return falha("O dia do pagamento deve ser um número de 1 a 31.");
    }

    return sucesso({ valorMensal: arredondar(valor), diaDoPagamento: dia });
}

// ---------------------------------------------------------------- meses e valores

/** Mês no formato "AAAA-MM" da data informada (padrão: hoje, no fuso do aparelho). */
export function mesDe(data = new Date()): string {
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

/** somarMeses("2026-12", 1) -> "2027-01". */
export function somarMeses(mes: string, quantidade: number): string {
    const [ano, numero] = mes.split("-").map(Number);
    const total = ano * 12 + (numero - 1) + quantidade;

    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const NOMES_DOS_MESES = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
];

/** "2026-11" -> "Novembro de 2026". */
export function nomeDoMes(mes: string): string {
    const [ano, numero] = mes.split("-").map(Number);
    const nome = NOMES_DOS_MESES[numero - 1] ?? "";

    return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
}

/** "2026-11-05" -> "05/11/2026". */
export function formatarData(data: string): string {
    const [ano, mes, dia] = data.split("-");

    return `${dia}/${mes}/${ano}`;
}

/**
 * 1234.5 -> "R$ 1.234,50"; -20 -> "-R$ 20,00".
 *
 * Escrito à mão em vez de Intl.NumberFormat: o resultado fica igual no
 * celular e nos testes, sem depender do espaço especial que o Intl coloca.
 */
export function formatarMoeda(valor: number): string {
    const centavos = Math.round(Math.abs(valor) * 100);
    const inteiro = Math.floor(centavos / 100)
        .toString()
        .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const decimal = String(centavos % 100).padStart(2, "0");

    return `${valor < 0 && centavos > 0 ? "-" : ""}R$ ${inteiro},${decimal}`;
}
