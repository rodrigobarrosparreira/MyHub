export type Registro = {
    id: string;
    data: string;
    peso: number;
    series: number;
    repeticoes: number;
};

export type Exercicio = {
    id: string;
    nome: string;
    registros: Registro[];
    /** Preenchido pelo backend; o cache local pode não ter. */
    criadoEm?: string;
    /** Dias da semana do treino (0 = domingo ... 6 = sábado). Cache antigo pode não ter. */
    diasDaSemana?: number[];
};
