import { buscarFontesDoCalendario, esquecerFeriadosGuardados } from "../calendario";
import { buscarFeriados } from "../feriados";
import { listarExercicios } from "../exercicios";
import { listarContas, listarTransacoes, obterRenda } from "../financas";
import { lerCache } from "../../storage/exercicios";

jest.mock("../feriados", () => ({ buscarFeriados: jest.fn() }));
jest.mock("../exercicios", () => ({ listarExercicios: jest.fn() }));
jest.mock("../financas", () => ({ listarContas: jest.fn(), listarTransacoes: jest.fn(), obterRenda: jest.fn() }));
jest.mock("../../storage/exercicios", () => ({ lerCache: jest.fn() }));

const natal = { date: "2026-12-25", name: "Natal", type: "national" };
const supino = { id: "1", nome: "Supino", registros: [] };

beforeEach(() => {
    jest.clearAllMocks();
    esquecerFeriadosGuardados();
    jest.mocked(buscarFeriados).mockResolvedValue([natal]);
    jest.mocked(listarTransacoes).mockResolvedValue([]);
    jest.mocked(listarExercicios).mockResolvedValue([supino]);
    jest.mocked(obterRenda).mockResolvedValue({ valorMensal: 0, diaDoPagamento: null });
    jest.mocked(listarContas).mockResolvedValue([]);
    jest.mocked(lerCache).mockResolvedValue([]);
});

describe("buscarFontesDoCalendario", () => {
    test("junta as fontes e guarda os feriados do ano", async () => {
        const primeiro = await buscarFontesDoCalendario("2026-12");
        await buscarFontesDoCalendario("2026-11");

        expect(primeiro.falhas).toEqual([]);
        expect(primeiro.fontes.feriados).toEqual([natal]);
        expect(primeiro.fontes.exercicios).toEqual([supino]);
        // Mesmo ano: a BrasilAPI só é consultada uma vez.
        expect(buscarFeriados).toHaveBeenCalledTimes(1);
        expect(listarTransacoes).toHaveBeenLastCalledWith("2026-11");
    });

    test("sem servidor, os treinos saem do cache; sem cache, viram falha", async () => {
        jest.mocked(listarExercicios).mockRejectedValue(new Error("off"));
        jest.mocked(lerCache).mockResolvedValueOnce([supino]);

        const comCache = await buscarFontesDoCalendario("2026-12");
        expect(comCache.fontes.exercicios).toEqual([supino]);
        expect(comCache.falhas).toEqual([]);

        jest.mocked(listarTransacoes).mockRejectedValue(new Error("off"));
        jest.mocked(obterRenda).mockRejectedValue(new Error("off"));

        const semCache = await buscarFontesDoCalendario("2026-12");
        expect(semCache.fontes.exercicios).toEqual([]);
        expect(semCache.fontes.renda).toBeNull();
        expect(semCache.falhas).toEqual(["gastos", "treinos", "pagamento e contas"]);
    });
});
