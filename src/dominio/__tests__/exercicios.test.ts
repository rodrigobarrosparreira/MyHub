import { descreverUltimoRegistro, textoDosExercicios, validarNomeDoExercicio } from "../exercicios";

describe("exercicios", () => {
    test("validarNomeDoExercicio limpa espaços", () => {
        expect(validarNomeDoExercicio("  Agachamento ")).toEqual({ ok: true, valor: "Agachamento" });
    });

    test("validarNomeDoExercicio recusa vazio e nome longo", () => {
        expect(validarNomeDoExercicio("  ")).toEqual({ ok: false, mensagem: "Escreva o nome do exercício." });
        expect(validarNomeDoExercicio("x".repeat(81)).ok).toBe(false);
    });

    test("descreverUltimoRegistro usa o último da lista", () => {
        const exercicio = {
            id: "1",
            nome: "Supino",
            registros: [
                { id: "a", data: "2026-01-01", peso: 40, series: 3, repeticoes: 10 },
                { id: "b", data: "2026-01-08", peso: 45, series: 4, repeticoes: 8 },
            ],
        };

        expect(descreverUltimoRegistro(exercicio)).toBe("Último: 45 kg · 4x8");
        expect(descreverUltimoRegistro({ ...exercicio, registros: [] })).toBe("Sem registros");
    });

    test.each([
        [0, "Nenhum exercício"],
        [1, "1 exercício"],
        [4, "4 exercícios"],
    ])("textoDosExercicios(%i) = %s", (total, esperado) => {
        expect(textoDosExercicios(total)).toBe(esperado);
    });
});
