import { Lembrete } from "./lembrete";
import { Registro } from "./gym";

export type RegistroComExercicio = Registro & {
    /** Nome do exercício ao qual o registro pertence. */
    exercicio: string;
};

export type Resumo = {
    totalExercicios: number;
    ultimoRegistro: RegistroComExercicio | null;
    lembretesPendentes: number;
    proximoLembrete: Lembrete | null;
    financas: {
        /** Total gasto no mês atual (número positivo). */
        gastosDoMes: number;
        /** Renda mensal informada; 0 quando não foi informada. */
        rendaMensal: number;
    };
};
