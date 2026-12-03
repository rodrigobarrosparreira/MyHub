import {
    descreverRegistro,
    diferencaDePeso,
    formularioDoRegistro,
    textoDaDiferenca,
    validarRegistro,
} from "../registros";
import { Registro } from "../../types/gym";

function registro(peso: number): Registro {
    return { id: String(peso), data: "2026-01-01T00:00:00.000Z", peso, series: 3, repeticoes: 10 };
}

describe("validarRegistro", () => {
    test("converte os textos em números (aceitando vírgula no peso)", () => {
        expect(validarRegistro({ peso: "42,5", series: "3", repeticoes: "12" })).toEqual({
            ok: true,
            valor: { peso: 42.5, series: 3, repeticoes: 12 },
        });
    });

    test.each([
        [{ peso: "", series: "3", repeticoes: "10" }, "Preencha peso, séries e repetições."],
        [{ peso: "abc", series: "3", repeticoes: "10" }, "Peso, séries e repetições precisam ser números."],
        [{ peso: "10", series: "0", repeticoes: "10" }, "Os valores precisam ser maiores que zero."],
        [{ peso: "-5", series: "3", repeticoes: "10" }, "Os valores precisam ser maiores que zero."],
        [{ peso: "10", series: "2.5", repeticoes: "10" }, "Séries e repetições precisam ser números inteiros."],
        [{ peso: "1001", series: "3", repeticoes: "10" }, "Limites: até 1000 kg, 100 séries e 1000 repetições."],
    ])("recusa %o", (formulario, mensagem) => {
        expect(validarRegistro(formulario)).toEqual({ ok: false, mensagem });
    });
});

describe("apresentação do registro", () => {
    test("formularioDoRegistro preenche os campos para edição", () => {
        expect(formularioDoRegistro(registro(80))).toEqual({ peso: "80", series: "3", repeticoes: "10" });
    });

    test("descreverRegistro", () => {
        expect(descreverRegistro(registro(80))).toBe("80 kg · 3x10");
    });

    test("diferencaDePeso arredonda em duas casas e é zero sem anterior", () => {
        expect(diferencaDePeso(registro(82.5), registro(80))).toBe(2.5);
        expect(diferencaDePeso(registro(80.1), registro(80.3))).toBe(-0.2);
        expect(diferencaDePeso(registro(80), undefined)).toBe(0);
    });

    test("textoDaDiferenca mostra o sinal", () => {
        expect(textoDaDiferenca(2.5)).toBe("+2.5 kg");
        expect(textoDaDiferenca(-1)).toBe("-1 kg");
    });
});
