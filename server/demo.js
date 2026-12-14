// Dados de DEMONSTRAÇÃO para apresentar o app. Tudo aqui é inventado.
//
//   npm run demo             recria server/data/demo.db, gera os CSVs e sobe o servidor
//   npm run demo -- --so-dados   só recria o banco e os CSVs
//
// O banco de demonstração é outro arquivo (server/data/demo.db): o banco de
// verdade (server/data/myhub.db) não é tocado. Para voltar a ele, basta subir
// o servidor normal (npm run server).
//
// O que entra no banco:
//   - renda de R$ 4.500,00, paga no dia 5;
//   - contas fixas (aluguel, faculdade, luz, internet, academia, Netflix);
//   - os 5 meses ANTERIORES ao atual com fatura e extrato já importados;
//   - três exercícios com dias da semana e registros das últimas semanas;
//   - lembretes perto de hoje (um já concluído).
//
// O mês ATUAL fica vazio de propósito: os arquivos em demo/ são a fatura e o
// extrato desse mês, para importar ao vivo pela tela de Finanças. Neles o
// transporte está bem acima da média (viagens de Uber, estacionamento), o que
// aparece na comparação entre meses, e há duas compras sem categoria ("Pet
// Shop Amigo" e "Loja do Bairro") para mostrar a troca de categoria.
//
// Os valores mudam um pouco de mês a mês, mas são sempre os mesmos para o
// mesmo mês (gerador pseudoaleatório com semente fixa).

import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pastaDoServidor = dirname(fileURLToPath(import.meta.url));
const pastaDoProjeto = dirname(pastaDoServidor);
const arquivoDoBanco = join(pastaDoServidor, "data", "demo.db");
const pastaDosCsv = join(pastaDoProjeto, "demo");

const MESES_ANTERIORES = 5;

// ---------------------------------------------------------------- utilidades

