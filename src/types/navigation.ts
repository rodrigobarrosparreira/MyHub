export type RootStackParamList = {
    Home: undefined;
    Health: undefined;
    Gym: undefined;
    Reminders: undefined;
    Holidays: undefined;
    Profile: undefined;
    /** Os dois são opcionais: a tela de comparação abre direto num mês e categoria. */
    Finances: { mes?: string; categoria?: string } | undefined;
    FinanceHistory: { mes: string };
    Exercise: { id: string; nome: string };
};
