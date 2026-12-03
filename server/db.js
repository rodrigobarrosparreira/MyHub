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
`);
