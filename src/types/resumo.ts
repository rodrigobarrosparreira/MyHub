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
};
