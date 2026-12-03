import { Lembrete } from "../types/lembrete";
import { requisitar } from "./http";

// Chamadas de lembretes no backend.

export type NovoLembrete = {
    titulo: string;
    texto: string;
    quando: string;
    notificacaoId: string | null;
};

export type AlteracaoDoLembrete = Partial<{
    titulo: string;
    texto: string;
    quando: string;
    concluido: boolean;
    notificacaoId: string | null;
}>;

export function listarLembretes(): Promise<Lembrete[]> {
    return requisitar<Lembrete[]>("/api/lembretes");
}

export function criarLembrete(dados: NovoLembrete): Promise<Lembrete> {
    return requisitar<Lembrete>("/api/lembretes", { metodo: "POST", corpo: dados });
}

export function atualizarLembrete(id: string, dados: AlteracaoDoLembrete): Promise<Lembrete> {
    return requisitar<Lembrete>(`/api/lembretes/${encodeURIComponent(id)}`, { metodo: "PUT", corpo: dados });
}

export function removerLembrete(id: string): Promise<void> {
    return requisitar<void>(`/api/lembretes/${encodeURIComponent(id)}`, { metodo: "DELETE" });
}
