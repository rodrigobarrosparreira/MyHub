// Acesso ao banco para exercícios e para os registros de treino.
//
// É a única camada que escreve SQL dessa parte do domínio. As rotas só
// chamam estas funções e nunca montam consultas.

import { randomUUID } from "node:crypto";
import { banco } from "../db.js";

/** "1,3,5" -> [1, 3, 5]. */
function lerDias(texto) {
    return (texto ?? "")
        .split(",")
        .filter((parte) => parte !== "")
        .map(Number);
}

function converterExercicio(linha) {
    return {
        id: linha.id,
        nome: linha.nome,
        criadoEm: linha.criado_em,
        diasDaSemana: lerDias(linha.dias_da_semana),
        registros: [],
    };
}

function converterRegistro(linha) {
    return {
        id: linha.id,
        data: linha.data,
        peso: linha.peso,
        series: linha.series,
        repeticoes: linha.repeticoes,
    };
}

export function listarExercicios() {
    const exercicios = banco
        .prepare("SELECT id, nome, criado_em, dias_da_semana FROM exercicios ORDER BY criado_em")
        .all()
        .map(converterExercicio);

    if (exercicios.length === 0) {
        return [];
    }

    const registros = banco
        .prepare(
            `SELECT id, exercicio_id, data, peso, series, repeticoes
             FROM registros
             ORDER BY data`
        )
        .all();

    const porExercicio = new Map(exercicios.map((exercicio) => [exercicio.id, exercicio]));

    for (const linha of registros) {
        const exercicio = porExercicio.get(linha.exercicio_id);

        if (exercicio !== undefined) {
            exercicio.registros.push(converterRegistro(linha));
        }
    }

    return exercicios;
}

export function obterExercicio(id) {
    const linha = banco
        .prepare("SELECT id, nome, criado_em, dias_da_semana FROM exercicios WHERE id = ?")
        .get(id);

    if (linha === undefined) {
        return null;
    }

    const exercicio = converterExercicio(linha);

    exercicio.registros = banco
        .prepare(
            `SELECT id, data, peso, series, repeticoes
             FROM registros
             WHERE exercicio_id = ?
             ORDER BY data`
        )
        .all(id)
        .map(converterRegistro);

    return exercicio;
}

export function criarExercicio(nome) {
    const id = randomUUID();

    banco
        .prepare("INSERT INTO exercicios (id, nome, criado_em) VALUES (?, ?, ?)")
        .run(id, nome, new Date().toISOString());

    return obterExercicio(id);
}

export function renomearExercicio(id, nome) {
    const resultado = banco
        .prepare("UPDATE exercicios SET nome = ? WHERE id = ?")
        .run(nome, id);

    if (resultado.changes === 0) {
        return null;
    }

    return obterExercicio(id);
}

/** Define em que dias da semana o exercício é treinado (0 = domingo). Devolve null se não existe. */
export function definirDiasDaSemana(id, dias) {
    const resultado = banco
        .prepare("UPDATE exercicios SET dias_da_semana = ? WHERE id = ?")
        .run([...dias].sort((a, b) => a - b).join(","), id);

    if (resultado.changes === 0) {
        return null;
    }

    return obterExercicio(id);
}

export function removerExercicio(id) {
    const resultado = banco.prepare("DELETE FROM exercicios WHERE id = ?").run(id);

    return resultado.changes > 0;
}

export function existeExercicio(id) {
    return banco.prepare("SELECT 1 FROM exercicios WHERE id = ?").get(id) !== undefined;
}

export function criarRegistro(exercicioId, dados) {
    const id = randomUUID();

    banco
        .prepare(
            `INSERT INTO registros (id, exercicio_id, data, peso, series, repeticoes)
             VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(id, exercicioId, dados.data, dados.peso, dados.series, dados.repeticoes);

    return obterRegistro(exercicioId, id);
}

export function obterRegistro(exercicioId, registroId) {
    const linha = banco
        .prepare(
            `SELECT id, data, peso, series, repeticoes
             FROM registros
             WHERE id = ? AND exercicio_id = ?`
        )
        .get(registroId, exercicioId);

    return linha === undefined ? null : converterRegistro(linha);
}

export function atualizarRegistro(exercicioId, registroId, dados) {
    const resultado = banco
        .prepare(
            `UPDATE registros
             SET data = ?, peso = ?, series = ?, repeticoes = ?
             WHERE id = ? AND exercicio_id = ?`
        )
        .run(dados.data, dados.peso, dados.series, dados.repeticoes, registroId, exercicioId);

    if (resultado.changes === 0) {
        return null;
    }

    return obterRegistro(exercicioId, registroId);
}

export function removerRegistro(exercicioId, registroId) {
    const resultado = banco
        .prepare("DELETE FROM registros WHERE id = ? AND exercicio_id = ?")
        .run(registroId, exercicioId);

    return resultado.changes > 0;
}

export function ultimoRegistro() {
    const linha = banco
        .prepare(
            `SELECT r.id, r.data, r.peso, r.series, r.repeticoes, e.nome AS exercicio
             FROM registros r
             JOIN exercicios e ON e.id = r.exercicio_id
             ORDER BY r.data DESC
             LIMIT 1`
        )
        .get();

    if (linha === undefined) {
        return null;
    }

    return { ...converterRegistro(linha), exercicio: linha.exercicio };
}

export function contarExercicios() {
    return banco.prepare("SELECT COUNT(*) AS total FROM exercicios").get().total;
}
