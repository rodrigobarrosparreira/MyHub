import { Feriado } from "../types/feriado";
import { Resultado, falha, sucesso } from "./resultado";

// Regras sobre os feriados vindos da BrasilAPI.

const DIAS_DA_SEMANA = [
    "domingo",
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
];

/** Hora em que o lembrete criado a partir de um feriado dispara. */
export const HORA_DO_LEMBRETE = 9;

/**
 * Converte o "2026-12-25" da API em uma data local às 9h.
 *
 * `new Date("2026-12-25")` seria interpretado como meia-noite em UTC, o que no
 * horário de Brasília cai no dia 24. Por isso os pedaços são separados na mão.
 */
export function dataDoFeriado(iso: string): Date {
    const [ano, mes, dia] = iso.split("-").map(Number);

    return new Date(ano, mes - 1, dia, HORA_DO_LEMBRETE, 0, 0, 0);
}

/** "25/12/2026 · sexta-feira" */
export function formatarDataDoFeriado(data: Date): string {
    const dia = String(data.getDate()).padStart(2, "0");
    const mes = String(data.getMonth() + 1).padStart(2, "0");

    return `${dia}/${mes}/${data.getFullYear()} · ${DIAS_DA_SEMANA[data.getDay()]}`;
}

/** Aplica o filtro "mostrar apenas os que ainda vão acontecer". */
export function feriadosVisiveis(
    feriados: Feriado[],
    somenteProximos: boolean,
    agora: number = Date.now()
): Feriado[] {
    if (!somenteProximos) {
        return feriados;
    }

    return feriados.filter((feriado) => dataDoFeriado(feriado.date).getTime() > agora);
}

export type LembreteDoFeriado = {
    titulo: string;
    texto: string;
    quando: Date;
};

/** Monta os dados do lembrete, recusando feriados que já passaram. */
export function montarLembreteDoFeriado(
    feriado: Feriado,
    agora: number = Date.now()
): Resultado<LembreteDoFeriado> {
    const quando = dataDoFeriado(feriado.date);

    if (quando.getTime() <= agora) {
        return falha("Esse feriado já passou, não dá para criar um lembrete.");
    }

    return sucesso({
        titulo: `Feriado: ${feriado.name}`,
        texto: `Feriado nacional em ${formatarDataDoFeriado(quando)}.`,
        quando,
    });
}
