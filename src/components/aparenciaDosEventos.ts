import { Ionicons } from "@expo/vector-icons";
import { TipoDeEvento } from "../dominio/calendario";

// Cor, ícone e nome de cada tipo de evento do calendário. Usado pela tela do
// Calendário e pelo cartão "Hoje" da tela inicial, para os dois combinarem.

type Aparencia = { rotulo: string; cor: string; icone: keyof typeof Ionicons.glyphMap };

/** Cor e ícone de cada tipo. A cor nunca aparece sozinha: a lista do dia traz ícone e texto. */
export const APARENCIA_DOS_TIPOS: Record<TipoDeEvento, Aparencia> = {
    feriado: { rotulo: "Feriados", cor: "#7C3AED", icone: "flag-outline" },
    pagamento: { rotulo: "Pagamento", cor: "#15803D", icone: "cash-outline" },
    conta: { rotulo: "Contas", cor: "#B45309", icone: "receipt-outline" },
    lembrete: { rotulo: "Lembretes", cor: "#2563EB", icone: "alarm-outline" },
    treino: { rotulo: "Treinos", cor: "#DB2777", icone: "barbell-outline" },
    gastos: { rotulo: "Gastos", cor: "#475569", icone: "card-outline" },
};
