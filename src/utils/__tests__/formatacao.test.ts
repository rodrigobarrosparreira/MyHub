import { contarComPlural, formatarDataHora, formatarHora, lerNumero } from "../formatacao";

describe("formatacao", () => {
    test("formatarDataHora usa dia/mês/ano e hora:minuto", () => {
        // Arrange: data montada no fuso local para o teste não depender do fuso da máquina
        const iso = new Date(2026, 11, 25, 9, 5).toISOString();

        // Act
        const texto = formatarDataHora(iso);

        // Assert
        expect(texto).toBe("25/12/2026 às 09:05");
    });

    test("formatarHora", () => {
        expect(formatarHora(new Date(2026, 0, 1, 18, 30))).toBe("18:30");
    });

    test.each([
        [0, "pendente", "0 pendentes"],
        [1, "pendente", "1 pendente"],
        [2, "pendente", "2 pendentes"],
        [3, "exercício", "3 exercícios"],
    ])("contarComPlural(%i, %s) = %s", (quantidade, singular, esperado) => {
        expect(contarComPlural(quantidade, singular)).toBe(esperado);
    });

    test("contarComPlural aceita plural irregular", () => {
        expect(contarComPlural(2, "pão", "pães")).toBe("2 pães");
    });

    test("lerNumero aceita vírgula e trata vazio como NaN", () => {
        expect(lerNumero("12,5")).toBe(12.5);
        expect(lerNumero(" 7 ")).toBe(7);
        expect(lerNumero("")).toBeNaN();
        expect(lerNumero("abc")).toBeNaN();
    });
});
