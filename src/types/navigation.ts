export type RootStackParamList = {
    Home: undefined;
    Gym: undefined;
    /** `destaque`: id do lembrete a destacar (vindo do calendário). */
    Reminders: { destaque?: string } | undefined;
    /** `ano` e `data`: ano a abrir e feriado a destacar (vindo do calendário). */
    Holidays: { ano?: number; data?: string } | undefined;
    Profile: undefined;
    /** Opcionais: a comparação abre num mês e categoria; o calendário, num dia. */
    Finances: { mes?: string; categoria?: string; dia?: string } | undefined;
    FinanceHistory: { mes: string };
    /** `destaque`: id da conta a destacar (vindo do calendário). */
    Bills: { destaque?: string } | undefined;
    Calendar: undefined;
    Exercise: { id: string; nome: string };
};