/** Gerador pseudoaleatório com semente (mulberry32): mesmo mês, mesmos valores. */
function gerador(semente) {
    let estado = semente >>> 0;

    return () => {
        estado = (estado + 0x6d2b79f5) >>> 0;
        let t = estado;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const doisDigitos = (n) => String(n).padStart(2, "0");
const centavos = (valor) => Math.round(valor * 100) / 100;

function somarMeses(ano, mes, quantos) {
    const data = new Date(ano, mes - 1 + quantos, 1);
    return { ano: data.getFullYear(), mes: data.getMonth() + 1 };
}

function diasNoMes(ano, mes) {
    return new Date(ano, mes, 0).getDate();
}

function hexAleatorio(aleatorio, tamanho) {
    let texto = "";
    for (let i = 0; i < tamanho; i++) {
        texto += Math.floor(aleatorio() * 16).toString(16);
    }
    return texto;
}

// ---------------------------------------------------------------- lançamentos

/**
 * Lançamentos de um mês. Cada um sabe como aparece no CSV do Nubank e como
 * fica depois de importado (forma, tipo e categoria, como o app decidiria).
 */
function lancamentosDoMes(ano, mes, atual, hoje) {
    const aleatorio = gerador(ano * 100 + mes);
    const entre = (minimo, maximo) => centavos(minimo + aleatorio() * (maximo - minimo));
    // No mês atual, nada depois de hoje: compra "no futuro" estranha na apresentação.
    const ultimoDia = atual ? Math.max(1, Math.min(28, hoje.getDate())) : Math.min(28, diasNoMes(ano, mes));
    const diaQualquer = () => 1 + Math.floor(aleatorio() * ultimoDia);
    const lista = [];

    // Fatura do cartão (valor positivo = compra).
    const cartao = (dia, titulo, valor, categoria) =>
        lista.push({ origem: "cartao", dia, titulo, valor, categoria });

    // Extrato da conta (valor negativo = saída).
    const conta = (dia, descricaoNoCsv, valor, forma, descricao, tipo, categoria) =>
        lista.push({ origem: "conta", dia, descricaoNoCsv, valor, forma, descricao, tipo, categoria });

    // --- conta
    conta(5, "Transferência recebida pelo Pix - EMPRESA EXEMPLO LTDA - 00.000.000/0001-00 - BANCO EXEMPLO (0000) Agência: 1 Conta: 1-0", 4500, "Pix", "EMPRESA EXEMPLO LTDA", "entrada", "Receitas");
    conta(8, "Pagamento de boleto efetuado - FACULDADE EXEMPLO", -890, "Boleto", "FACULDADE EXEMPLO", "gasto", "Educação");
    conta(10, "Pagamento de boleto efetuado - IMOBILIARIA CENTRO ALUGUEL", -1350, "Boleto", "IMOBILIARIA CENTRO ALUGUEL", "gasto", "Moradia");
    conta(15, "Pagamento de boleto efetuado - ENEL DISTRIBUICAO", -entre(150, 210), "Boleto", "ENEL DISTRIBUICAO", "gasto", "Moradia");
    conta(20, "Compra no débito - INTERNET FIBRA LTDA", -99.9, "Débito", "INTERNET FIBRA LTDA", "gasto", "Moradia");
    conta(6, "Dinheiro guardado", -300, "Caixinha", "Dinheiro guardado", "interno", "Movimentação interna");

    for (let i = 0; i < 4; i++) {
        conta(diaQualquer(), "Compra no débito - PADARIA PAO QUENTE", -entre(12, 32), "Débito", "PADARIA PAO QUENTE", "gasto", "Alimentação");
    }

    for (let i = 0; i < 2; i++) {
        conta(diaQualquer(), "Transferência enviada pelo Pix - JOAO EXEMPLO - •••.000.000-•• - BANCO EXEMPLO (0000) Agência: 1 Conta: 2-0", -entre(30, 80), "Pix", "JOAO EXEMPLO", "gasto", "Transferências");
    }

    // --- cartão
    cartao(3, "Netflix.com", 44.9, "Assinaturas");
    cartao(9, "Spotify", 21.9, "Assinaturas");
    cartao(5, "Smartfit", 109.9, "Saúde");

    for (let i = 0; i < 4; i++) cartao(diaQualquer(), "Ifood *Restaurante", entre(35, 75), "Alimentação");
    for (let i = 0; i < 3; i++) cartao(diaQualquer(), "Supermercado Bom Preco", entre(140, 290), "Alimentação");
    cartao(diaQualquer(), "Drogaria Saude", entre(30, 95), "Saúde");
    cartao(diaQualquer(), "Amazon Marketplace", entre(60, 190), "Compras");

    if (aleatorio() < 0.6) cartao(diaQualquer(), "Cinema Shopping", entre(40, 80), "Lazer");

    if (atual) {
        // O mês da apresentação: transporte bem acima do normal...
        for (let i = 0; i < 10; i++) cartao(diaQualquer(), "Uber *Trip", entre(18, 52), "Transporte");
        cartao(diaQualquer(), "Posto Shell", entre(190, 240), "Transporte");
        cartao(diaQualquer(), "Posto Shell", entre(190, 240), "Transporte");
        cartao(diaQualquer(), "Estacionamento Centro", entre(25, 45), "Transporte");
        cartao(diaQualquer(), "Estacionamento Centro", entre(25, 45), "Transporte");
        // ...e duas compras que o app não sabe classificar.
        cartao(diaQualquer(), "Pet Shop Amigo", entre(80, 160), "Outros");
        cartao(diaQualquer(), "Loja do Bairro", entre(40, 90), "Outros");
    } else {
        for (let i = 0; i < 4; i++) cartao(diaQualquer(), "Uber *Trip", entre(15, 35), "Transporte");
        cartao(diaQualquer(), "Posto Shell", entre(170, 220), "Transporte");
    }

    // A fatura anterior é paga pela conta (movimentação interna, não é gasto).
    const fatura = centavos(lista.filter((l) => l.origem === "cartao").reduce((soma, l) => soma + l.valor, 0));
    conta(12, "Pagamento de fatura", -fatura, "Fatura", "Pagamento da fatura", "interno", "Movimentação interna");

    // Lançamentos de dia fixo (boletos, salário) que ainda não chegaram ficam de fora.
    return lista.filter((l) => l.dia <= ultimoDia).sort((a, b) => a.dia - b.dia);
}

/** Converte para o formato gravado pelo servidor (o mesmo que o app manda ao importar). */
function paraTransacoes(ano, mes, lancamentos) {
    const aleatorio = gerador(ano * 1000 + mes);
    const repeticoes = new Map();

    return lancamentos.map((l) => {
        const data = `${ano}-${doisDigitos(mes)}-${doisDigitos(l.dia)}`;

        if (l.origem === "cartao") {
            const base = `${data}|${l.titulo.toLowerCase()}|${l.valor.toFixed(2)}`;
            const ocorrencia = (repeticoes.get(base) ?? 0) + 1;
            repeticoes.set(base, ocorrencia);

            return {
                origem: "cartao",
                identificador: `${base}|${ocorrencia}`,
                data,
                descricao: l.titulo,
                forma: "Cartão",
                valor: -l.valor,
                tipo: "gasto",
                categoria: l.categoria,
            };
        }

        return {
            origem: "conta",
            identificador: hexAleatorio(aleatorio, 24),
            data,
            descricao: l.descricao,
            forma: l.forma,
            valor: l.valor,
            tipo: l.tipo,
            categoria: l.categoria,
        };
    });
}

function csvDaFatura(ano, mes, lancamentos) {
    const linhas = lancamentos
        .filter((l) => l.origem === "cartao")
        .map((l) => `${ano}-${doisDigitos(mes)}-${doisDigitos(l.dia)},${l.titulo},${l.valor.toFixed(2)}`);

    return ["date,title,amount", ...linhas].join("\n") + "\n";
}

function csvDoExtrato(ano, mes, lancamentos) {
    const aleatorio = gerador(ano * 1000 + mes);
    const linhas = lancamentos
        .filter((l) => l.origem === "conta")
        .map(
            (l) =>
                `${doisDigitos(l.dia)}/${doisDigitos(mes)}/${ano},${l.valor.toFixed(2)},${hexAleatorio(aleatorio, 24)},${l.descricaoNoCsv}`
        );

    return ["Data,Valor,Identificador,Descrição", ...linhas].join("\n") + "\n";
}

// ---------------------------------------------------------------- treinos e lembretes

const EXERCICIOS = [
    { nome: "Supino reto", dias: [1, 3, 5], peso: [40, 50], series: 4, repeticoes: 10 },
    { nome: "Agachamento", dias: [2, 4], peso: [60, 75], series: 4, repeticoes: 8 },
    { nome: "Remada curvada", dias: [1, 5], peso: [30, 37.5], series: 3, repeticoes: 12 },
];

/** Registros nos dias planejados das últimas 6 semanas, até ontem, com carga subindo. */
function registrosDe(exercicio, hoje) {
    const aleatorio = gerador(exercicio.nome.length * 7919);
    const registros = [];
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 42);
    const total = 42;

    for (let i = 0; i < total; i++) {
        const dia = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i, 7, 30);

        if (!exercicio.dias.includes(dia.getDay()) || aleatorio() < 0.2) {
            continue;
        }

        const [inicial, final] = exercicio.peso;
        const peso = Math.round((inicial + ((final - inicial) * i) / total) * 2) / 2;

        registros.push({ data: dia.toISOString(), peso, series: exercicio.series, repeticoes: exercicio.repeticoes });
    }

    return registros;
}

