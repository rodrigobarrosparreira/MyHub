// Conexão com o banco e criação das tabelas.
//
// O banco é o SQLite do próprio Node (módulo nativo `node:sqlite`, disponível
// a partir do Node 22). Isso mantém o backend com ZERO dependências: não
// existe `npm install` dentro de server/.

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pastaDoServidor = dirname(fileURLToPath(import.meta.url));
const pastaDeDados = join(pastaDoServidor, "data");

// DB_PATH permite trocar o arquivo (os testes usam ":memory:", um banco que
// só existe enquanto o processo roda e não toca no banco de verdade).
export const caminhoDoBanco = process.env.DB_PATH || join(pastaDeDados, "myhub.db");

if (caminhoDoBanco !== ":memory:") {
    mkdirSync(dirname(caminhoDoBanco), { recursive: true });
}

export const banco = new DatabaseSync(caminhoDoBanco);

// Sem isso o SQLite ignora o ON DELETE CASCADE dos registros.
banco.exec("PRAGMA foreign_keys = ON");

banco.exec(`
    CREATE TABLE IF NOT EXISTS exercicios (
        id        TEXT PRIMARY KEY,
        nome      TEXT NOT NULL,
        criado_em TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registros (
        id           TEXT PRIMARY KEY,
        exercicio_id TEXT    NOT NULL REFERENCES exercicios(id) ON DELETE CASCADE,
        data         TEXT    NOT NULL,
        peso         REAL    NOT NULL,
        series       INTEGER NOT NULL,
        repeticoes   INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_registros_exercicio
        ON registros (exercicio_id, data);

    CREATE TABLE IF NOT EXISTS lembretes (
        id             TEXT PRIMARY KEY,
        titulo         TEXT    NOT NULL,
        texto          TEXT    NOT NULL DEFAULT '',
        quando         TEXT    NOT NULL,
        concluido      INTEGER NOT NULL DEFAULT 0,
        notificacao_id TEXT,
        criado_em      TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_lembretes_quando
        ON lembretes (quando);

    -- Finanças. "valor" segue a convenção do extrato: negativo = saiu dinheiro.
    -- O par (origem, identificador) impede importar a mesma transação duas vezes.
    CREATE TABLE IF NOT EXISTS transacoes (
        id            TEXT PRIMARY KEY,
        origem        TEXT NOT NULL CHECK (origem IN ('cartao', 'conta')),
        identificador TEXT NOT NULL,
        data          TEXT NOT NULL,
        descricao     TEXT NOT NULL,
        forma         TEXT NOT NULL,
        valor         REAL NOT NULL,
        tipo          TEXT NOT NULL CHECK (tipo IN ('gasto', 'entrada', 'interno')),
        categoria     TEXT NOT NULL,
        importado_em  TEXT NOT NULL,
        UNIQUE (origem, identificador)
    );

    CREATE INDEX IF NOT EXISTS idx_transacoes_data
        ON transacoes (data);

    -- Categoria escolhida pelo usuário para um estabelecimento: vale para as
    -- próximas importações. "chave" é a descrição normalizada.
    CREATE TABLE IF NOT EXISTS regras_de_categoria (
        chave     TEXT PRIMARY KEY,
        categoria TEXT NOT NULL
    );

    -- Apelido escolhido pelo usuário para um estabelecimento ("Pix
    -- Marketplace" -> "Shopee"), com "usar nas próximas". Mesma chave das
    -- regras de categoria.
    CREATE TABLE IF NOT EXISTS regras_de_apelido (
        chave   TEXT PRIMARY KEY,
        apelido TEXT NOT NULL
    );

    -- Valores avulsos de configuração (renda mensal, marcações internas).
    CREATE TABLE IF NOT EXISTS configuracoes (
        chave TEXT PRIMARY KEY,
        valor TEXT NOT NULL
    );

    -- Categorias de gasto: as padrão e as criadas pelo usuário. Qualquer uma
    -- pode ser excluída, menos as essenciais (ver repositorios/financas.js).
    CREATE TABLE IF NOT EXISTS categorias (
        nome      TEXT PRIMARY KEY,
        criada_em TEXT NOT NULL
    );

    -- Contas fixas (despesas esperadas): aluguel, internet, academia...
    -- Aparecem no calendário todo mês, no dia de vencimento.
    CREATE TABLE IF NOT EXISTS contas_fixas (
        id        TEXT PRIMARY KEY,
        nome      TEXT    NOT NULL,
        valor     REAL    NOT NULL,
        dia       INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
        categoria TEXT    NOT NULL,
        criada_em TEXT    NOT NULL
    );

    -- Notificações push: aparelhos que pediram para receber avisos (o token
    -- é o endereço do aparelho no Firebase Cloud Messaging) e os avisos já
    -- enviados, para o mesmo aviso não chegar duas vezes no mesmo dia.
    CREATE TABLE IF NOT EXISTS dispositivos (
        token         TEXT PRIMARY KEY,
        plataforma    TEXT NOT NULL,
        criado_em     TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avisos_enviados (
        chave      TEXT PRIMARY KEY,
        enviado_em TEXT NOT NULL
    );
`);

// Migração: bancos criados antes da agenda de treinos não têm a coluna dos
// dias da semana. SQLite não tem "ADD COLUMN IF NOT EXISTS", então a coluna é
// procurada antes. Formato: "1,3,5" (0 = domingo ... 6 = sábado).
const colunasDeExercicios = banco.prepare("PRAGMA table_info(exercicios)").all();

if (!colunasDeExercicios.some((coluna) => coluna.name === "dias_da_semana")) {
    banco.exec("ALTER TABLE exercicios ADD COLUMN dias_da_semana TEXT NOT NULL DEFAULT ''");
}

// Migração: apelido da transação ("O que foi?"), escrito pelo usuário. Fica
// numa coluna própria, que a importação e a sincronização nunca sobrescrevem.
const colunasDeTransacoes = banco.prepare("PRAGMA table_info(transacoes)").all();

if (!colunasDeTransacoes.some((coluna) => coluna.name === "apelido")) {
    banco.exec("ALTER TABLE transacoes ADD COLUMN apelido TEXT");
}

/** Categorias com que o app começa. */
export const CATEGORIAS_PADRAO = [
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
];

// As categorias padrão entram só uma vez. Sem essa marcação, uma categoria
// padrão excluída pelo usuário voltaria toda vez que o servidor reiniciasse.
if (banco.prepare("SELECT 1 FROM configuracoes WHERE chave = 'categorias_iniciadas'").get() === undefined) {
    const inserir = banco.prepare("INSERT OR IGNORE INTO categorias (nome, criada_em) VALUES (?, ?)");
    const agora = new Date().toISOString();

    for (const nome of CATEGORIAS_PADRAO) {
        inserir.run(nome, agora);
    }

    banco.prepare("INSERT INTO configuracoes (chave, valor) VALUES ('categorias_iniciadas', 'sim')").run();
}
