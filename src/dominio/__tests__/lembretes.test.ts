import {
    daquiUmaHora,
    ordenarPorData,
    resumirLembretes,
    textoDosPendentes,
    validarNovoLembrete,
} from "../lembretes";
import { Lembrete } from "../../types/lembrete";

const AGORA = new Date(2026, 5, 10, 12, 0, 0).getTime();

function lembrete(id: string, quando: Date, concluido = false): Lembrete {
    return { id, titulo: `L${id}`, texto: "", quando: quando.toISOString(), concluido, notificacaoId: null };
}

describe("daquiUmaHora", () => {
    test("soma uma hora e zera os segundos", () => {
        const agora = new Date(2026, 5, 10, 12, 34, 56, 789).getTime();

        const sugestao = daquiUmaHora(agora);

        expect(sugestao.getHours()).toBe(13);
        expect(sugestao.getMinutes()).toBe(34);
        expect(sugestao.getSeconds()).toBe(0);
        expect(sugestao.getMilliseconds()).toBe(0);
    });

    test("sem argumento usa o relógio atual", () => {
        expect(daquiUmaHora().getTime()).toBeGreaterThan(Date.now());
    });
});

describe("validarNovoLembrete", () => {
    const amanha = new Date(AGORA + 24 * 60 * 60 * 1000);

    test("aceita e limpa os textos", () => {
        const resultado = validarNovoLembrete({ titulo: "  Remédio ", texto: " 1 comprimido ", quando: amanha }, AGORA);

        expect(resultado).toEqual({
            ok: true,
            valor: { titulo: "Remédio", texto: "1 comprimido", quando: amanha },
        });
    });

    test("recusa título vazio", () => {
        expect(validarNovoLembrete({ titulo: "   ", texto: "", quando: amanha }, AGORA)).toEqual({
            ok: false,
            mensagem: "O lembrete precisa de um título.",
        });
    });

    test("recusa título longo demais", () => {
        const resultado = validarNovoLembrete({ titulo: "x".repeat(81), texto: "", quando: amanha }, AGORA);

        expect(resultado.ok).toBe(false);
    });

    test("recusa data no passado, no instante atual e data inválida", () => {
        for (const quando of [new Date(AGORA - 1), new Date(AGORA), new Date("lixo")]) {
            const resultado = validarNovoLembrete({ titulo: "Algo", texto: "", quando }, AGORA);

            expect(resultado).toEqual({ ok: false, mensagem: "Escolha uma data e hora que ainda não passaram." });
        }
    });
});

describe("resumirLembretes", () => {
    const ontem = new Date(AGORA - 86400000);
    const amanha = new Date(AGORA + 86400000);
    const semanaQueVem = new Date(AGORA + 7 * 86400000);

    test("ordena, conta pendentes e acha o próximo no futuro", () => {
        const lista = [
            lembrete("c", semanaQueVem),
            lembrete("a", ontem), // pendente, mas já passou
            lembrete("b", amanha, true), // concluído
        ];

        const panorama = resumirLembretes(lista, AGORA);

        expect(panorama.ordenados.map((l) => l.id)).toEqual(["a", "b", "c"]);
        expect(panorama.pendentes).toBe(2);
        expect(panorama.proximo?.id).toBe("c");
    });

    test("lista vazia", () => {
        expect(resumirLembretes([], AGORA)).toEqual({ ordenados: [], pendentes: 0, proximo: null });
    });

    test("ordenarPorData não altera a lista original", () => {
        const lista = [lembrete("2", amanha), lembrete("1", ontem)];

        ordenarPorData(lista);

        expect(lista.map((l) => l.id)).toEqual(["2", "1"]);
    });
});

test.each([
    [0, "Nada pendente"],
    [1, "1 pendente"],
    [5, "5 pendentes"],
])("textoDosPendentes(%i) = %s", (quantidade, esperado) => {
    expect(textoDosPendentes(quantidade)).toBe(esperado);
});
