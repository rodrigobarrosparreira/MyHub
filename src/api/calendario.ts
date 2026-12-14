import { Feriado } from "../types/feriado";
import { FontesDoCalendario } from "../dominio/calendario";
import { buscarFeriados } from "./feriados";
import { listarExercicios } from "./exercicios";
import { listarContas, listarTransacoes, obterRenda } from "./financas";
import { lerCache } from "../storage/exercicios";

// Busca tudo o que o calendário mostra, menos os lembretes (que vêm do estado
// global). Usado pela tela do Calendário e pelo cartão "Hoje" da tela inicial.

/** Fontes que vêm de fora do estado global. */
export type FontesCarregadas = Omit<FontesDoCalendario, "lembretes">;

export type ResultadoDoCalendario = {
    fontes: FontesCarregadas;
    /** Nomes do que não carregou ("feriados", "gastos"...), para avisar na tela. */
    falhas: string[];
};

// Feriados de cada ano já consultados, enquanto o app está aberto: a BrasilAPI
// é um serviço externo e a lista de um ano não muda.
const feriadosPorAno = new Map<number, Feriado[]>();

/** Para os testes: esquece os feriados guardados. */
export function esquecerFeriadosGuardados() {
    feriadosPorAno.clear();
}

/**
 * Busca as fontes do mês "AAAA-MM" ao mesmo tempo. Se uma falhar, as outras
 * continuam valendo e o nome dela vai para `falhas`.
 */
export async function buscarFontesDoCalendario(mes: string): Promise<ResultadoDoCalendario> {
    const ano = Number(mes.slice(0, 4));
    const feriadosSalvos = feriadosPorAno.get(ano);

    const [feriados, transacoes, exercicios, renda, contas] = await Promise.allSettled([
        feriadosSalvos === undefined ? buscarFeriados(ano) : Promise.resolve(feriadosSalvos),
        listarTransacoes(mes),
        listarExercicios().catch(async (problema) => {
            // Sem servidor, os treinos saem do cache da tela de Treino.
            const cache = await lerCache();

            if (cache.length === 0) {
                throw problema;
            }

            return cache;
        }),
        obterRenda(),
        listarContas(),
    ]);

    if (feriados.status === "fulfilled") {
        feriadosPorAno.set(ano, feriados.value);
    }

    const valor = <T,>(resultado: PromiseSettledResult<T>, padrao: T) =>
        resultado.status === "fulfilled" ? resultado.value : padrao;

    return {
        fontes: {
            feriados: valor(feriados, []),
            transacoes: valor(transacoes, []),
            exercicios: valor(exercicios, []),
            renda: valor(renda, null),
            contas: valor(contas, []),
        },
        falhas: [
            feriados.status === "rejected" && "feriados",
            transacoes.status === "rejected" && "gastos",
            exercicios.status === "rejected" && "treinos",
            (renda.status === "rejected" || contas.status === "rejected") && "pagamento e contas",
        ].filter((nome): nome is string => nome !== false),
    };
}