function lembretesPerto(hoje) {
    const em = (dias, hora, minuto = 0) =>
        new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias, hora, minuto).toISOString();

    return [
        { titulo: "Comprar presente de aniversário", texto: "Aniversário da Bia no sábado.", quando: em(-3, 18), concluido: true },
        { titulo: "Consulta no dentista", texto: "Levar a carteirinha do plano.", quando: em(2, 14, 30), concluido: false },
        { titulo: "Renovar matrícula da faculdade", texto: "", quando: em(5, 9), concluido: false },
        { titulo: "Revisão do carro", texto: "Oficina do centro, às 8h.", quando: em(9, 8), concluido: false },
    ];
}

// ---------------------------------------------------------------- execução

if (existsSync(arquivoDoBanco)) {
    rmSync(arquivoDoBanco);
}

// db.js lê DB_PATH ao ser importado: precisa ser definido antes.
process.env.DB_PATH = arquivoDoBanco;

await import("./db.js");
const financas = await import("./repositorios/financas.js");
const exercicios = await import("./repositorios/exercicios.js");
const lembretes = await import("./repositorios/lembretes.js");

const hoje = new Date();
const atual = { ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 };

financas.salvarRenda({ valorMensal: 4500, diaDoPagamento: 5 });

for (const conta of [
    { nome: "Aluguel", valor: 1350, dia: 10, categoria: "Moradia" },
    { nome: "Faculdade", valor: 890, dia: 8, categoria: "Educação" },
    { nome: "Conta de luz", valor: 180, dia: 15, categoria: "Moradia" },
    { nome: "Internet", valor: 99.9, dia: 20, categoria: "Moradia" },
    { nome: "Academia", valor: 109.9, dia: 5, categoria: "Saúde" },
    { nome: "Netflix", valor: 44.9, dia: 3, categoria: "Assinaturas" },
]) {
    financas.criarConta(conta);
}

let transacoes = 0;

for (let i = MESES_ANTERIORES; i >= 1; i--) {
    const { ano, mes } = somarMeses(atual.ano, atual.mes, -i);
    transacoes += financas.importarTransacoes(paraTransacoes(ano, mes, lancamentosDoMes(ano, mes, false, hoje))).importadas;
}

for (const exercicio of EXERCICIOS) {
    const criado = exercicios.criarExercicio(exercicio.nome);
    exercicios.definirDiasDaSemana(criado.id, exercicio.dias);

    for (const registro of registrosDe(exercicio, hoje)) {
        exercicios.criarRegistro(criado.id, registro);
    }
}

for (const lembrete of lembretesPerto(hoje)) {
    lembretes.criarLembrete({ ...lembrete, notificacaoId: null });
}

// CSVs do mês atual, para importar ao vivo.
const doMes = lancamentosDoMes(atual.ano, atual.mes, true, hoje);
const sufixo = `${atual.ano}-${doisDigitos(atual.mes)}`;

mkdirSync(pastaDosCsv, { recursive: true });
writeFileSync(join(pastaDosCsv, `fatura-${sufixo}.csv`), csvDaFatura(atual.ano, atual.mes, doMes));
writeFileSync(join(pastaDosCsv, `extrato-${sufixo}.csv`), csvDoExtrato(atual.ano, atual.mes, doMes));

console.log(`Banco de demonstração: ${arquivoDoBanco}`);
console.log(`  ${transacoes} transações em ${MESES_ANTERIORES} meses, ${EXERCICIOS.length} exercícios, 6 contas fixas, 4 lembretes`);
console.log(`CSVs para importar ao vivo: demo/fatura-${sufixo}.csv e demo/extrato-${sufixo}.csv`);

if (!process.argv.includes("--so-dados")) {
    await import("./index.js");
}
