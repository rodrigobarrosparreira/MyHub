import {
    HORA_DO_LEMBRETE,
    dataDoFeriado,
    feriadosVisiveis,
    formatarDataDoFeriado,
    montarLembreteDoFeriado,
} from "../feriados";

const natal = { date: "2026-12-25", name: "Natal", type: "national" };
const tiradentes = { date: "2026-04-21", name: "Tiradentes", type: "national" };

describe("feriados", () => {
    test("dataDoFeriado monta a data local às 9h, sem cair no dia anterior", () => {
        const data = dataDoFeriado("2026-12-25");

        expect(data.getFullYear()).toBe(2026);
        expect(data.getMonth()).toBe(11);
        expect(data.getDate()).toBe(25);
        expect(data.getHours()).toBe(HORA_DO_LEMBRETE);
    });

    test("formatarDataDoFeriado inclui o dia da semana", () => {
        expect(formatarDataDoFeriado(dataDoFeriado("2026-12-25"))).toBe("25/12/2026 · sexta-feira");
        expect(formatarDataDoFeriado(dataDoFeriado("2026-04-05"))).toBe("05/04/2026 · domingo");
    });

    test("feriadosVisiveis filtra só quando pedido", () => {
        const agora = new Date(2026, 5, 1).getTime();

        expect(feriadosVisiveis([tiradentes, natal], true, agora)).toEqual([natal]);
        expect(feriadosVisiveis([tiradentes, natal], false, agora)).toEqual([tiradentes, natal]);
    });

    test("montarLembreteDoFeriado cria título e texto", () => {
        const agora = new Date(2026, 5, 1).getTime();

        const resultado = montarLembreteDoFeriado(natal, agora);

        expect(resultado.ok).toBe(true);
        if (resultado.ok) {
            expect(resultado.valor.titulo).toBe("Feriado: Natal");
            expect(resultado.valor.texto).toBe("Feriado nacional em 25/12/2026 · sexta-feira.");
            expect(resultado.valor.quando).toEqual(dataDoFeriado("2026-12-25"));
        }
    });

    test("montarLembreteDoFeriado recusa feriado que já passou", () => {
        const agora = new Date(2026, 5, 1).getTime();

        expect(montarLembreteDoFeriado(tiradentes, agora)).toEqual({
            ok: false,
            mensagem: "Esse feriado já passou, não dá para criar um lembrete.",
        });
    });
});
